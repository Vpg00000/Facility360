import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "crypto";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertScopedPropertyAccess, requireTenantId } from "../../common/scope.helper";
import { StorageService } from "../storage/storage.service";

const ALLOWED_EXTENSION_MIMES: Record<string, string[]> = {
  pdf: ["application/pdf"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  csv: ["text/csv", "application/csv", "text/plain"],
  txt: ["text/plain"],
  json: ["application/json"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  webp: ["image/webp"],
};

const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024; // 25 MB

const DEFAULT_DOCUMENT_CATEGORIES = [
  { code: "ORG_KYC", name: "Organisation & KYC Documents", moduleScope: "ORGANISATION", defaultRetentionDays: 3650, requiresApproval: true },
  { code: "PROPERTY_DEED", name: "Property Ownership, Leases & Plans", moduleScope: "PROPERTY", defaultRetentionDays: 3650, requiresApproval: true },
  { code: "WORKFORCE_ID", name: "Employee & Contractor Compliance", moduleScope: "EMPLOYEE", defaultRetentionDays: 2555, requiresApproval: true },
  { code: "VENDOR_KYC", name: "Vendor KYC & Banking Documents", moduleScope: "VENDOR", defaultRetentionDays: 2555, requiresApproval: true },
  { code: "ASSET_MANUAL", name: "Asset Manuals, Warranties & Calibration", moduleScope: "ASSET", defaultRetentionDays: 2555, requiresApproval: false },
  { code: "OPERATIONAL_SOP", name: "Operational Checklists, Permits & Reports", moduleScope: "WORK_ORDER", defaultRetentionDays: 1825, requiresApproval: false },
  { code: "FINANCIAL_RECORD", name: "Invoices, Receipts & Tax Records", moduleScope: "FINANCE", defaultRetentionDays: 2920, requiresApproval: true },
  { code: "COMMUNITY_NOTICE", name: "Community Rules, Notices & Minutes", moduleScope: "COMMUNITY", defaultRetentionDays: 1825, requiresApproval: true },
  { code: "CONTRACT_AGREEMENT", name: "Contracts, SLAs & Amendments", moduleScope: "CONTRACT", defaultRetentionDays: 3650, requiresApproval: true },
];

function sanitizeFileName(raw: string): string {
  const base = raw.split(/[/\\]/).pop() ?? "document";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_{2,}/g, "_");
  return cleaned.slice(0, 180) || "document";
}

function validateFileMetadata(fileName: string, mimeType: string, fileSizeBytes: number) {
  const sanitized = sanitizeFileName(fileName);
  const ext = sanitized.includes(".") ? sanitized.split(".").pop()!.toLowerCase() : "";
  const allowedMimes = ALLOWED_EXTENSION_MIMES[ext];
  if (!allowedMimes) {
    throw new BadRequestException(`Unsupported file extension ".${ext || "unknown"}"`);
  }
  if (!allowedMimes.includes(mimeType.toLowerCase())) {
    throw new BadRequestException(`MIME type "${mimeType}" does not match extension ".${ext}"`);
  }
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0 || fileSizeBytes > MAX_DOCUMENT_BYTES) {
    throw new BadRequestException(`File size must be between 1 byte and ${MAX_DOCUMENT_BYTES} bytes`);
  }
  return { sanitized, ext };
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async listCategories(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.documentCategory.findMany({
        where: { tenantId },
        orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      });
      if (existing.length > 0) return existing;

      await tx.documentCategory.createMany({
        data: DEFAULT_DOCUMENT_CATEGORIES.map((cat) => ({
          tenantId,
          ...cat,
          isSystem: true,
        })),
        skipDuplicates: true,
      });
      return tx.documentCategory.findMany({
        where: { tenantId },
        orderBy: [{ isSystem: "desc" }, { name: "asc" }],
      });
    });
  }

  async createCategory(
    ctx: ServerAuthContext,
    dto: {
      code: string;
      name: string;
      moduleScope?: string;
      defaultRetentionDays?: number;
      requiresApproval?: boolean;
      metadataSchemaJson?: Record<string, unknown>;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const code = dto.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "_");
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dup = await tx.documentCategory.findFirst({ where: { tenantId, code } });
      if (dup) throw new ConflictException(`Document category ${code} already exists`);
      return tx.documentCategory.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          moduleScope: dto.moduleScope ?? "GENERAL",
          defaultRetentionDays: dto.defaultRetentionDays ?? 2555,
          requiresApproval: dto.requiresApproval ?? true,
          metadataSchemaJson: (dto.metadataSchemaJson as any) ?? undefined,
          isSystem: false,
        },
      });
    });
  }

  async registerDocument(
    ctx: ServerAuthContext,
    dto: {
      title: string;
      description?: string;
      categoryCode: string;
      moduleType?: string;
      entityType?: string;
      entityId?: string;
      propertyId?: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      checksumSha256?: string;
      securityClassification?: string;
      accessScope?: string;
      effectiveDate?: string;
      expiryDate?: string;
      metadataJson?: Record<string, unknown>;
      tags?: string[];
      requestOcr?: boolean;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    if (dto.propertyId) {
      assertScopedPropertyAccess(ctx, dto.propertyId);
    }
    const { sanitized, ext } = validateFileMetadata(dto.fileName, dto.mimeType, dto.fileSizeBytes);
    const checksum =
      dto.checksumSha256 && /^[a-f0-9]{64}$/i.test(dto.checksumSha256)
        ? dto.checksumSha256.toLowerCase()
        : createHash("sha256").update(`${tenantId}:${sanitized}:${dto.fileSizeBytes}:${Date.now()}`).digest("hex");

    const objectKey = `tenants/${tenantId}/documents/${randomUUID()}/${sanitized}`;
    const scanConfigured = Boolean(process.env.MALWARE_SCANNER_ENDPOINT);
    const ocrConfigured = Boolean(process.env.OCR_PROVIDER_ENDPOINT);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const category = await tx.documentCategory.findFirst({
        where: { tenantId, code: dto.categoryCode },
      });
      const retentionDays = category?.defaultRetentionDays ?? 2555;
      const retentionUntil = new Date(Date.now() + retentionDays * 86400_000);
      const docNumber = await nextDocumentNumber(tx as any, tenantId, "DOC");

      const doc = await tx.documentRecord.create({
        data: {
          tenantId,
          documentNumber: docNumber,
          title: dto.title.trim(),
          description: dto.description?.trim(),
          categoryId: category?.id,
          categoryCode: dto.categoryCode,
          moduleType: dto.moduleType ?? category?.moduleScope ?? "GENERAL",
          entityType: dto.entityType,
          entityId: dto.entityId,
          propertyId: dto.propertyId,
          fileName: sanitized,
          objectKey,
          fileExtension: ext,
          mimeType: dto.mimeType.toLowerCase(),
          fileSizeBytes: BigInt(dto.fileSizeBytes),
          checksumSha256: checksum,
          currentVersion: 1,
          status: category?.requiresApproval === false ? "ACTIVE" : "UPLOADED",
          scanStatus: scanConfigured ? "SCAN_PENDING" : "SCAN_NOT_CONFIGURED",
          ocrStatus: dto.requestOcr ? (ocrConfigured ? "OCR_REQUESTED" : "OCR_UNAVAILABLE") : "NOT_REQUESTED",
          securityClassification: dto.securityClassification ?? "INTERNAL",
          accessScope: dto.accessScope ?? "TENANT",
          effectiveDate: dto.effectiveDate ? new Date(dto.effectiveDate) : null,
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
          retentionUntil,
          metadataJson: (dto.metadataJson as any) ?? undefined,
          tagsJson: dto.tags ? (dto.tags as any) : undefined,
          ownerId: ctx.userId,
          uploadedById: ctx.userId,
        },
      });

      await tx.documentVersion.create({
        data: {
          tenantId,
          documentId: doc.id,
          versionNumber: 1,
          versionTitle: "Initial Upload",
          changeSummary: "Initial document registration",
          fileName: sanitized,
          objectKey,
          mimeType: dto.mimeType.toLowerCase(),
          fileSizeBytes: BigInt(dto.fileSizeBytes),
          checksumSha256: checksum,
          status: doc.status === "ACTIVE" ? "ACTIVE" : "DRAFT",
          isCurrent: true,
          uploadedById: ctx.userId,
          effectiveDate: doc.effectiveDate,
        },
      });

      return this.serializeDoc(doc);
    });
  }

  async listDocuments(
    ctx: ServerAuthContext,
    filters: {
      categoryCode?: string;
      moduleType?: string;
      entityId?: string;
      propertyId?: string;
      status?: string;
      q?: string;
      expiringWithinDays?: number;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const where: any = { tenantId };
      if (filters.categoryCode) where.categoryCode = filters.categoryCode;
      if (filters.moduleType) where.moduleType = filters.moduleType;
      if (filters.entityId) where.entityId = filters.entityId;
      if (filters.propertyId) where.propertyId = filters.propertyId;
      if (filters.status) where.status = filters.status;
      if (filters.q) {
        where.OR = [
          { title: { contains: filters.q, mode: "insensitive" } },
          { documentNumber: { contains: filters.q, mode: "insensitive" } },
          { fileName: { contains: filters.q, mode: "insensitive" } },
        ];
      }
      if (filters.expiringWithinDays && filters.expiringWithinDays > 0) {
        const cutoff = new Date(Date.now() + filters.expiringWithinDays * 86400_000);
        where.expiryDate = { lte: cutoff, gte: new Date() };
      }

      const rows = await tx.documentRecord.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        take: 100,
      });
      return rows.map((r) => this.serializeDoc(r));
    });
  }

  async getDocumentDetail(ctx: ServerAuthContext, documentId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.documentRecord.findFirst({
        where: { id: documentId, tenantId },
        include: {
          versions: { orderBy: { versionNumber: "desc" } },
          approvals: { orderBy: { createdAt: "desc" } },
          legalHolds: { orderBy: { createdAt: "desc" } },
        },
      });
      if (!doc) throw new NotFoundException("Document not found");
      if (doc.propertyId) {
        assertScopedPropertyAccess(ctx, doc.propertyId);
      }
      return {
        ...this.serializeDoc(doc),
        versions: doc.versions.map((v) => ({ ...v, fileSizeBytes: Number(v.fileSizeBytes) })),
        approvals: doc.approvals,
        legalHolds: doc.legalHolds,
      };
    });
  }

  async addVersion(
    ctx: ServerAuthContext,
    documentId: string,
    dto: {
      versionTitle: string;
      changeSummary?: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      checksumSha256?: string;
      effectiveDate?: string;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const { sanitized } = validateFileMetadata(dto.fileName, dto.mimeType, dto.fileSizeBytes);
    const checksum =
      dto.checksumSha256 && /^[a-f0-9]{64}$/i.test(dto.checksumSha256)
        ? dto.checksumSha256.toLowerCase()
        : createHash("sha256").update(`${tenantId}:${documentId}:${sanitized}:${Date.now()}`).digest("hex");
    const objectKey = `tenants/${tenantId}/documents/${documentId}/v-${randomUUID()}/${sanitized}`;

    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.documentRecord.findFirst({ where: { id: documentId, tenantId } });
      if (!doc) throw new NotFoundException("Document not found");
      if (doc.status === "ARCHIVED") {
        throw new BadRequestException("Cannot add a version to an archived document");
      }

      const latest = await tx.documentVersion.findFirst({
        where: { documentId, tenantId },
        orderBy: { versionNumber: "desc" },
      });
      const nextVer = (latest?.versionNumber ?? doc.currentVersion) + 1;

      const version = await tx.documentVersion.create({
        data: {
          tenantId,
          documentId,
          versionNumber: nextVer,
          versionTitle: dto.versionTitle.trim(),
          changeSummary: dto.changeSummary?.trim(),
          fileName: sanitized,
          objectKey,
          mimeType: dto.mimeType.toLowerCase(),
          fileSizeBytes: BigInt(dto.fileSizeBytes),
          checksumSha256: checksum,
          status: "PENDING_APPROVAL",
          isCurrent: false,
          uploadedById: ctx.userId,
          effectiveDate: dto.effectiveDate ? new Date(dto.effectiveDate) : null,
        },
      });

      await tx.documentRecord.update({
        where: { id: documentId },
        data: { status: "PENDING_APPROVAL" },
      });

      return { ...version, fileSizeBytes: Number(version.fileSizeBytes) };
    });
  }

  async submitForReview(ctx: ServerAuthContext, documentId: string, dto: { stage?: string; assignedRole?: string }) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.documentRecord.findFirst({ where: { id: documentId, tenantId } });
      if (!doc) throw new NotFoundException("Document not found");

      const approval = await tx.documentApproval.create({
        data: {
          tenantId,
          documentId,
          versionNumber: doc.currentVersion,
          stage: dto.stage ?? "REVIEW",
          assignedRole: dto.assignedRole ?? "ORG_ADMIN",
          decision: "PENDING",
        },
      });

      await tx.documentRecord.update({
        where: { id: documentId },
        data: { status: "PENDING_REVIEW" },
      });
      return approval;
    });
  }

  async decideApproval(
    ctx: ServerAuthContext,
    documentId: string,
    dto: { decision: "APPROVED" | "REJECTED" | "CORRECTION_REQUESTED"; comment?: string; versionNumber?: number },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.documentRecord.findFirst({ where: { id: documentId, tenantId } });
      if (!doc) throw new NotFoundException("Document not found");

      const targetVersion = dto.versionNumber ?? doc.currentVersion;
      const version = await tx.documentVersion.findFirst({
        where: { documentId, tenantId, versionNumber: targetVersion },
      });

      // Separation of duties: uploader cannot independently approve confidential/restricted documents
      if (
        dto.decision === "APPROVED" &&
        (doc.securityClassification === "CONFIDENTIAL" || doc.securityClassification === "RESTRICTED") &&
        (version?.uploadedById ?? doc.uploadedById) === ctx.userId
      ) {
        throw new ForbiddenException("Separation of duties: uploader cannot approve their own confidential/restricted document");
      }

      const approval = await tx.documentApproval.create({
        data: {
          tenantId,
          documentId,
          versionNumber: targetVersion,
          stage: "APPROVAL",
          reviewerId: ctx.userId,
          decision: dto.decision,
          comment: dto.comment?.trim(),
          decidedAt: new Date(),
        },
      });

      if (dto.decision === "APPROVED") {
        if (version && !version.isCurrent) {
          await tx.documentVersion.updateMany({
            where: { documentId, tenantId, isCurrent: true },
            data: { isCurrent: false, status: "SUPERSEDED", supersededAt: new Date() },
          });
          await tx.documentVersion.update({
            where: { id: version.id },
            data: { isCurrent: true, status: "ACTIVE", approvedById: ctx.userId, approvedAt: new Date() },
          });
          await tx.documentRecord.update({
            where: { id: documentId },
            data: {
              currentVersion: version.versionNumber,
              fileName: version.fileName,
              objectKey: version.objectKey,
              mimeType: version.mimeType,
              fileSizeBytes: version.fileSizeBytes,
              checksumSha256: version.checksumSha256,
              status: "ACTIVE",
              approvedById: ctx.userId,
              approvedAt: new Date(),
            },
          });
        } else {
          await tx.documentRecord.update({
            where: { id: documentId },
            data: { status: "APPROVED", approvedById: ctx.userId, approvedAt: new Date() },
          });
        }
      } else {
        await tx.documentRecord.update({
          where: { id: documentId },
          data: { status: dto.decision === "REJECTED" ? "REJECTED" : "PENDING_REVIEW" },
        });
      }

      return approval;
    });
  }

  async verifyDocument(ctx: ServerAuthContext, documentId: string, note?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.documentRecord.findFirst({ where: { id: documentId, tenantId } });
      if (!doc) throw new NotFoundException("Document not found");
      if (doc.uploadedById === ctx.userId && doc.securityClassification === "RESTRICTED") {
        throw new ForbiddenException("Separation of duties: uploader cannot verify restricted documents");
      }
      const updated = await tx.documentRecord.update({
        where: { id: documentId },
        data: {
          status: "VERIFIED",
          verifiedById: ctx.userId,
          verifiedAt: new Date(),
          description: note ? `${doc.description ? `${doc.description}\n` : ""}Verified: ${note}` : doc.description,
        },
      });
      return this.serializeDoc(updated);
    });
  }

  async getDownloadAccess(ctx: ServerAuthContext, documentId: string) {
    const tenantId = requireTenantId(ctx);
    const doc = await this.prisma.withTenant(tenantId, async (tx) => {
      const found = await tx.documentRecord.findFirst({ where: { id: documentId, tenantId } });
      if (!found) throw new NotFoundException("Document not found");
      return found;
    });

    if (doc.propertyId) {
      assertScopedPropertyAccess(ctx, doc.propertyId);
    }
    if (doc.scanStatus === "SCAN_INFECTED") {
      throw new ForbiddenException("Document is quarantined due to malware scan finding");
    }
    if (doc.status === "UNAVAILABLE" || doc.status === "DELETED_PENDING_RETENTION") {
      throw new ForbiddenException("Document is not available for download");
    }

    const signed = await this.storage.createShortLivedDownloadUrl(doc.objectKey, 300);
    return {
      documentId: doc.id,
      documentNumber: doc.documentNumber,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      checksumSha256: doc.checksumSha256,
      scanStatus: doc.scanStatus,
      objectKey: doc.objectKey,
      downloadUrl: signed.url,
      expiresInSeconds: signed.expiresIn,
      storageMode: signed.url ? "PRESIGNED_S3" : "CONFIGURATION_REQUIRED",
    };
  }

  async placeLegalHold(ctx: ServerAuthContext, documentId: string, dto: { reason: string; matterRef?: string }) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.documentRecord.findFirst({ where: { id: documentId, tenantId } });
      if (!doc) throw new NotFoundException("Document not found");

      const hold = await tx.documentLegalHold.create({
        data: {
          tenantId,
          documentId,
          reason: dto.reason.trim(),
          matterRef: dto.matterRef?.trim(),
          placedById: ctx.userId,
          status: "ACTIVE",
        },
      });
      await tx.documentRecord.update({
        where: { id: documentId },
        data: { legalHoldActive: true },
      });
      return hold;
    });
  }

  async releaseLegalHold(ctx: ServerAuthContext, holdId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const hold = await tx.documentLegalHold.findFirst({ where: { id: holdId, tenantId } });
      if (!hold) throw new NotFoundException("Legal hold not found");

      const updated = await tx.documentLegalHold.update({
        where: { id: holdId },
        data: { status: "RELEASED", releasedById: ctx.userId, releasedAt: new Date() },
      });

      const activeRemaining = await tx.documentLegalHold.count({
        where: { tenantId, documentId: hold.documentId, status: "ACTIVE" },
      });
      if (activeRemaining === 0) {
        await tx.documentRecord.update({
          where: { id: hold.documentId },
          data: { legalHoldActive: false },
        });
      }
      return updated;
    });
  }

  async upsertRetentionPolicy(
    ctx: ServerAuthContext,
    dto: { categoryCode: string; retentionDays: number; startEvent?: string; autoArchive?: boolean; requiresApprovalForDelete?: boolean },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      return tx.documentRetentionPolicy.upsert({
        where: { tenantId_categoryCode: { tenantId, categoryCode: dto.categoryCode } },
        create: {
          tenantId,
          categoryCode: dto.categoryCode,
          retentionDays: dto.retentionDays,
          startEvent: dto.startEvent ?? "CREATED",
          autoArchive: dto.autoArchive ?? true,
          requiresApprovalForDelete: dto.requiresApprovalForDelete ?? true,
        },
        update: {
          retentionDays: dto.retentionDays,
          startEvent: dto.startEvent ?? "CREATED",
          autoArchive: dto.autoArchive ?? true,
          requiresApprovalForDelete: dto.requiresApprovalForDelete ?? true,
        },
      });
    });
  }

  async archiveOrDeleteDocument(ctx: ServerAuthContext, documentId: string, mode: "ARCHIVE" | "DELETE") {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.documentRecord.findFirst({ where: { id: documentId, tenantId } });
      if (!doc) throw new NotFoundException("Document not found");

      if (mode === "DELETE") {
        if (doc.legalHoldActive) {
          throw new ForbiddenException("Document cannot be deleted while under an active legal hold");
        }
        if (doc.retentionUntil && doc.retentionUntil > new Date()) {
          throw new ForbiddenException(`Document is under retention until ${doc.retentionUntil.toISOString().slice(0, 10)}`);
        }
        const updated = await tx.documentRecord.update({
          where: { id: documentId },
          data: { status: "DELETED_PENDING_RETENTION", archivedAt: new Date() },
        });
        return this.serializeDoc(updated);
      }

      const archived = await tx.documentRecord.update({
        where: { id: documentId },
        data: { status: "ARCHIVED", archivedAt: new Date() },
      });
      return this.serializeDoc(archived);
    });
  }

  async getDashboardSummary(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 86400_000);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [total, pendingReview, expiringSoon, expired, legalHeld, archived] = await Promise.all([
        tx.documentRecord.count({ where: { tenantId } }),
        tx.documentRecord.count({ where: { tenantId, status: { in: ["UPLOADED", "PENDING_REVIEW", "PENDING_APPROVAL"] } } }),
        tx.documentRecord.count({ where: { tenantId, expiryDate: { gte: now, lte: in30Days } } }),
        tx.documentRecord.count({ where: { tenantId, expiryDate: { lt: now }, status: { not: "ARCHIVED" } } }),
        tx.documentRecord.count({ where: { tenantId, legalHoldActive: true } }),
        tx.documentRecord.count({ where: { tenantId, status: "ARCHIVED" } }),
      ]);
      return { total, pendingReview, expiringSoon, expired, legalHeld, archived };
    });
  }

  private serializeDoc<T extends { fileSizeBytes: bigint }>(doc: T) {
    return { ...doc, fileSizeBytes: Number(doc.fileSizeBytes) };
  }
}
