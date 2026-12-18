import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

const VALID_VERIFICATION_STATUSES = new Set([
  "DRAFT",
  "INVITED",
  "SUBMITTED",
  "UNDER_REVIEW",
  "ADDITIONAL_INFORMATION_REQUIRED",
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
  "INACTIVE",
]);

function getBankCipherKey(): Buffer {
  const secret = process.env.FIELD_ENCRYPTION_KEY || process.env.JWT_SECRET || "facility360-dev-bank-key";
  return createHash("sha256").update(secret).digest();
}

function encryptAccountNumber(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getBankCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function maskAccountNumber(plain: string): string {
  const trimmed = plain.trim();
  if (trimmed.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

@Injectable()
export class VendorOperationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listVendors(
    ctx: ServerAuthContext,
    filters?: { category?: string; verificationStatus?: string; search?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.vendor.findMany({
        where: {
          tenantId,
          ...(filters?.category ? { category: filters.category } : {}),
          ...(filters?.verificationStatus ? { verificationStatus: filters.verificationStatus } : {}),
          ...(filters?.search
            ? {
                OR: [
                  { name: { contains: filters.search, mode: "insensitive" } },
                  { vendorCode: { contains: filters.search, mode: "insensitive" } },
                  { contactEmail: { contains: filters.search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          _count: { select: { documents: true, evaluations: true, purchaseOrders: true } },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async getVendorDetail(ctx: ServerAuthContext, vendorId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({
        where: { id: vendorId, tenantId },
        include: {
          documents: { orderBy: { createdAt: "desc" } },
          evaluations: { orderBy: { createdAt: "desc" }, take: 20 },
        },
      });
      if (!vendor) throw new NotFoundException("Vendor not found in tenant.");
      return vendor;
    });
  }

  async registerVendor(
    ctx: ServerAuthContext,
    body: {
      name: string;
      legalName?: string;
      tradingName?: string;
      vendorCode?: string;
      vendorType?: string;
      category: string;
      gstin?: string;
      panNumber?: string;
      msmeNumber?: string;
      taxId?: string;
      countryCode?: string;
      currency?: string;
      paymentTerms?: string;
      leadTimeDays?: number;
      minimumOrderQty?: number;
      website?: string;
      registeredAddress?: string;
      operationalAddress?: string;
      contactName: string;
      contactEmail: string;
      contactPhone?: string;
      verificationStatus?: string;
      portalUserId?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    const status = body.verificationStatus ?? "SUBMITTED";
    if (!VALID_VERIFICATION_STATUSES.has(status)) {
      throw new BadRequestException("Invalid vendor verification status.");
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const dup = await tx.vendor.findFirst({
        where: {
          tenantId,
          OR: [
            { contactEmail: body.contactEmail.toLowerCase() },
            ...(body.vendorCode ? [{ vendorCode: body.vendorCode }] : []),
          ],
        },
      });
      if (dup) throw new ConflictException("Vendor with this email or vendor code already exists.");

      const vendor = await tx.vendor.create({
        data: {
          tenantId,
          vendorCode: body.vendorCode ?? `VND-${Date.now().toString(36).toUpperCase()}`,
          name: body.name,
          legalName: body.legalName,
          tradingName: body.tradingName,
          vendorType: body.vendorType ?? "SUPPLIER",
          category: body.category,
          gstin: body.gstin,
          panNumber: body.panNumber,
          msmeNumber: body.msmeNumber,
          taxId: body.taxId,
          countryCode: body.countryCode ?? "IN",
          currency: body.currency ?? "INR",
          paymentTerms: body.paymentTerms,
          leadTimeDays: body.leadTimeDays,
          minimumOrderQty: body.minimumOrderQty,
          website: body.website,
          registeredAddress: body.registeredAddress,
          operationalAddress: body.operationalAddress,
          contactName: body.contactName,
          contactEmail: body.contactEmail.toLowerCase(),
          contactPhone: body.contactPhone,
          verificationStatus: status,
          isActive: status === "APPROVED",
          portalUserId: body.portalUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "VENDOR_REGISTERED",
          entityType: "vendors",
          entityId: vendor.id,
          metadata: { vendorCode: vendor.vendorCode, status },
        },
      });
      return vendor;
    });
  }

  async transitionVerification(
    ctx: ServerAuthContext,
    vendorId: string,
    body: { status: string; riskClassification?: string; reason?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!VALID_VERIFICATION_STATUSES.has(body.status)) {
      throw new BadRequestException("Invalid vendor verification status.");
    }
    if ((body.status === "REJECTED" || body.status === "SUSPENDED") && !body.reason?.trim()) {
      throw new BadRequestException("Reason is required when rejecting or suspending a vendor.");
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.vendor.findFirst({ where: { id: vendorId, tenantId } });
      if (!existing) throw new NotFoundException("Vendor not found.");

      const updated = await tx.vendor.update({
        where: { id: vendorId },
        data: {
          verificationStatus: body.status,
          isActive: body.status === "APPROVED",
          riskClassification: body.riskClassification ?? existing.riskClassification,
          restrictionReason: body.reason ?? existing.restrictionReason,
          verifiedById: body.status === "APPROVED" ? ctx.userId : existing.verifiedById,
          verifiedAt: body.status === "APPROVED" ? new Date() : existing.verifiedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: `VENDOR_STATUS_${body.status}`,
          entityType: "vendors",
          entityId: vendorId,
          metadata: { previousStatus: existing.verificationStatus, reason: body.reason ?? null },
        },
      });
      return updated;
    });
  }

  async addVendorDocument(
    ctx: ServerAuthContext,
    vendorId: string,
    body: { category: string; title: string; storageKey: string; mimeType: string; expiresAt?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({ where: { id: vendorId, tenantId } });
      if (!vendor) throw new NotFoundException("Vendor not found.");

      return tx.vendorDocument.create({
        data: {
          tenantId,
          vendorId,
          category: body.category,
          title: body.title,
          storageKey: body.storageKey,
          mimeType: body.mimeType,
          expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
        },
      });
    });
  }

  async verifyVendorDocument(
    ctx: ServerAuthContext,
    docId: string,
    body: { status: "VERIFIED" | "REJECTED"; rejectionReason?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.vendorDocument.findFirst({ where: { id: docId, tenantId } });
      if (!doc) throw new NotFoundException("Vendor document not found.");

      return tx.vendorDocument.update({
        where: { id: docId },
        data: {
          status: body.status,
          verifiedById: ctx.userId,
          verifiedAt: new Date(),
          rejectionReason: body.rejectionReason,
        },
      });
    });
  }

  async listBankAccounts(ctx: ServerAuthContext, vendorId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({ where: { id: vendorId, tenantId } });
      if (!vendor) throw new NotFoundException("Vendor not found.");

      const rows = await tx.vendorBankAccount.findMany({
        where: { tenantId, vendorId },
        orderBy: [{ isPrimary: "desc" }, { createdAt: "desc" }],
      });

      return rows.map((row) => ({
        id: row.id,
        vendorId: row.vendorId,
        accountHolderName: row.accountHolderName,
        bankName: row.bankName,
        branchName: row.branchName,
        accountNumberMasked: row.accountNumberMasked,
        ifscCode: row.ifscCode,
        swiftCode: row.swiftCode,
        isPrimary: row.isPrimary,
        verificationStatus: row.verificationStatus,
        createdAt: row.createdAt,
      }));
    });
  }

  async addBankAccount(
    ctx: ServerAuthContext,
    vendorId: string,
    body: {
      accountHolderName: string;
      bankName: string;
      branchName?: string;
      accountNumber: string;
      ifscCode?: string;
      swiftCode?: string;
      isPrimary?: boolean;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!body.accountNumber || body.accountNumber.trim().length < 6) {
      throw new BadRequestException("Valid bank account number is required.");
    }
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({ where: { id: vendorId, tenantId } });
      if (!vendor) throw new NotFoundException("Vendor not found.");

      if (body.isPrimary) {
        await tx.vendorBankAccount.updateMany({
          where: { tenantId, vendorId },
          data: { isPrimary: false },
        });
      }

      const account = await tx.vendorBankAccount.create({
        data: {
          tenantId,
          vendorId,
          accountHolderName: body.accountHolderName,
          bankName: body.bankName,
          branchName: body.branchName,
          accountNumberMasked: maskAccountNumber(body.accountNumber),
          accountNumberEncrypted: encryptAccountNumber(body.accountNumber.trim()),
          ifscCode: body.ifscCode,
          swiftCode: body.swiftCode,
          isPrimary: body.isPrimary ?? true,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "VENDOR_BANK_ADDED",
          entityType: "vendor_bank_accounts",
          entityId: account.id,
          metadata: { vendorId, masked: account.accountNumberMasked },
        },
      });

      return {
        id: account.id,
        vendorId: account.vendorId,
        accountHolderName: account.accountHolderName,
        bankName: account.bankName,
        accountNumberMasked: account.accountNumberMasked,
        ifscCode: account.ifscCode,
        verificationStatus: account.verificationStatus,
      };
    });
  }

  async evaluateVendor(
    ctx: ServerAuthContext,
    vendorId: string,
    body: {
      periodLabel: string;
      purchaseOrderId?: string;
      qualityRating: number;
      priceRating: number;
      deliveryRating: number;
      serviceRating: number;
      observations?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    const ratings = [body.qualityRating, body.priceRating, body.deliveryRating, body.serviceRating];
    if (ratings.some((r) => r < 1 || r > 5)) {
      throw new BadRequestException("Ratings must be between 1 and 5.");
    }
    const overallScore = Number(((ratings.reduce((a, b) => a + b, 0)) / 4).toFixed(2));

    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({ where: { id: vendorId, tenantId } });
      if (!vendor) throw new NotFoundException("Vendor not found.");

      const evaluation = await tx.vendorEvaluation.create({
        data: {
          tenantId,
          vendorId,
          purchaseOrderId: body.purchaseOrderId,
          evaluatorId: ctx.userId,
          periodLabel: body.periodLabel,
          qualityRating: body.qualityRating,
          priceRating: body.priceRating,
          deliveryRating: body.deliveryRating,
          serviceRating: body.serviceRating,
          overallScore,
          observations: body.observations,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "VENDOR_EVALUATED",
          entityType: "vendor_evaluations",
          entityId: evaluation.id,
          metadata: { vendorId, overallScore },
        },
      });
      return evaluation;
    });
  }

  async getVendorPerformance(ctx: ServerAuthContext, vendorId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({ where: { id: vendorId, tenantId } });
      if (!vendor) throw new NotFoundException("Vendor not found.");

      const [pos, returns, evaluations, rfqInvites] = await Promise.all([
        tx.purchaseOrder.findMany({
          where: { tenantId, vendorId },
          include: { items: true, goodsReceipts: true },
        }),
        tx.supplierReturn.findMany({ where: { tenantId, vendorId } }),
        tx.vendorEvaluation.findMany({ where: { tenantId, vendorId } }),
        tx.rfqVendor.findMany({ where: { tenantId, vendorId } }),
      ]);

      const totalOrders = pos.length;
      if (totalOrders === 0 && evaluations.length === 0) {
        return {
          vendorId,
          insufficientEvidence: true,
          totalOrders: 0,
          fulfillmentRatePct: null,
          onTimeDeliveryRatePct: null,
          returnCount: 0,
          rfqResponseRatePct: rfqInvites.length > 0
            ? Number(((rfqInvites.filter((r) => r.respondedAt).length / rfqInvites.length) * 100).toFixed(1))
            : null,
          averageEvaluationScore: null,
        };
      }

      const receivedOrders = pos.filter((p) => ["RECEIVED", "FULLY_RECEIVED", "CLOSED"].includes(p.status)).length;
      const withExpected = pos.filter((p) => p.expectedDeliveryAt && p.goodsReceipts.length > 0);
      const onTime = withExpected.filter((p) => {
        const firstGrn = p.goodsReceipts[0];
        return firstGrn && p.expectedDeliveryAt && firstGrn.receivedAt <= p.expectedDeliveryAt;
      }).length;
      const avgEval = evaluations.length > 0
        ? Number((evaluations.reduce((s, e) => s + Number(e.overallScore), 0) / evaluations.length).toFixed(2))
        : null;

      return {
        vendorId,
        insufficientEvidence: false,
        totalOrders,
        fulfillmentRatePct: totalOrders > 0 ? Number(((receivedOrders / totalOrders) * 100).toFixed(1)) : null,
        onTimeDeliveryRatePct: withExpected.length > 0 ? Number(((onTime / withExpected.length) * 100).toFixed(1)) : null,
        returnCount: returns.length,
        rfqResponseRatePct: rfqInvites.length > 0
          ? Number(((rfqInvites.filter((r) => r.respondedAt).length / rfqInvites.length) * 100).toFixed(1))
          : null,
        averageEvaluationScore: avgEval,
      };
    });
  }

  // Vendor Self-Service Portal (strictly scoped to portalUserId)
  async getMyVendorPortalProfile(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({
        where: { tenantId, portalUserId: ctx.userId },
        include: { documents: true },
      });
      if (!vendor) throw new ForbiddenException("No vendor portal profile linked to current user.");
      if (vendor.verificationStatus === "SUSPENDED") {
        throw new ForbiddenException("Vendor account is suspended.");
      }
      return vendor;
    });
  }

  async listMyVendorPurchaseOrders(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({ where: { tenantId, portalUserId: ctx.userId } });
      if (!vendor) throw new ForbiddenException("No vendor portal profile linked to current user.");
      return tx.purchaseOrder.findMany({
        where: { tenantId, vendorId: vendor.id },
        include: { items: { include: { item: true } } },
        orderBy: { createdAt: "desc" },
      });
    });
  }

  async acknowledgePurchaseOrderAsVendor(ctx: ServerAuthContext, poId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({ where: { tenantId, portalUserId: ctx.userId } });
      if (!vendor) throw new ForbiddenException("No vendor portal profile linked to current user.");
      if (vendor.verificationStatus === "SUSPENDED") {
        throw new ForbiddenException("Suspended vendors cannot acknowledge purchase orders.");
      }
      const po = await tx.purchaseOrder.findFirst({ where: { id: poId, tenantId, vendorId: vendor.id } });
      if (!po) throw new NotFoundException("Purchase order not found for your vendor profile.");

      return tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: "ACKNOWLEDGED", acknowledgedAt: new Date() },
      });
    });
  }
}
