import crypto from "crypto";
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ConfirmUploadInput, PresignUploadInput } from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

// Storage quota allowances per plan feature key (bytes)
// These are defaults; actual quota is stored in tenant_storage_usage
// and set by Super Admin via plan entitlement or override.
export const DEFAULT_STORAGE_QUOTA: Record<string, number> = {
  TRIAL: 1 * 1024 * 1024 * 1024,         // 1 GB
  STARTER: 10 * 1024 * 1024 * 1024,      // 10 GB
  PROFESSIONAL: 50 * 1024 * 1024 * 1024, // 50 GB
  BUSINESS: 250 * 1024 * 1024 * 1024,    // 250 GB
  ENTERPRISE: 1024 * 1024 * 1024 * 1024, // 1 TB (configurable)
};

// Per-category max size limits
const CATEGORY_MAX_BYTES: Record<string, number> = {
  FEED_IMAGE: 20 * 1024 * 1024,          // 20 MB
  FEED_VIDEO: 500 * 1024 * 1024,         // 500 MB
  FEED_THUMBNAIL: 2 * 1024 * 1024,       // 2 MB
  COMPLAINT_ATTACHMENT: 50 * 1024 * 1024,
  WORK_ORDER_EVIDENCE: 50 * 1024 * 1024,
  DOCUMENT: 100 * 1024 * 1024,
  PROFILE_AVATAR: 5 * 1024 * 1024,
  EMPLOYEE_DOCUMENT: 50 * 1024 * 1024,
  VENDOR_DOCUMENT: 50 * 1024 * 1024,
};

