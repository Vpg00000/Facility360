import crypto from "crypto";
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ConfirmUploadInput, PresignUploadInput } from "@facility360/validation";
import { Prisma } from "@facility360/database";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

type Tx = Prisma.TransactionClient;

// Storage quota allowances per plan feature key (bytes)
// These are defaults; the effective quota is stored in tenant_storage_usage
// and may be overridden by the storage_quota_gb feature entitlement.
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

// Role codes whose members receive storage threshold notifications.
const STORAGE_ALERT_RECIPIENT_ROLES = ["ORG_OWNER", "ORG_OPS_MANAGER"];

const STORAGE_QUOTA_FEATURE_KEY = "storage_quota_gb";

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private s3Client: S3Client | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService
  ) {}

  // ----------------------------------------------------------------
  // S3 / S3-compatible (MinIO) client
  // ----------------------------------------------------------------

  private s3(): { client: S3Client; bucket: string } {
    const bucket = this.config.get<string>("S3_BUCKET");
    const accessKeyId = this.config.get<string>("S3_ACCESS_KEY");
    const secretAccessKey = this.config.get<string>("S3_SECRET_KEY");

    if (!bucket || !accessKeyId || !secretAccessKey) {
      throw new ServiceUnavailableException({
        code: "STORAGE_NOT_CONFIGURED",
        message:
          "Object storage is not configured. Set S3_BUCKET, S3_ACCESS_KEY and S3_SECRET_KEY.",
      });
    }

    if (!this.s3Client) {
      this.s3Client = new S3Client({
        region: this.config.get<string>("S3_REGION") ?? "us-east-1",
        endpoint: this.config.get<string>("S3_ENDPOINT") || undefined,
        forcePathStyle: this.config.get<string>("S3_FORCE_PATH_STYLE") !== "false",
        credentials: { accessKeyId, secretAccessKey },
      });
    }
    return { client: this.s3Client, bucket };
  }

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

    // Pre-check quota (authoritative check happens at confirm time)
    const usage = await this.getUsage(tenantId);
    if (usage.usedBytes + dto.sizeBytes > usage.quotaBytes) {
      throw new ForbiddenException({
        code: "STORAGE_QUOTA_EXCEEDED",
        message:
          `This upload (${Math.round(dto.sizeBytes / 1024 / 1024)} MB) would exceed your ` +
          `storage quota (${usage.usedMb} MB / ${usage.quotaMb} MB used). ` +
          "Upgrade your plan or purchase additional storage.",
      });
    }

    // Build a tenant-scoped, time-stamped object key
    const ext = dto.fileName.includes(".") ? dto.fileName.split(".").pop()! : "bin";
    const objectKey = `tenants/${tenantId}/${dto.category.toLowerCase()}/${Date.now()}-${crypto.randomBytes(8).toString("hex")}.${ext}`;

    const { client, bucket } = this.s3();
    const presignedUrl = await getSignedUrl(
      client,
      new PutObjectCommand({
        Bucket: bucket,
        Key: objectKey,
        ContentType: dto.mimeType,
      }),
      { expiresIn: 15 * 60 }
    );
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min

    const token = await this.prisma.withTenant(tenantId, (tx) =>
      tx.uploadToken.create({
        data: {
          tenantId,
          requestedBy: ctx.userId,
          objectKey,
          presignedUrl,
          expiresAt,
          category: dto.category,
          mimeType: dto.mimeType,
          maxSizeBytes: BigInt(dto.sizeBytes),
        },
      })
    );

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

    // 1. Validate the upload token inside the tenant scope
    const token = await this.prisma.withTenant(tenantId, async (tx) => {
      const found = await tx.uploadToken.findUnique({
        where: { objectKey: dto.objectKey },
      });
      if (!found || found.tenantId !== tenantId) {
        throw new NotFoundException("Upload token not found.");
      }
      if (found.requestedBy !== ctx.userId) {
        throw new ForbiddenException({
          code: "UPLOAD_TOKEN_OWNER_MISMATCH",
          message: "Upload token belongs to a different user.",
        });
      }
      if (found.expiresAt < new Date()) {
        throw new ForbiddenException({
          code: "UPLOAD_TOKEN_EXPIRED",
          message: "Upload token has expired. Request a new presigned URL.",
        });
      }
      return found;
    });

    // 2. Verify the object actually exists in object storage (D05)
    const { client, bucket } = this.s3();
    let head;
    try {
      head = await client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: dto.objectKey })
      );
    } catch {
      throw new NotFoundException({
        code: "OBJECT_NOT_FOUND",
        message: "Uploaded object was not found in storage. Complete the upload before confirming.",
      });
    }

    const actualSize = Number(head.ContentLength ?? 0);
    const actualMime = head.ContentType ?? "";
    const maxSize = Number(token.maxSizeBytes);

    if (actualSize <= 0) {
      throw new ForbiddenException({
        code: "EMPTY_OBJECT",
        message: "Uploaded object is empty.",
      });
    }
    if (actualSize > maxSize) {
      throw new ForbiddenException({
        code: "FILE_TOO_LARGE",
        message: `Uploaded object (${Math.round(actualSize / 1024 / 1024)} MB) exceeds the declared size limit (${Math.round(maxSize / 1024 / 1024)} MB).`,
      });
    }
    if (token.mimeType && actualMime && actualMime !== token.mimeType) {
      throw new ForbiddenException({
        code: "MIME_MISMATCH",
        message: `Uploaded object content type (${actualMime}) does not match the authorised type (${token.mimeType}).`,
      });
    }

    // 3. Atomically reserve quota and record the attachment (D12)
    return this.prisma.withTenant(tenantId, async (tx) => {
      if (token.isUsed) {
        // Idempotent — return existing attachment
        const existing = await tx.mediaAttachment.findFirst({
          where: { tenantId, originalKey: dto.objectKey, deletedAt: null },
        });
        if (existing) return existing;
      }

      const quotaBytes = await this.effectiveQuotaBytes(tx, tenantId);
      await this.ensureUsageRow(tx, tenantId, quotaBytes);

      // Atomic check-and-increment: fails if the increment would exceed quota
      const updated = await tx.$executeRaw`
        UPDATE "tenant_storage_usage"
        SET "used_bytes" = "used_bytes" + ${BigInt(actualSize)},
            "updated_at" = NOW()
        WHERE "tenant_id" = ${tenantId}::uuid
          AND "used_bytes" + ${BigInt(actualSize)} <= ${BigInt(quotaBytes)}
      `;
      if (updated === 0) {
        // Best-effort cleanup of the orphaned object
        await client
          .send(new DeleteObjectCommand({ Bucket: bucket, Key: dto.objectKey }))
          .catch(() => {});
        throw new ForbiddenException({
          code: "STORAGE_QUOTA_EXCEEDED",
          message: "Storage quota would be exceeded by this upload. Upgrade your plan or purchase additional storage.",
        });
      }

      await tx.uploadToken.update({
        where: { id: token.id },
        data: { isUsed: true },
      });

      const fileName = dto.objectKey.split("/").pop() ?? dto.objectKey;
      const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
      const mimeMap: Record<string, string> = {
        jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
        gif: "image/gif", webp: "image/webp",
        mp4: "video/mp4", mov: "video/quicktime", avi: "video/avi",
        pdf: "application/pdf", doc: "application/msword",
        xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      };
      const mimeType = actualMime || mimeMap[ext] || "application/octet-stream";

      const attachment = await tx.mediaAttachment.create({
        data: {
          tenantId,
          uploadedBy: ctx.userId,
          entityType: dto.entityType,
          entityId: dto.entityId ?? null,
          category: token.category,
          originalKey: dto.objectKey,
          fileName,
          mimeType,
          sizeBytes: BigInt(actualSize),
          widthPx: dto.widthPx ?? null,
          heightPx: dto.heightPx ?? null,
          durationSecs: dto.durationSecs ?? null,
          isConfirmed: true,
          confirmedAt: new Date(),
        },
      });

      // Threshold alerts after the usage change
      await this.checkStorageAlerts(tx, tenantId);

      return attachment;
    });
  }

  // ----------------------------------------------------------------
  // Get a short-lived signed GET URL
  // ----------------------------------------------------------------

  async getSignedUrl(ctx: ServerAuthContext, objectKey: string) {
    const tenantId = requireTenantId(ctx);

    // Verify this key belongs to this tenant and is a confirmed attachment
    const attachment = await this.prisma.withTenant(tenantId, (tx) =>
      tx.mediaAttachment.findFirst({
        where: { tenantId, originalKey: objectKey, deletedAt: null, isConfirmed: true },
      })
    );
    if (!attachment) {
      throw new NotFoundException("Media attachment not found.");
    }

    const { client, bucket } = this.s3();
    const url = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: objectKey }),
      { expiresIn: 15 * 60 }
    );
    return { url, expiresIn: 900 }; // 15 min
  }

  // ----------------------------------------------------------------
  // Storage usage helpers
  // ----------------------------------------------------------------

  async getUsage(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const quotaBytes = await this.effectiveQuotaBytes(tx, tenantId);
      await this.ensureUsageRow(tx, tenantId, quotaBytes);
      const usage = await tx.tenantStorageUsage.findUniqueOrThrow({ where: { tenantId } });
      const usedBytes = Number(usage.usedBytes);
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
    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.ensureUsageRow(tx, tenantId, quotaBytes);
      return tx.tenantStorageUsage.update({
        where: { tenantId },
        data: { quotaBytes: BigInt(quotaBytes) },
      });
    });
  }

  // ----------------------------------------------------------------
  // Internal helpers
  // ----------------------------------------------------------------

  /**
   * Effective quota: tenant-level feature entitlement wins, then the
   * subscription plan's storage_quota_gb feature, then the stored override.
   */
  private async effectiveQuotaBytes(tx: Tx, tenantId: string): Promise<number> {
    const entitlement = await tx.featureEntitlement.findFirst({
      where: {
        tenantId,
        featureKey: STORAGE_QUOTA_FEATURE_KEY,
        isEnabled: true,
        effectiveFrom: { lte: new Date() },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
      },
    });
    if (entitlement?.limitValue) {
      return entitlement.limitValue * 1024 * 1024 * 1024;
    }

    const subscription = await tx.organisationSubscription.findFirst({
      where: { tenantId, status: { in: ["ACTIVE", "TRIAL"] } },
      orderBy: { createdAt: "desc" },
      include: { plan: { include: { features: true } } },
    });
    const planFeature = subscription?.plan.features.find(
      (f) => f.featureKey === STORAGE_QUOTA_FEATURE_KEY && f.isEnabled
    );
    if (planFeature?.limitValue) {
      return planFeature.limitValue * 1024 * 1024 * 1024;
    }

    const usage = await tx.tenantStorageUsage.findUnique({ where: { tenantId } });
    return Number(usage?.quotaBytes ?? BigInt(DEFAULT_STORAGE_QUOTA.TRIAL));
  }

  /** Create the usage row if absent (idempotent under concurrency). */
  private async ensureUsageRow(tx: Tx, tenantId: string, quotaBytes: number) {
    await tx.$executeRaw`
      INSERT INTO "tenant_storage_usage" ("id", "tenant_id", "used_bytes", "quota_bytes", "updated_at")
      VALUES (gen_random_uuid(), ${tenantId}::uuid, 0, ${BigInt(quotaBytes)}, NOW())
      ON CONFLICT ("tenant_id") DO NOTHING
    `;
  }

  /**
   * After usage changes, detect crossing 75% / 90% / 100% thresholds and
   * notify organisation owners and ops managers (real recipients, deduped).
   */
  private async checkStorageAlerts(tx: Tx, tenantId: string) {
    const usage = await tx.tenantStorageUsage.findUnique({ where: { tenantId } });
    if (!usage) return;

    const quotaBytes = Number(usage.quotaBytes);
    const usedBytes = Number(usage.usedBytes);
    const ratio = quotaBytes > 0 ? usedBytes / quotaBytes : 0;

    const crossed = ALERT_THRESHOLDS.find((t) => ratio >= t.ratio);
    if (!crossed || crossed.level === usage.lastAlertLevel) return;

    // Only escalate — never downgrade the recorded alert level
    const levelRank = { WARN_75: 1, WARN_90: 2, CRITICAL_100: 3 } as const;
    if (
      usage.lastAlertLevel &&
      levelRank[usage.lastAlertLevel] >= levelRank[crossed.level]
    ) {
      return;
    }

    await tx.tenantStorageUsage.update({
      where: { tenantId },
      data: { lastAlertLevel: crossed.level, lastAlertAt: new Date() },
    });

    await tx.storageAlertLog.create({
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

    const admins = await tx.userRoleAssignment.findMany({
      where: {
        tenantId,
        role: { code: { in: STORAGE_ALERT_RECIPIENT_ROLES } },
      },
      select: { userId: true },
      distinct: ["userId"],
      take: 50,
    });
    if (admins.length === 0) return;

    const percent = Math.round(ratio * 100);
    await tx.notification.createMany({
      data: admins.map((a) => ({
        tenantId,
        userId: a.userId,
        channel: "IN_APP",
        category: "STORAGE",
        title: `Storage ${crossed.level === "CRITICAL_100" ? "limit reached" : `${percent}% used`}`,
        body:
          `Your organisation has used ${percent}% of its storage quota ` +
          `(${Math.round(usedBytes / 1024 / 1024)} MB of ${Math.round(quotaBytes / 1024 / 1024)} MB). ` +
          (crossed.level === "CRITICAL_100"
            ? "New uploads are now blocked. Upgrade your plan to continue."
            : "Consider upgrading your subscription to avoid disruption."),
        entityType: "tenant_storage_usage",
        entityId: tenantId,
        dedupeKey: `storage_alert_${tenantId}_${crossed.level}`,
        deliveryStatus: "DELIVERED",
      })),
      skipDuplicates: true,
    });
  }
}

