import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  AssetCondition,
  AssetMovementStatus,
  AssetMovementType,
  AssetOwnershipType,
  Prisma,
  ReplacementProposalStatus,
  WarrantyClaimStatus,
} from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { assertPropertyAccess, propertyScopeWhere, requireTenantId } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class AssetsExtendedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  private async getScopedAsset(tx: Prisma.TransactionClient, ctx: ServerAuthContext, tenantId: string, assetId: string) {
    const asset = await tx.asset.findFirst({
      where: { id: assetId, tenantId, ...propertyScopeWhere(ctx) },
    });
    if (!asset) throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found" });
    return asset;
  }

  // ---- INSURANCE ----
  async listInsurance(ctx: ServerAuthContext, assetId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.getScopedAsset(tx, ctx, tenantId, assetId);
      return tx.assetInsurance.findMany({ where: { tenantId, assetId }, orderBy: { createdAt: "desc" } });
    });
  }

  async addInsurance(
    ctx: ServerAuthContext,
    assetId: string,
    input: {
      provider?: string;
      policyRef?: string;
      coverageType?: string;
      startAt?: string;
      endAt?: string;
      insuredValueInr?: number;
      premiumInr?: number;
      documentRef?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.getScopedAsset(tx, ctx, tenantId, assetId);
      return tx.assetInsurance.create({
        data: {
          tenantId,
          assetId,
          provider: input.provider ?? null,
          policyRef: input.policyRef ?? null,
          coverageType: input.coverageType ?? null,
          startAt: input.startAt ? new Date(input.startAt) : null,
          endAt: input.endAt ? new Date(input.endAt) : null,
          insuredValueInr: input.insuredValueInr ?? null,
          premiumInr: input.premiumInr ?? null,
          documentRef: input.documentRef ?? null,
          status: "ACTIVE",
        },
      });
    });
  }

  // ---- REPLACEMENT PLANNING ----
  async listReplacementProposals(ctx: ServerAuthContext, assetId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.assetReplacementProposal.findMany({
        where: { tenantId, ...(assetId ? { assetId } : {}) },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async proposeReplacement(
    ctx: ServerAuthContext,
    assetId: string,
    input: { reason?: string; proposedDate?: string; estimatedCostInr?: number; budgetRef?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const asset = await this.getScopedAsset(tx, ctx, tenantId, assetId);
      return tx.assetReplacementProposal.create({
        data: {
          tenantId,
          assetId,
          reason: input.reason ?? null,
          proposedDate: input.proposedDate ? new Date(input.proposedDate) : null,
          condition: asset.condition,
          estimatedCostInr: input.estimatedCostInr ?? null,
          budgetRef: input.budgetRef ?? null,
          status: ReplacementProposalStatus.PROPOSED,
          createdById: ctx.userId,
        },
      });
    });
  }

  async decideReplacementProposal(
    ctx: ServerAuthContext,
    proposalId: string,
    status: "APPROVED" | "REJECTED"
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const prop = await tx.assetReplacementProposal.findFirst({ where: { id: proposalId, tenantId } });
      if (!prop) throw new NotFoundException({ code: "PROPOSAL_NOT_FOUND", message: "Replacement proposal not found" });
      await this.getScopedAsset(tx, ctx, tenantId, prop.assetId);
      return tx.assetReplacementProposal.update({
        where: { id: proposalId },
        data: {
          status: status === "APPROVED" ? ReplacementProposalStatus.APPROVED : ReplacementProposalStatus.REJECTED,
          decidedById: ctx.userId,
          decidedAt: new Date(),
        },
      });
    });
  }

  // ---- CONDITION ASSESSMENTS & OWNERSHIP ----
  async recordConditionAssessment(
    ctx: ServerAuthContext,
    assetId: string,
    input: { condition: AssetCondition; observations?: string; recommendedAction?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.getScopedAsset(tx, ctx, tenantId, assetId);
      const assessment = await tx.assetConditionAssessment.create({
        data: {
          tenantId,
          assetId,
          condition: input.condition,
          observations: input.observations ?? null,
          recommendedAction: input.recommendedAction ?? null,
          assessedById: ctx.userId,
        },
      });
      await tx.asset.update({ where: { id: assetId }, data: { condition: input.condition } });
      return assessment;
    });
  }

  async recordOwnership(
    ctx: ServerAuthContext,
    assetId: string,
    input: { ownerType: AssetOwnershipType; ownerName?: string; ownerRef?: string; documentRef?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.getScopedAsset(tx, ctx, tenantId, assetId);
      return tx.assetOwnership.create({
        data: {
          tenantId,
          assetId,
          ownerType: input.ownerType,
          ownerName: input.ownerName ?? null,
          ownerRef: input.ownerRef ?? null,
          documentRef: input.documentRef ?? null,
          startAt: new Date(),
          createdById: ctx.userId,
        },
      });
    });
  }

  // ---- BULK MOVEMENT WITH PARTIAL FAILURE REPORTING ----
  async bulkRequestMovement(
    ctx: ServerAuthContext,
    input: { assetIds: string[]; toPropertyId: string; toLocation?: string; reason?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.toPropertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const destProp = await tx.property.findFirst({ where: { id: input.toPropertyId, tenantId, deletedAt: null } });
      if (!destProp) throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Destination property not found" });

      const batchId = crypto.randomUUID();
      const requested: Array<{ assetId: string; movementId: string }> = [];
      const failed: Array<{ assetId: string; reason: string }> = [];

      for (const assetId of input.assetIds) {
        const asset = await tx.asset.findFirst({ where: { id: assetId, tenantId, ...propertyScopeWhere(ctx) } });
        if (!asset) {
          failed.push({ assetId, reason: "Asset not found or outside property scope" });
          continue;
        }
        if (asset.lifecycleStatus === "DISPOSED" || asset.lifecycleStatus === "LOST") {
          failed.push({ assetId, reason: `Cannot move asset in status ${asset.lifecycleStatus}` });
          continue;
        }
        const movement = await tx.assetMovement.create({
          data: {
            tenantId,
            assetId,
            batchId,
            movementType:
              asset.propertyId === input.toPropertyId
                ? AssetMovementType.INTERNAL_TRANSFER
                : AssetMovementType.PROPERTY_TRANSFER,
            fromLocationJson: { propertyId: asset.propertyId, locationLabel: asset.locationLabel } as Prisma.InputJsonValue,
            toLocationJson: { propertyId: input.toPropertyId, locationLabel: input.toLocation ?? null } as Prisma.InputJsonValue,
            reason: input.reason ?? null,
            requestedById: ctx.userId,
            status: AssetMovementStatus.REQUESTED,
          },
        });
        requested.push({ assetId, movementId: movement.id });
      }
      return { batchId, requested, failed };
    });
  }

  // ---- WARRANTY CLAIM DECISION ----
  async decideWarrantyClaim(
    ctx: ServerAuthContext,
    claimId: string,
    input: { status: "APPROVED" | "REJECTED" | "CLOSED"; providerResponse?: string; outcome?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const claim = await tx.assetWarrantyClaim.findFirst({ where: { id: claimId, tenantId } });
      if (!claim) throw new NotFoundException({ code: "CLAIM_NOT_FOUND", message: "Warranty claim not found" });
      await this.getScopedAsset(tx, ctx, tenantId, claim.assetId);

      const nextStatus =
        input.status === "APPROVED"
          ? WarrantyClaimStatus.APPROVED
          : input.status === "REJECTED"
            ? WarrantyClaimStatus.REJECTED
            : WarrantyClaimStatus.CLOSED;

      return tx.assetWarrantyClaim.update({
        where: { id: claimId },
        data: {
          status: nextStatus,
          decision: input.status,
          providerResponse: input.providerResponse ?? claim.providerResponse,
          outcome: input.outcome ?? claim.outcome,
          decidedAt: new Date(),
          decidedById: ctx.userId,
        },
      });
    });
  }

  // ---- PRINTABLE QR LABEL & RFID/NFC BOUNDARY ----
  async getPrintableLabel(ctx: ServerAuthContext, assetId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const asset = await tx.asset.findFirst({
        where: { id: assetId, tenantId, ...propertyScopeWhere(ctx) },
        include: { property: { select: { name: true } } },
      });
      if (!asset) throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found" });
      const code = asset.assetCode ?? asset.id.slice(0, 8).toUpperCase();
      // Public label never includes financial acquisition or book value
      return {
        assetId: asset.id,
        assetCode: code,
        name: asset.name,
        propertyName: asset.property?.name ?? "",
        qrToken: asset.qrToken,
        labelText: `FACILITY360 | ${code} | ${asset.name}`,
      };
    });
  }

  async registerIdentifier(
    ctx: ServerAuthContext,
    assetId: string,
    input: { kind: "QR" | "BARCODE" | "RFID" | "NFC"; value: string; readerRef?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.getScopedAsset(tx, ctx, tenantId, assetId);
      const existing = await tx.assetIdentifier.findUnique({
        where: { tenantId_kind_value: { tenantId, kind: input.kind, value: input.value.trim() } },
      });
      if (existing) {
        throw new ConflictException({ code: "IDENTIFIER_EXISTS", message: "Identifier value already assigned" });
      }
      const record = await tx.assetIdentifier.create({
        data: {
          tenantId,
          assetId,
          kind: input.kind,
          value: input.value.trim(),
          readerRef: input.readerRef ?? null,
        },
      });
      return {
        ...record,
        hardwareStatus: input.kind === "RFID" || input.kind === "NFC" ? "CONFIGURATION_REQUIRED" : "ACTIVE",
      };
    });
  }

  // ---- PERMISSION-GATED ASSET REGISTER EXPORT ----
  async exportAssetRegister(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    const canViewFinancials = ctx.permissions.includes(PERMISSIONS.FINANCE_VIEW);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const assets = await tx.asset.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        orderBy: { createdAt: "desc" },
        take: 1000,
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "ASSET_REGISTER_EXPORTED",
        entityType: "Asset",
        entityId: propertyId ?? tenantId,
        metadata: { count: assets.length, financialFieldsIncluded: canViewFinancials },
      });

      return assets.map((a) => ({
        id: a.id,
        assetCode: a.assetCode,
        name: a.name,
        category: a.category,
        propertyId: a.propertyId,
        locationLabel: a.locationLabel,
        condition: a.condition,
        lifecycleStatus: a.lifecycleStatus,
        ...(canViewFinancials ? { acquisitionCostInr: a.acquisitionCostInr, residualValueInr: a.residualValueInr } : {}),
      }));
    });
  }
}
