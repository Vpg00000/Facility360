import crypto from "crypto";
import {
  ConflictException,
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
import { propertyScopeWhere, requireTenantId } from "../../common/scope.helper";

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
  ORG_KYC_DOCUMENT: 25 * 1024 * 1024,
  ORG_BRANDING: 5 * 1024 * 1024,
};

// MIME types permitted per upload category. Anything else is rejected at
// presign AND re-verified against actual bytes at confirm.
const CATEGORY_ALLOWED_MIME: Record<string, string[]> = {
  FEED_IMAGE: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  FEED_THUMBNAIL: ["image/jpeg", "image/png", "image/webp"],
  PROFILE_AVATAR: ["image/jpeg", "image/png", "image/webp"],
  FEED_VIDEO: ["video/mp4", "video/quicktime"],
  COMPLAINT_ATTACHMENT: [
    "image/jpeg", "image/png", "image/webp",
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
  WORK_ORDER_EVIDENCE: ["image/jpeg", "image/png", "image/webp", "application/pdf"],
  DOCUMENT: [
    "image/jpeg", "image/png", "image/webp",
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
  ],
  EMPLOYEE_DOCUMENT: [
    "image/jpeg", "image/png", "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  VENDOR_DOCUMENT: [
    "image/jpeg", "image/png", "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ],
  ORG_KYC_DOCUMENT: [
    "image/jpeg", "image/png", "image/webp", "application/pdf",
  ],
  ORG_BRANDING: [
    "image/jpeg", "image/png", "image/webp",
  ],
};

// Active-content formats are never accepted through this pipeline.
const BLOCKED_MIME = new Set([
  "image/svg+xml",
  "text/html",
  "application/xhtml+xml",
  "application/javascript",
  "text/javascript",
  "application/x-msdownload",
  "application/x-executable",
]);

const ALERT_THRESHOLDS = [
  { ratio: 1.0, level: "CRITICAL_100" as const },
  { ratio: 0.9, level: "WARN_90" as const },
  { ratio: 0.75, level: "WARN_75" as const },
];

// Role codes whose members receive storage threshold notifications.
const STORAGE_ALERT_RECIPIENT_ROLES = ["ORG_OWNER", "ORG_OPS_MANAGER"];

const STORAGE_QUOTA_FEATURE_KEY = "storage_quota_gb";

/**
 * Detect the real format from magic bytes. Returns null when the signature
 * is unrecognised or matches a blocked/active-content type.
 */
function detectMimeFromBytes(buf: Buffer): string | null {
  if (buf.length < 4) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) return "image/png";
  // GIF: "GIF8"
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return "image/gif";
  // WEBP: "RIFF"...."WEBP"
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) return "image/webp";
  // PDF: "%PDF"
  if (buf.toString("ascii", 0, 5) === "%PDF-") return "application/pdf";
  // ZIP-based Office docs: "PK\x03\x04"
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07)) {
    return "application/zip";
  }
  // MP4/MOV: "ftyp" at offset 4
  if (buf.length >= 8 && buf.toString("ascii", 4, 8) === "ftyp") {
    const brand = buf.toString("ascii", 8, 12);
    if (brand.startsWith("qt")) return "video/quicktime";
    return "video/mp4";
  }
  // Plain text heuristic for .txt uploads
  const head = buf.toString("utf8", 0, Math.min(buf.length, 512));
  if (/^[\x09\x0a\x0d\x20-\x7e\u00a0-\uffff]*$/.test(head) && !head.includes("<")) {
    return "text/plain";
  }
  return null;
}

/** Map detected signatures to the declared MIME families we accept. */
function signatureMatchesMime(detected: string | null, declared: string): boolean {
  if (!detected) return false;
  if (detected === "application/zip") {
    // Office Open XML containers — accept for document categories.
    return (
      declared.includes("officedocument") ||
      declared === "application/zip"
    );
  }
  if (detected === "video/mp4" && declared === "video/quicktime") return false;
  if (detected === "video/quicktime" && declared === "video/mp4") return false;
  return detected === declared;
}