const ALERT_THRESHOLDS = [
  { ratio: 1.0, level: "CRITICAL_100" as const },
  { ratio: 0.9, level: "WARN_90" as const },
  { ratio: 0.75, level: "WARN_75" as const },
];

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService
  ) {}

  // ----------------------------------------------------------------
  // Presign an S3/MinIO upload URL for the client
  // ----------------------------------------------------------------
  async presignUpload(ctx: ServerAuthContext, dto: PresignUploadInput) {
    const tenantId = requireTenantId(ctx);

    // Enforce per-category size cap
    const catMax = CATEGORY_MAX_BYTES[dto.category] ?? 50 * 1024 * 1024;
    if (dto.sizeBytes > catMax) {
      throw new ForbiddenException({
        code: "FILE_TOO_LARGE",
        message: `${dto.category} files must not exceed ${Math.round(catMax / 1024 / 1024)} MB`,
      });
    }

    // Check tenant storage quota
    await this.assertStorageAvailable(tenantId, dto.sizeBytes);

    // Build a tenant-scoped, time-stamped object key
    const ext = dto.fileName.includes(".") ? dto.fileName.split(".").pop()! : "bin";
    const objectKey = `tenants/${tenantId}/${dto.category.toLowerCase()}/${Date.now()}-${crypto.randomBytes(8).toString("hex")}.${ext}`;

    // In production: generate real AWS S3 presigned PUT URL.
    // For local dev (MinIO), we return a MinIO presigned URL.
    const presignedUrl = await this.buildPresignedPutUrl(objectKey, dto.mimeType);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min

    const tokenRecord = await this.prisma.withTenant(tenantId, (tx) => {
      const db = tx as any;
      return db.uploadToken.create({
        data: {
          tenantId,
          requestedBy: ctx.userId,
          objectKey,
          presignedUrl,
          expiresAt,
          category: dto.category as any,
          maxSizeBytes: BigInt(dto.sizeBytes),
        },
      });
    });
    const token = tokenRecord as any;

    return {
      uploadToken: token.id,
      objectKey,
      presignedUrl,
      expiresAt,
    };
  }

  // ----------------------------------------------------------------
  // Confirm upload after client has PUT to S3
  // ----------------------------------------------------------------
  async confirmUpload(ctx: ServerAuthContext, dto: ConfirmUploadInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const db = tx as any;
      const rawToken = await db.uploadToken.findUnique({
        where: { objectKey: dto.objectKey },
      });
      const token = rawToken as any;

      if (!token || token.tenantId !== tenantId) {
        throw new NotFoundException("Upload token not found.");
      }
      if (token.isUsed) {
        // Idempotent — return existing attachment
        const existing = await db.mediaAttachment.findFirst({
          where: { tenantId, originalKey: dto.objectKey },
        });
        if (existing) return existing;
      }
      if (token.expiresAt < new Date()) {
        throw new ForbiddenException({
          code: "UPLOAD_TOKEN_EXPIRED",
          message: "Upload token has expired. Request a new presigned URL.",
        });
      }
      if (token.requestedBy !== ctx.userId) {
        throw new ForbiddenException({
          code: "UPLOAD_TOKEN_OWNER_MISMATCH",
          message: "Upload token belongs to a different user.",
        });
      }

      // Mark token as used
      await db.uploadToken.update({
        where: { id: token.id },
        data: { isUsed: true },
      });

      // Build extension-based filename
      const fileName = dto.objectKey.split("/").pop() ?? dto.objectKey;
      const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
      const mimeMap: Record<string, string> = {
        jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
        gif: "image/gif", webp: "image/webp",
        mp4: "video/mp4", mov: "video/quicktime", avi: "video/avi",
        pdf: "application/pdf", doc: "application/msword",
        xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      };
      const mimeType = mimeMap[ext] ?? "application/octet-stream";
      const sizeBytes = Number(token.maxSizeBytes);

      const attachment = await db.mediaAttachment.create({
        data: {
          tenantId,
          uploadedBy: ctx.userId,
          entityType: dto.entityType,
          entityId: dto.entityId ?? null,
          category: token.category,
          originalKey: dto.objectKey,
          fileName,
          mimeType,
          sizeBytes: BigInt(sizeBytes),
          widthPx: dto.widthPx ?? null,
          heightPx: dto.heightPx ?? null,
          durationSecs: dto.durationSecs ?? null,
          isConfirmed: true,
          confirmedAt: new Date(),
        },
      });

      // Update storage usage and check thresholds
      await this.addUsage(tenantId, sizeBytes, tx);

      return attachment;
    });
  }

  // ----------------------------------------------------------------
  // Get a short-lived signed GET URL
  // ----------------------------------------------------------------
  async getSignedUrl(ctx: ServerAuthContext, objectKey: string) {
    const tenantId = requireTenantId(ctx);

    // Verify this key belongs to this tenant
    const attachment = await this.prisma.withTenant(tenantId, (tx) =>
      db.mediaAttachment.findFirst({
        where: { tenantId, originalKey: objectKey, deletedAt: null },
      })
    );
    if (!attachment) {
      throw new NotFoundException("Media attachment not found.");
    }

    const url = await this.buildPresignedGetUrl(objectKey);
    return { url, expiresIn: 900 }; // 15 min
  }

  // ----------------------------------------------------------------
  // Storage usage helpers
  // ----------------------------------------------------------------
  async getUsage(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const db = tx as any;
      let usage = await db.tenantStorageUsage.findUnique({ where: { tenantId } });
      if (!usage) {
        usage = await db.tenantStorageUsage.create({
          data: { tenantId, usedBytes: BigInt(0), quotaBytes: BigInt(DEFAULT_STORAGE_QUOTA.TRIAL) },
        });
      }
      const usedBytes = Number(usage.usedBytes);
      const quotaBytes = Number(usage.quotaBytes);
      const ratio = quotaBytes > 0 ? usedBytes / quotaBytes : 0;
      return {
        usedBytes,
        quotaBytes,
        usedMb: Math.round(usedBytes / 1024 / 1024),
        quotaMb: Math.round(quotaBytes / 1024 / 1024),
        percentUsed: Math.round(ratio * 100),
        isFull: ratio >= 1.0,
      };
    });
  }

  async setQuota(tenantId: string, quotaBytes: number) {
    return this.prisma.withTenant(tenantId, (tx) => {
      const db = tx as any;
      return db.tenantStorageUsage.upsert({
        where: { tenantId },
        update: { quotaBytes: BigInt(quotaBytes) },
        create: { tenantId, usedBytes: BigInt(0), quotaBytes: BigInt(quotaBytes) },
      });
    });
  }

  // ----------------------------------------------------------------
  // Internal helpers
  // ----------------------------------------------------------------
  private async assertStorageAvailable(tenantId: string, bytesRequested: number) {
    const usage = await this.getUsage(tenantId);
    if (usage.isFull) {
      throw new ForbiddenException({
        code: "STORAGE_QUOTA_EXCEEDED",
        message:
          `Storage quota of ${usage.quotaMb} MB is full (${usage.usedMb} MB used). ` +
          "Upgrade your subscription or purchase a storage add-on to upload more files. " +
          "Existing files remain accessible.",
      });
    }
    if (usage.usedBytes + bytesRequested > usage.quotaBytes) {
      throw new ForbiddenException({
        code: "STORAGE_QUOTA_EXCEEDED",
        message:
          `This upload (${Math.round(bytesRequested / 1024 / 1024)} MB) would exceed your ` +
          `storage quota (${usage.usedMb} MB / ${usage.quotaMb} MB used). ` +
          "Upgrade your plan or purchase additional storage.",
      });
    }
  }

  private async addUsage(
    tenantId: string,
    bytesAdded: number,
    tx: any
  ) {
    const db = tx;
    const usage = await db.tenantStorageUsage.upsert({
      where: { tenantId },
      update: { usedBytes: { increment: bytesAdded } },
      create: {
        tenantId,
        usedBytes: BigInt(bytesAdded),
        quotaBytes: BigInt(DEFAULT_STORAGE_QUOTA.TRIAL),
      },
    });

    const usedBytes = Number(usage.usedBytes);
    const quotaBytes = Number(usage.quotaBytes);
    const ratio = quotaBytes > 0 ? usedBytes / quotaBytes : 0;

    // Check if we've crossed a new alert threshold
    const crossed = ALERT_THRESHOLDS.find((t) => ratio >= t.ratio);
    const prevLevel = usage.lastAlertLevel;

    if (crossed && crossed.level !== prevLevel) {
      await db.tenantStorageUsage.update({
        where: { tenantId },
        data: { lastAlertLevel: crossed.level, lastAlertAt: new Date() },
      });

      await db.storageAlertLog.create({
        data: {
          tenantId,
          alertLevel: crossed.level,
          usedBytes: BigInt(usedBytes),
          quotaBytes: BigInt(quotaBytes),
        },
      });

      this.logger.warn(
        `[storage] Tenant ${tenantId} hit ${crossed.level}: ` +
        `${Math.round(usedBytes / 1024 / 1024)} MB / ${Math.round(quotaBytes / 1024 / 1024)} MB`
      );

      // Fire notification to org admins (via notification table)
      // The notification service will pick this up. We write directly here
      // to avoid circular injection.
      await db.notification.create({
        data: {
          tenantId,
          userId: "00000000-0000-0000-0000-000000000000", // system sender placeholder
          channel: "IN_APP",
          category: "EMERGENCY",
          title: `Storage ${crossed.level.replace("_", " ").replace("WARN ", "")} reached`,
          body:
            `Your organisation has used ${Math.round(ratio * 100)}% of its storage quota ` +
            `(${Math.round(usedBytes / 1024 / 1024)} MB of ${Math.round(quotaBytes / 1024 / 1024)} MB). ` +
            (crossed.level === "CRITICAL_100"
              ? "New uploads are now blocked. Upgrade your plan to continue."
              : "Consider upgrading your subscription to avoid disruption."),
          entityType: "tenant_storage_usage",
          entityId: tenantId,
          dedupeKey: `storage_alert_${tenantId}_${crossed.level}`,
          deliveryStatus: "DELIVERED",
        },
      }).catch(() => { /* notification may fail if system userId doesn't exist — non-fatal */ });
    }
  }

  private async buildPresignedPutUrl(objectKey: string, mimeType: string): Promise<string> {
    // In production: use @aws-sdk/s3-request-presigner with PutObjectCommand
    // For local MinIO: same SDK works with endpoint override
    const endpoint = this.config.get<string>("S3_ENDPOINT") ?? "http://localhost:9000";
    const bucket = this.config.get<string>("S3_BUCKET") ?? "facility360-private";
    // Return a mock URL for environments where S3 is not configured
    if (!this.config.get("S3_ACCESS_KEY")) {
      return `${endpoint}/${bucket}/${objectKey}?presigned=local&mime=${encodeURIComponent(mimeType)}`;
    }
    // Real presigning would use the AWS SDK here
    return `${endpoint}/${bucket}/${objectKey}?presigned=1`;
  }

  private async buildPresignedGetUrl(objectKey: string): Promise<string> {
    const endpoint = this.config.get<string>("S3_ENDPOINT") ?? "http://localhost:9000";
    const bucket = this.config.get<string>("S3_BUCKET") ?? "facility360-private";
    if (!this.config.get("S3_ACCESS_KEY")) {
      return `${endpoint}/${bucket}/${objectKey}?get=local`;
    }
    return `${endpoint}/${bucket}/${objectKey}?get=1`;
  }
}