/** Strip path components and control chars; cap length for display. */
function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const clean = base.replace(/[\x00-\x1f<>:"|?*]/g, "_").trim();
  return (clean || "file").slice(0, 200);
}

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

    // Reject active-content and out-of-category MIME types up front.
    const allowedMime = CATEGORY_ALLOWED_MIME[dto.category];
    if (BLOCKED_MIME.has(dto.mimeType) || (allowedMime && !allowedMime.includes(dto.mimeType))) {
      throw new ForbiddenException({
        code: "MIME_NOT_ALLOWED",
        message: `${dto.mimeType} is not permitted for ${dto.category} uploads.`,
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

    // Build a tenant-scoped, time-stamped object key. Extension is derived
    // from the declared MIME type, never trusted from the raw filename.
    const extByMime: Record<string, string> = {
      "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
      "image/gif": "gif", "video/mp4": "mp4", "video/quicktime": "mov",
      "application/pdf": "pdf", "text/plain": "txt",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
    };
    const ext = extByMime[dto.mimeType] ?? "bin";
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

    // 2. Verify the object actually exists AND inspect its real bytes.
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
    const maxSize = Math.min(
      Number(token.maxSizeBytes),
      CATEGORY_MAX_BYTES[token.category] ?? Number(token.maxSizeBytes)
    );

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

    // Read the first bytes and verify the real file signature — HeadObject
    // metadata alone is not proof of content.
    let signatureMime: string | null = null;
    try {
      const range = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: dto.objectKey,
          Range: "bytes=0-4095",
        })
      );
      const chunks: Buffer[] = [];
      for await (const chunk of range.Body as AsyncIterable<Uint8Array>) {
        chunks.push(Buffer.from(chunk));
        if (Buffer.concat(chunks).length >= 4096) break;
      }
      signatureMime = detectMimeFromBytes(Buffer.concat(chunks));
    } catch {
      throw new NotFoundException({
        code: "OBJECT_NOT_FOUND",
        message: "Uploaded object could not be read for verification.",
      });
    }

    const declaredMime = token.mimeType ?? actualMime;
    const allowedForCategory = CATEGORY_ALLOWED_MIME[token.category] ?? [];
    if (!signatureMime || !signatureMatchesMime(signatureMime, declaredMime)) {
      await client
        .send(new DeleteObjectCommand({ Bucket: bucket, Key: dto.objectKey }))
        .catch(() => {});
      throw new ForbiddenException({
        code: "SIGNATURE_MISMATCH",
        message: `File content does not match the declared type ${declaredMime}. Upload rejected and object removed.`,
      });
    }
    // OOXML files surface as application/zip — use the declared OOXML type
    // for the per-category allowlist in that case.
    const effectiveMime =
      signatureMime === "application/zip" ? declaredMime : signatureMime;
    if (BLOCKED_MIME.has(effectiveMime) || !allowedForCategory.includes(effectiveMime)) {
      await client
        .send(new DeleteObjectCommand({ Bucket: bucket, Key: dto.objectKey }))
        .catch(() => {});
      throw new ForbiddenException({
        code: "MIME_NOT_ALLOWED",
        message: `Detected type ${signatureMime} is not permitted for ${token.category} uploads.`,
      });
    }

    // 3. Atomically claim the token, reserve quota and record the attachment.
    return this.prisma.withTenant(tenantId, async (tx) => {
      // Atomic claim: only one concurrent confirm can flip is_used false→true.
      const claim = await tx.uploadToken.updateMany({
        where: { id: token.id, isUsed: false },
        data: { isUsed: true },
      });
      if (claim.count === 0) {
        // Already consumed — idempotent replay returns the existing record.
        const existing = await tx.mediaAttachment.findFirst({
          where: { tenantId, originalKey: dto.objectKey, deletedAt: null },
        });
        if (existing) return this.serializeAttachment(existing);
        throw new ConflictException({
          code: "UPLOAD_ALREADY_CONFIRMED",
          message: "This upload has already been confirmed.",
        });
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

      const fileName = sanitizeFileName(dto.objectKey.split("/").pop() ?? dto.objectKey);
      const mimeType = declaredMime || signatureMime || "application/octet-stream";

      // Association guard: media may only be attached to records the caller
      // is allowed to write to. "pending"/unknown types stay unattached.
      if (dto.entityId) {
        await this.assertCanAttach(tx, ctx, tenantId, dto.entityType, dto.entityId);
      }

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

      return this.serializeAttachment(attachment);
    });
  }

  /** MediaAttachment contains BigInt columns that JSON.stringify cannot emit. */
  private serializeAttachment(a: {
    sizeBytes: bigint | number;
    [k: string]: unknown;
  }) {
    return { ...a, sizeBytes: Number(a.sizeBytes) };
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

    // Record-aware authorisation: the caller must be able to view the parent
    // record the media is attached to — tenant ownership alone is not enough.
    await this.assertCanViewAttachment(ctx, tenantId, attachment);

    const { client, bucket } = this.s3();
    const url = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: objectKey }),
      { expiresIn: 15 * 60 }
    );
    return { url, expiresIn: 900 }; // 15 min
  }

  /** Used internally by authorised KYC / platform review services after ACL checks pass. */
  async createShortLivedDownloadUrl(objectKey: string, expiresInSeconds = 300) {
    const { client, bucket } = this.s3();
    const url = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: objectKey }),
      { expiresIn: expiresInSeconds }
    );
    return { url, expiresIn: expiresInSeconds };
  }

  /**
   * List confirmed media attachments for an entity, filtered through the same
   * per-record authorisation used for signed URLs. Rows the caller cannot
   * view are silently excluded rather than failing the whole list.
   */
  async listMedia(ctx: ServerAuthContext, entityType: string, entityId?: string) {
    const tenantId = requireTenantId(ctx);

    const rows = await this.prisma.withTenant(tenantId, (tx) =>
      tx.mediaAttachment.findMany({
        where: {
          tenantId,
          entityType,
          deletedAt: null,
          isConfirmed: true,
          ...(entityId ? { entityId } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
    );

    const viewable = [];
    for (const row of rows) {
      try {
        await this.assertCanViewAttachment(ctx, tenantId, row);
        viewable.push(row);
      } catch {
        // Not authorised for this record — exclude from the list.
      }
    }
    return viewable;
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
   * Authorise attaching confirmed media to a parent record. Unknown entity
   * types cannot carry an entityId — prevents smuggling attachments onto
   * arbitrary records.
   */
  private async assertCanAttach(
    tx: Tx,
    ctx: ServerAuthContext,
    tenantId: string,
    entityType: string,
    entityId: string
  ) {
    const deny = () =>
      new ForbiddenException({
        code: "MEDIA_ATTACH_FORBIDDEN",
        message: "You cannot attach media to this record.",
      });

    switch (entityType) {
      case "community_feed_posts": {
        const post = await tx.communityFeedPost.findFirst({
          where: { id: entityId, tenantId },
          select: { authorId: true, propertyId: true },
        });
        if (!post) throw new NotFoundException("Associated post not found.");
        const canModerate =
          ctx.permissions.includes("comm:feed:manage") ||
          ctx.permissions.includes("comm:feed:moderate");
        if (post.authorId !== ctx.userId && !canModerate) throw deny();
        if (ctx.allowedPropertyIds && !ctx.allowedPropertyIds.includes(post.propertyId)) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        return;
      }
      case "community_events": {
        const event = await tx.communityEvent.findFirst({
          where: { id: entityId, tenantId },
          select: { organiserId: true, propertyId: true },
        });
        if (!event) throw new NotFoundException("Associated event not found.");
        if (
          event.organiserId !== ctx.userId &&
          !ctx.permissions.includes("comm:events:approve") &&
          !ctx.permissions.includes("comm:events:manage")
        ) {
          throw deny();
        }
        if (ctx.allowedPropertyIds && !ctx.allowedPropertyIds.includes(event.propertyId)) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        return;
      }
      case "complaints": {
        const complaint = await tx.complaint.findFirst({
          where: { id: entityId, tenantId },
          select: { reportedById: true, assignedToId: true, propertyId: true },
        });
        if (!complaint) throw new NotFoundException("Associated complaint not found.");
        const staff =
          ctx.permissions.includes("ops:complaints:assign") ||
          ctx.permissions.includes("ops:complaints:approve") ||
          ctx.roles.some((r) =>
            ["MAINTENANCE_MANAGER", "PROPERTY_MANAGER", "FACILITY_MANAGER", "ADMIN", "SUPER_ADMIN"].includes(r)
          );
        if (
          complaint.reportedById !== ctx.userId &&
          complaint.assignedToId !== ctx.userId &&
          !staff
        ) {
          throw deny();
        }
        if (ctx.allowedPropertyIds && !ctx.allowedPropertyIds.includes(complaint.propertyId)) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        return;
      }
      case "work_orders": {
        const workOrder = await tx.workOrder.findFirst({
          where: { id: entityId, tenantId },
          select: { assignedToId: true, propertyId: true },
        });
        if (!workOrder) throw new NotFoundException("Associated work order not found.");
        const staff =
          ctx.permissions.includes("ops:work_orders:manage") ||
          ctx.permissions.includes("ops:work_orders:assign") ||
          ctx.roles.some((r) =>
            ["MAINTENANCE_MANAGER", "PROPERTY_MANAGER", "FACILITY_MANAGER", "ADMIN", "SUPER_ADMIN"].includes(r)
          );
        if (workOrder.assignedToId !== ctx.userId && !staff) throw deny();
        if (ctx.allowedPropertyIds && !ctx.allowedPropertyIds.includes(workOrder.propertyId)) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        return;
      }
      case "user_profiles": {
        if (entityId !== ctx.userId) throw deny();
        return;
      }
      case "assets": {
        const asset = await tx.asset.findFirst({
          where: { id: entityId, tenantId },
          select: { propertyId: true },
        });
        if (!asset) throw new NotFoundException("Associated asset not found.");
        if (!ctx.permissions.includes("ops:assets:manage")) throw deny();
        if (ctx.allowedPropertyIds && !ctx.allowedPropertyIds.includes(asset.propertyId)) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        return;
      }
      case "organisations":
      case "organisation_kyc_documents": {
        if (entityId !== tenantId) throw deny();
        if (
          !ctx.permissions.includes("org:kyc:manage") &&
          !ctx.permissions.includes("org:profile:update")
        ) {
          throw deny();
        }
        return;
      }
      default:
        throw deny();
    }
  }

  /**
   * Authorise read access to a media attachment based on its parent record.
   * Unattached uploads are visible only to their uploader; attached media
   * follows the visibility rules of the owning record.
   */
  private async assertCanViewAttachment(
    ctx: ServerAuthContext,
    tenantId: string,
    attachment: {
      uploadedBy: string;
      entityType: string;
      entityId: string | null;
      category: string;
    }
  ) {
    // Uploader can always retrieve their own uploads.
    if (attachment.uploadedBy === ctx.userId) return;

    if (!attachment.entityId) {
      throw new ForbiddenException({
        code: "MEDIA_NOT_ATTACHED",
        message: "This upload is not associated with a record you can access.",
      });
    }

    const isModerator =
      ctx.permissions.includes("comm:feed:moderate") ||
      ctx.permissions.includes("comm:feed:manage");
    const privilegedRoles = [
      "MAINTENANCE_MANAGER",
      "PROPERTY_MANAGER",
      "RESIDENT_WELFARE_ASSOCIATION",
      "OWNER",
      "FACILITY_MANAGER",
      "ADMIN",
      "SUPER_ADMIN",
    ];

    switch (attachment.entityType) {
      case "community_feed_posts": {
        const post = await this.prisma.withTenant(tenantId, (tx) =>
          tx.communityFeedPost.findFirst({
            where: {
              id: attachment.entityId!,
              tenantId,
              OR: [
                { status: "PUBLISHED" },
                { authorId: ctx.userId },
                ...(isModerator ? [{}] : []),
              ],
            },
            select: { id: true, propertyId: true, visibility: true, authorId: true },
          })
        );
        if (!post) throw new NotFoundException("Associated post not found.");
        if (ctx.allowedPropertyIds && !ctx.allowedPropertyIds.includes(post.propertyId)) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        if (post.visibility === "PRIVATE" && post.authorId !== ctx.userId && !isModerator) {
          // PRIVATE posts: only author/moderator (recipient check would need
          // the recipients join — keep conservative).
          const isRecipient = await this.prisma.withTenant(tenantId, (tx) =>
            tx.feedPostRecipient.findFirst({
              where: { postId: post.id, userId: ctx.userId },
              select: { id: true },
            })
          );
          if (!isRecipient) {
            throw new ForbiddenException({ code: "MEDIA_FORBIDDEN", message: "No access to this media." });
          }
        }
        return;
      }
      case "community_events": {
        const event = await this.prisma.withTenant(tenantId, (tx) =>
          tx.communityEvent.findFirst({
            where: {
              id: attachment.entityId!,
              tenantId,
              OR: [
                { status: { in: ["PUBLISHED", "COMPLETED"] } },
                { organiserId: ctx.userId },
                ...(ctx.permissions.includes("comm:events:approve") ? [{}] : []),
              ],
            },
            select: { id: true, propertyId: true },
          })
        );
        if (!event) throw new NotFoundException("Associated event not found.");
        if (ctx.allowedPropertyIds && !ctx.allowedPropertyIds.includes(event.propertyId)) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        return;
      }
      case "complaints": {
        const complaint = await this.prisma.withTenant(tenantId, (tx) =>
          tx.complaint.findFirst({
            where: { id: attachment.entityId!, tenantId },
            select: { propertyId: true, reportedById: true, assignedToId: true, status: true },
          })
        );
        if (!complaint) throw new NotFoundException("Associated complaint not found.");
        if (
          ctx.allowedPropertyIds &&
          !ctx.allowedPropertyIds.includes(complaint.propertyId)
        ) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        const canViewAll =
          (ctx.permissions.includes("ops:complaints:read") &&
            (ctx.permissions.includes("ops:complaints:assign") ||
              ctx.permissions.includes("ops:complaints:approve"))) ||
          ctx.roles.some((r) => privilegedRoles.includes(r));
        if (
          !canViewAll &&
          complaint.reportedById !== ctx.userId &&
          complaint.assignedToId !== ctx.userId
        ) {
          throw new ForbiddenException({ code: "MEDIA_FORBIDDEN", message: "No access to this attachment." });
        }
        return;
      }
      case "work_orders": {
        const workOrder = await this.prisma.withTenant(tenantId, (tx) =>
          tx.workOrder.findFirst({
            where: { id: attachment.entityId!, tenantId },
            select: { propertyId: true, assignedToId: true, verifiedById: true },
          })
        );
        if (!workOrder) throw new NotFoundException("Associated work order not found.");
        if (
          ctx.allowedPropertyIds &&
          !ctx.allowedPropertyIds.includes(workOrder.propertyId)
        ) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        const canViewAll =
          ctx.permissions.includes("ops:work_orders:manage") ||
          ctx.permissions.includes("ops:work_orders:assign") ||
          ctx.roles.some((r) => privilegedRoles.includes(r));
        if (
          !canViewAll &&
          workOrder.assignedToId !== ctx.userId &&
          workOrder.verifiedById !== ctx.userId
        ) {
          throw new ForbiddenException({ code: "MEDIA_FORBIDDEN", message: "No access to this attachment." });
        }
        return;
      }
      case "organisations": {
        if (attachment.entityId !== tenantId) {
          throw new ForbiddenException({ code: "MEDIA_FORBIDDEN", message: "Cross-tenant media access denied." });
        }
        return;
      }
      case "organisation_kyc_documents": {
        if (
          !ctx.permissions.includes("org:kyc:manage") &&
          !ctx.permissions.includes("org:profile:update")
        ) {
          throw new ForbiddenException({ code: "MEDIA_FORBIDDEN", message: "No access to KYC documents." });
        }
        return;
      }
      case "assets": {
        const asset = await this.prisma.withTenant(tenantId, (tx) =>
          tx.asset.findFirst({ where: { id: attachment.entityId!, tenantId }, select: { propertyId: true } })
        );
        if (!asset) throw new NotFoundException("Associated asset not found.");
        if (!ctx.permissions.includes("ops:assets:read")) {
          throw new ForbiddenException({ code: "MEDIA_FORBIDDEN", message: "No access to asset documents." });
        }
        if (ctx.allowedPropertyIds && !ctx.allowedPropertyIds.includes(asset.propertyId)) {
          throw new ForbiddenException({ code: "PROPERTY_SCOPE_DENIED", message: "No access to this property." });
        }
        return;
      }
      default:
        throw new ForbiddenException({
          code: "MEDIA_FORBIDDEN",
          message: "You do not have access to this attachment.",
        });
    }
  }

  /**
   * Reconcile recorded usage against live attachments. Returns drift so ops
   * can detect accounting bugs. Requires STORAGE_ADMIN (controller).
   */
  async reconcileUsage(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [usage, agg] = await Promise.all([
        tx.tenantStorageUsage.findUnique({ where: { tenantId } }),
        tx.mediaAttachment.aggregate({
          where: { tenantId, deletedAt: null, isConfirmed: true },
          _sum: { sizeBytes: true },
        }),
      ]);
      const recorded = Number(usage?.usedBytes ?? 0);
      const actual = Number(agg._sum.sizeBytes ?? 0);
      return {
        tenantId,
        recordedBytes: recorded,
        attachmentBytes: actual,
        driftBytes: recorded - actual,
        inSync: recorded === actual,
      };
    });
  }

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

