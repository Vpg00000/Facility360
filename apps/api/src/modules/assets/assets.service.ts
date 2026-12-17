import crypto from "crypto";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import {
  AssetAuditInput,
  AssetCustodyInput,
  AssetDisposalInput,
  AssetMovementInput,
  AssetWarrantyInput,
  AssetAmcInput,
  CalibrationInput,
  CalibrationRecordInput,
  CreateAssetCategoryInput,
  CreateAssetInput,
  LifecycleTransitionInput,
  UpdateAssetInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class AssetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async listAssets(ctx: ServerAuthContext, filters: { propertyId?: string; category?: string; search?: string; status?: string; page: number; pageSize: number }) {
    const tenantId = requireTenantId(ctx);
    if (filters.propertyId) assertPropertyAccess(ctx, filters.propertyId);
    const page = Number.isFinite(filters.page) && filters.page > 0 ? filters.page : 1;
    const pageSize = Math.min(Number.isFinite(filters.pageSize) ? filters.pageSize : 50, 200);
    const pageSizeSafe = pageSize > 0 ? pageSize : 50;

    return this.prisma.withTenant(tenantId, async (tx) => {
      const where = {
        tenantId,
        isActive: filters.status === "INACTIVE" ? false : true,
        ...(filters.propertyId ? { propertyId: filters.propertyId } : propertyScopeWhere(ctx)),
        ...(filters.category ? { category: filters.category } : {}),
        ...(filters.status && filters.status !== "ACTIVE" && filters.status !== "INACTIVE" ? { lifecycleStatus: filters.status as never } : {}),
        ...(filters.search ? { OR: [
          { name: { contains: filters.search, mode: "insensitive" as const } },
          { assetCode: { contains: filters.search, mode: "insensitive" as const } },
          { serialNumber: { contains: filters.search, mode: "insensitive" as const } },
          { qrToken: { contains: filters.search, mode: "insensitive" as const } },
        ] } : {}),
      };
      const [items, total] = await Promise.all([
        tx.asset.findMany({
        where: {
          ...where,
        },
        include: {
          property: { select: { id: true, name: true, code: true } },
          _count: { select: { workOrders: true, pmSchedules: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSizeSafe,
        take: pageSizeSafe,
        }),
        tx.asset.count({ where }),
      ]);
      return { items, total, page, pageSize: pageSizeSafe };
    });
  }

  async createAsset(ctx: ServerAuthContext, input: CreateAssetInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const qrToken = `F360-AST-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const assetCode = input.assetCode ?? `AST-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;

    const asset = await this.prisma.withTenant(tenantId, async (tx) => {
      const prop = await tx.property.findFirst({
        where: { id: input.propertyId, tenantId, deletedAt: null },
      });
      if (!prop) {
        throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Property not found" });
      }
      if (input.categoryId) {
        const category = await tx.assetCategory.findFirst({ where: { id: input.categoryId, tenantId, isActive: true } });
        if (!category) throw new BadRequestException({ code: "ASSET_CATEGORY_NOT_FOUND", message: "Category not found or inactive" });
      }
      const duplicateCode = await tx.asset.findFirst({ where: { tenantId, assetCode } });
      if (duplicateCode) throw new ConflictException({ code: "ASSET_CODE_DUPLICATE", message: "Asset code already exists" });
      return tx.asset.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          name: input.name,
          category: input.category,
          assetCode,
          serialNumber: input.serialNumber ?? null,
          qrToken,
          locationLabel: input.locationLabel,
          amcVendorName: input.amcVendorName ?? null,
          warrantyEnd: input.warrantyEnd ? new Date(input.warrantyEnd) : null,
          purchaseCostInr: input.purchaseCostInr ?? null,
          description: input.description ?? null,
          subcategory: input.subcategory ?? null,
          assetType: input.assetType ?? null,
          classification: input.classification ?? null,
          categoryId: input.categoryId ?? null,
          criticality: input.criticality ?? null,
          lifecycleStatus: input.lifecycleStatus ?? "REGISTERED",
          operationalStatus: input.operationalStatus ?? null,
          manufacturer: input.manufacturer ?? null,
          brand: input.brand ?? null,
          model: input.model ?? null,
          modelNumber: input.modelNumber ?? null,
          countryOfOrigin: input.countryOfOrigin ?? null,
          manufacturingDate: input.manufacturingDate ? new Date(input.manufacturingDate) : null,
          acquisitionDate: input.acquisitionDate ? new Date(input.acquisitionDate) : null,
          acquisitionMethod: input.acquisitionMethod ?? null,
          purchaseRef: input.purchaseRef ?? null,
          poId: input.poId ?? null,
          grnId: input.grnId ?? null,
          vendorId: input.vendorId ?? null,
          acquisitionCostInr: input.acquisitionCostInr ?? null,
          currency: input.currency ?? "INR",
          taxRef: input.taxRef ?? null,
          invoiceRef: input.invoiceRef ?? null,
          buildingId: input.buildingId ?? null,
          floorId: input.floorId ?? null,
          unitId: input.unitId ?? null,
          departmentId: input.departmentId ?? null,
          custodianId: input.custodianId ?? null,
          custodianType: input.custodianType ?? null,
          assetManagerId: input.assetManagerId ?? null,
          commissioningDate: input.commissioningDate ? new Date(input.commissioningDate) : null,
          usefulLifeMonths: input.usefulLifeMonths ?? null,
          capitalizedAt: input.capitalizedAt ? new Date(input.capitalizedAt) : null,
          residualValueInr: input.residualValueInr ?? null,
          depreciationMethod: input.depreciationMethod ?? null,
          costCenter: input.costCenter ?? null,
          ledgerRef: input.ledgerRef ?? null,
          parentAssetId: input.parentAssetId ?? null,
          isSerialized: input.isSerialized ?? false,
          condition: input.condition ?? "GOOD",
          notes: input.notes ?? null,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ASSET_REGISTERED",
      entityType: "Asset",
      entityId: asset.id,
      metadata: { qrToken: asset.qrToken, category: asset.category },
    });

    return asset;
  }

  private async getScopedAsset(ctx: ServerAuthContext, assetId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const asset = await tx.asset.findFirst({
        where: { id: assetId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!asset) throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found" });
      return asset;
    });
  }

  async getAsset(ctx: ServerAuthContext, assetId: string) {
    const tenantId = requireTenantId(ctx);
    await this.getScopedAsset(ctx, assetId);
    return this.prisma.withTenant(tenantId, async (tx) => tx.asset.findFirst({
      where: { id: assetId, tenantId, ...propertyScopeWhere(ctx) },
      include: {
        property: true,
        identifiers: true,
        ownerships: { orderBy: { createdAt: "desc" } },
        custodies: { orderBy: { createdAt: "desc" } },
        movements: { orderBy: { createdAt: "desc" } },
        lifecycleEvents: { orderBy: { createdAt: "desc" } },
        conditionAssessments: { orderBy: { assessedAt: "desc" } },
        warranties: { include: { claims: true }, orderBy: { createdAt: "desc" } },
        serviceVisits: { orderBy: { createdAt: "desc" } },
        calibrations: { include: { records: true }, orderBy: { createdAt: "desc" } },
        insurances: { orderBy: { createdAt: "desc" } },
        depreciations: { include: { entries: { orderBy: { period: "desc" } } } },
        auditItems: { include: { audit: true }, orderBy: { createdAt: "desc" } },
        disposals: { orderBy: { createdAt: "desc" } },
        replacementProposals: { orderBy: { createdAt: "desc" } },
        workOrders: { take: 20, orderBy: { createdAt: "desc" } },
        pmSchedules: { where: { isActive: true }, orderBy: { nextDueAt: "asc" } },
      },
    }));
  }

  async updateAsset(ctx: ServerAuthContext, assetId: string, input: UpdateAssetInput) {
    const tenantId = requireTenantId(ctx);
    await this.getScopedAsset(ctx, assetId);
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value !== undefined) data[key] = ["manufacturingDate", "acquisitionDate", "commissioningDate", "capitalizedAt"].includes(key) ? new Date(value as string) : value;
    }
    if (input.assetCode) {
      const duplicate = await this.prisma.withTenant(tenantId, (tx) => tx.asset.findFirst({ where: { tenantId, assetCode: input.assetCode, NOT: { id: assetId } } }));
      if (duplicate) throw new ConflictException({ code: "ASSET_CODE_DUPLICATE", message: "Asset code already exists" });
    }
    const asset = await this.prisma.withTenant(tenantId, (tx) => tx.asset.update({ where: { id: assetId }, data }));
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_UPDATED", entityType: "Asset", entityId: assetId, metadata: { changedFields: Object.keys(data) } });
    return asset;
  }

  async listCategories(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) => tx.assetCategory.findMany({ where: { tenantId, isActive: true }, include: { children: true }, orderBy: { name: "asc" } }));
  }

  async createCategory(ctx: ServerAuthContext, input: CreateAssetCategoryInput) {
    const tenantId = requireTenantId(ctx);
    const category = await this.prisma.withTenant(tenantId, async (tx) => {
      if (input.parentId) {
        const parent = await tx.assetCategory.findFirst({ where: { id: input.parentId, tenantId, isActive: true } });
        if (!parent) throw new BadRequestException({ code: "ASSET_CATEGORY_NOT_FOUND", message: "Parent category not found" });
      }
      const duplicate = await tx.assetCategory.findFirst({ where: { tenantId, code: input.code } });
      if (duplicate) throw new ConflictException({ code: "ASSET_CATEGORY_DUPLICATE", message: "Category code already exists" });
      return tx.assetCategory.create({ data: {
        tenantId,
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        parentId: input.parentId ?? null,
        depreciationEligible: input.depreciationEligible ?? false,
        maintenanceApplicable: input.maintenanceApplicable ?? true,
        calibrationApplicable: input.calibrationApplicable ?? false,
        warrantyApplicable: input.warrantyApplicable ?? true,
        defaultCriticality: input.defaultCriticality ?? null,
        ...(input.applicablePropertyTypes ? { applicablePropertyTypes: input.applicablePropertyTypes } : {}),
        isActive: input.isActive ?? true,
      } });
    });
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_CATEGORY_CREATED", entityType: "AssetCategory", entityId: category.id });
    return category;
  }

  async transitionLifecycle(ctx: ServerAuthContext, assetId: string, input: LifecycleTransitionInput) {
    const tenantId = requireTenantId(ctx);
    const asset = await this.getScopedAsset(ctx, assetId);
    const allowedTerminal = ["LOST", "STOLEN", "RETIRED", "DISPOSED", "SOLD", "ARCHIVED"];
    if (allowedTerminal.includes(asset.lifecycleStatus) && allowedTerminal.includes(input.toStatus) && asset.lifecycleStatus !== input.toStatus) {
      throw new BadRequestException({ code: "ASSET_TERMINAL_STATUS", message: "Asset is already in a terminal lifecycle status" });
    }
    const updated = await this.prisma.withTenant(tenantId, (tx) => tx.asset.update({
      where: { id: assetId },
      data: { lifecycleStatus: input.toStatus, condition: input.toStatus === "RETIRED" || input.toStatus === "DISPOSED" ? "RETIRED" : asset.condition, conditionUpdatedAt: new Date() },
    }));
    await this.prisma.withTenant(tenantId, (tx) => tx.assetLifecycleEvent.create({ data: { tenantId, assetId, fromStatus: asset.lifecycleStatus, toStatus: input.toStatus, actorId: ctx.userId, reason: input.reason ?? null, reference: input.reference ?? null } }));
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_LIFECYCLE_CHANGED", entityType: "Asset", entityId: assetId, metadata: { from: asset.lifecycleStatus, to: input.toStatus } });
    return updated;
  }

  async assignCustody(ctx: ServerAuthContext, assetId: string, input: AssetCustodyInput) {
    const tenantId = requireTenantId(ctx);
    await this.getScopedAsset(ctx, assetId);
    const custody = await this.prisma.withTenant(tenantId, async (tx) => {
      await tx.assetCustody.updateMany({ where: { tenantId, assetId, status: "ACTIVE" }, data: { status: "RETURNED", endAt: new Date(), notes: input.notes ?? null } });
      const created = await tx.assetCustody.create({ data: { tenantId, assetId, custodianType: input.custodianType, custodianId: input.custodianId, custodianName: input.custodianName ?? null, startAt: input.startAt ? new Date(input.startAt) : new Date(), handoverById: ctx.userId, handoverAt: new Date(), status: "ACTIVE", notes: input.notes ?? null } });
      await tx.asset.update({ where: { id: assetId }, data: { custodianId: input.custodianId, custodianType: input.custodianType } });
      return created;
    });
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_CUSTODY_ASSIGNED", entityType: "Asset", entityId: assetId, metadata: { custodyId: custody.id } });
    return custody;
  }

  async requestMovement(ctx: ServerAuthContext, assetId: string, input: AssetMovementInput) {
    const tenantId = requireTenantId(ctx);
    const asset = await this.getScopedAsset(ctx, assetId);
    if (input.propertyId && input.propertyId !== asset.propertyId) assertPropertyAccess(ctx, input.propertyId);
    const movement = await this.prisma.withTenant(tenantId, (tx) => tx.assetMovement.create({ data: {
      tenantId,
      assetId,
      movementType: input.movementType,
      status: "REQUESTED",
      fromLocationJson: { propertyId: asset.propertyId, locationLabel: asset.locationLabel },
      toLocationJson: input.toLocationJson as object,
      reason: input.reason ?? null,
      requestedById: ctx.userId,
      responsibleId: input.responsibleId ?? null,
      plannedAt: input.plannedAt ? new Date(input.plannedAt) : null,
    } }));
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_MOVEMENT_REQUESTED", entityType: "AssetMovement", entityId: movement.id });
    return movement;
  }

  async updateMovementStatus(
    ctx: ServerAuthContext,
    movementId: string,
    input: { action: "APPROVE" | "REJECT" | "START" | "RECEIVE" | "CANCEL"; reason?: string; actualAt?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const movement = await tx.assetMovement.findFirst({
        where: { id: movementId, tenantId },
        include: { asset: true },
      });
      if (!movement) throw new NotFoundException({ code: "ASSET_MOVEMENT_NOT_FOUND", message: "Asset movement not found" });
      assertPropertyAccess(ctx, movement.asset.propertyId);

      let nextStatus: "APPROVED" | "REJECTED" | "IN_TRANSIT" | "RECEIVED" | "CANCELLED";
      if (input.action === "APPROVE") {
        if (movement.status !== "REQUESTED" && movement.status !== "PENDING_APPROVAL") {
          throw new BadRequestException({ code: "INVALID_MOVEMENT_TRANSITION", message: "Movement cannot be approved in its current status" });
        }
        nextStatus = "APPROVED";
      } else if (input.action === "REJECT") {
        if (movement.status === "RECEIVED" || movement.status === "CANCELLED" || movement.status === "REJECTED") {
          throw new BadRequestException({ code: "INVALID_MOVEMENT_TRANSITION", message: "Movement cannot be rejected in its current status" });
        }
        nextStatus = "REJECTED";
      } else if (input.action === "START") {
        if (movement.status !== "APPROVED") {
          throw new BadRequestException({ code: "INVALID_MOVEMENT_TRANSITION", message: "Movement must be approved before start" });
        }
        nextStatus = "IN_TRANSIT";
      } else if (input.action === "RECEIVE") {
        if (movement.status !== "IN_TRANSIT") {
          throw new BadRequestException({ code: "INVALID_MOVEMENT_TRANSITION", message: "Movement must be in transit before receipt" });
        }
        nextStatus = "RECEIVED";
      } else {
        if (movement.status === "RECEIVED" || movement.status === "REJECTED" || movement.status === "CANCELLED") {
          throw new BadRequestException({ code: "INVALID_MOVEMENT_TRANSITION", message: "Movement cannot be cancelled in its current status" });
        }
        nextStatus = "CANCELLED";
      }

      const actualAt = input.actualAt ? new Date(input.actualAt) : new Date();
      const movementUpdated = await tx.assetMovement.update({
        where: { id: movementId },
        data: {
          status: nextStatus,
          approvedById: input.action === "APPROVE" ? ctx.userId : movement.approvedById,
          receivedById: input.action === "RECEIVE" ? ctx.userId : movement.receivedById,
          actualAt,
          receivedAt: input.action === "RECEIVE" ? actualAt : movement.receivedAt,
          rejectionReason: input.action === "REJECT" ? input.reason ?? "Rejected" : movement.rejectionReason,
        },
      });

      if (input.action === "RECEIVE") {
        const destination = movement.toLocationJson as Record<string, unknown>;
        await tx.asset.update({
          where: { id: movement.assetId },
          data: {
            lifecycleStatus: "IN_SERVICE",
            locationLabel:
              typeof destination.locationLabel === "string"
                ? destination.locationLabel
                : movement.asset.locationLabel,
          },
        });
        await tx.assetLifecycleEvent.create({
          data: {
            tenantId,
            assetId: movement.assetId,
            fromStatus: movement.asset.lifecycleStatus,
            toStatus: "IN_SERVICE",
            actorId: ctx.userId,
            reason: "Asset movement received",
            reference: movementId,
          },
        });
      }
      if (input.action === "START") {
        await tx.asset.update({
          where: { id: movement.assetId },
          data: { lifecycleStatus: "TRANSFER_PENDING" },
        });
      }
      return movementUpdated;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ASSET_MOVEMENT_STATUS_CHANGED",
      entityType: "AssetMovement",
      entityId: movementId,
      metadata: { action: input.action, reason: input.reason ?? null },
    });
    return updated;
  }

  async createWarranty(ctx: ServerAuthContext, assetId: string, input: AssetWarrantyInput) {
    const tenantId = requireTenantId(ctx);
    await this.getScopedAsset(ctx, assetId);
    const warranty = await this.prisma.withTenant(tenantId, (tx) => tx.assetWarranty.create({ data: { tenantId, assetId, provider: input.provider ?? null, warrantyType: input.warrantyType ?? null, startAt: input.startAt ? new Date(input.startAt) : null, endAt: input.endAt ? new Date(input.endAt) : null, coverage: input.coverage ?? null, documentRef: input.documentRef ?? null, status: input.endAt && new Date(input.endAt) < new Date() ? "EXPIRED" : "ACTIVE", createdById: ctx.userId } }));
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_WARRANTY_CREATED", entityType: "AssetWarranty", entityId: warranty.id });
    return warranty;
  }

  async createWarrantyClaim(
    ctx: ServerAuthContext,
    assetId: string,
    input: { warrantyId?: string; claimRef?: string; issue: string; workOrderId?: string; evidenceKeys?: string[] }
  ) {
    const tenantId = requireTenantId(ctx);
    await this.getScopedAsset(ctx, assetId);
    const claim = await this.prisma.withTenant(tenantId, async (tx) => {
      if (input.warrantyId) {
        const warranty = await tx.assetWarranty.findFirst({
          where: { id: input.warrantyId, tenantId, assetId },
        });
        if (!warranty) throw new NotFoundException({ code: "WARRANTY_NOT_FOUND", message: "Warranty not found for this asset" });
      }
      return tx.assetWarrantyClaim.create({
        data: {
          tenantId,
          assetId,
          warrantyId: input.warrantyId ?? null,
          claimRef: input.claimRef ?? null,
          issue: input.issue,
          workOrderId: input.workOrderId ?? null,
          ...(input.evidenceKeys ? { evidenceKeys: input.evidenceKeys } : {}),
          status: "SUBMITTED",
        },
      });
    });
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_WARRANTY_CLAIM_SUBMITTED", entityType: "AssetWarrantyClaim", entityId: claim.id });
    return claim;
  }

  async createAmc(ctx: ServerAuthContext, input: AssetAmcInput) {
    const tenantId = requireTenantId(ctx);
    const amc = await this.prisma.withTenant(tenantId, async (tx) => {
      if (input.assetIds?.length) {
        const count = await tx.asset.count({ where: { tenantId, id: { in: input.assetIds }, ...propertyScopeWhere(ctx) } });
        if (count !== input.assetIds.length) throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "One or more assets are not accessible" });
      }
      return tx.assetAMC.create({ data: { tenantId, name: input.name, contractRef: input.contractRef ?? null, amcType: input.amcType ?? null, ...(input.assetIds ? { assetIds: input.assetIds } : {}), startAt: new Date(input.startAt), endAt: new Date(input.endAt), amountInr: input.amountInr ?? null, serviceFrequency: input.serviceFrequency ?? null, status: input.status ?? "ACTIVE", createdById: ctx.userId } });
    });
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_AMC_CREATED", entityType: "AssetAMC", entityId: amc.id });
    return amc;
  }

  async createAmcServiceVisit(
    ctx: ServerAuthContext,
    amcId: string,
    input: { assetId?: string; workOrderId?: string; scheduledAt?: string; notes?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const visit = await this.prisma.withTenant(tenantId, async (tx) => {
      const amc = await tx.assetAMC.findFirst({ where: { id: amcId, tenantId } });
      if (!amc) throw new NotFoundException({ code: "AMC_NOT_FOUND", message: "AMC not found" });
      if (input.assetId) {
        const asset = await tx.asset.findFirst({
          where: { id: input.assetId, tenantId, ...propertyScopeWhere(ctx) },
        });
        if (!asset) throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found" });
      }
      return tx.assetServiceVisit.create({
        data: {
          tenantId,
          amcId,
          assetId: input.assetId ?? null,
          workOrderId: input.workOrderId ?? null,
          scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
          status: "SCHEDULED",
          notes: input.notes ?? null,
          createdById: ctx.userId,
        },
      });
    });
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_AMC_VISIT_SCHEDULED", entityType: "AssetServiceVisit", entityId: visit.id });
    return visit;
  }

  async createCalibration(ctx: ServerAuthContext, assetId: string, input: CalibrationInput) {
    const tenantId = requireTenantId(ctx);
    await this.getScopedAsset(ctx, assetId);
    const calibration = await this.prisma.withTenant(tenantId, (tx) => tx.assetCalibration.create({ data: { tenantId, assetId, calibrationType: input.calibrationType ?? null, intervalDays: input.intervalDays ?? null, lastCalibratedAt: input.lastCalibratedAt ? new Date(input.lastCalibratedAt) : null, nextDueAt: input.nextDueAt ? new Date(input.nextDueAt) : null, provider: input.provider ?? null, status: input.status ?? "DUE" } }));
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_CALIBRATION_CREATED", entityType: "AssetCalibration", entityId: calibration.id });
    return calibration;
  }

  async recordCalibration(ctx: ServerAuthContext, assetId: string, calibrationId: string, input: CalibrationRecordInput) {
    const tenantId = requireTenantId(ctx);
    await this.getScopedAsset(ctx, assetId);
    const record = await this.prisma.withTenant(tenantId, async (tx) => {
      const calibration = await tx.assetCalibration.findFirst({ where: { id: calibrationId, tenantId, assetId } });
      if (!calibration) throw new NotFoundException({ code: "CALIBRATION_NOT_FOUND", message: "Calibration schedule not found" });
      const created = await tx.calibrationRecord.create({ data: { tenantId, assetId, calibrationId, performedAt: new Date(input.performedAt), provider: input.provider ?? null, result: input.result, certificateKey: input.certificateKey ?? null, measurement: input.measurement ?? null, tolerance: input.tolerance ?? null, nextDueAt: input.nextDueAt ? new Date(input.nextDueAt) : null, performedById: input.performedById ?? ctx.userId, notes: input.notes ?? null } });
      await tx.assetCalibration.update({ where: { id: calibrationId }, data: { lastCalibratedAt: new Date(input.performedAt), nextDueAt: input.nextDueAt ? new Date(input.nextDueAt) : calibration.nextDueAt, status: input.result === "PASSED" ? "PASSED" : input.result === "FAILED" ? "FAILED" : "NOT_REQUIRED" } });
      if (input.result === "FAILED") await tx.asset.update({ where: { id: assetId }, data: { lifecycleStatus: "UNDER_MAINTENANCE", operationalStatus: "OUT_OF_SERVICE" } });
      return created;
    });
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_CALIBRATION_RECORDED", entityType: "CalibrationRecord", entityId: record.id });
    return record;
  }

  async createAudit(ctx: ServerAuthContext, input: AssetAuditInput) {
    const tenantId = requireTenantId(ctx);
    if (input.propertyId) assertPropertyAccess(ctx, input.propertyId);
    const audit = await this.prisma.withTenant(tenantId, (tx) => tx.assetAudit.create({ data: { tenantId, auditNumber: `AUD-${crypto.randomBytes(5).toString("hex").toUpperCase()}`, name: input.name, propertyId: input.propertyId ?? null, departmentId: input.departmentId ?? null, scope: input.scope ?? null, method: input.method ?? null, ...(input.auditorIds ? { auditorIds: input.auditorIds } : {}), startsAt: input.startsAt ? new Date(input.startsAt) : null, endsAt: input.endsAt ? new Date(input.endsAt) : null, status: "DRAFT", createdById: ctx.userId } }));
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_AUDIT_CREATED", entityType: "AssetAudit", entityId: audit.id });
    return audit;
  }

  async recordAuditItem(
    ctx: ServerAuthContext,
    auditId: string,
    assetId: string,
    input: { result: string; findings?: string; evidenceKeys?: string[]; resolution?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const item = await this.prisma.withTenant(tenantId, async (tx) => {
      const audit = await tx.assetAudit.findFirst({ where: { id: auditId, tenantId } });
      if (!audit) throw new NotFoundException({ code: "ASSET_AUDIT_NOT_FOUND", message: "Asset audit not found" });
      const asset = await tx.asset.findFirst({
        where: { id: assetId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!asset) throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found" });
      return tx.assetAuditItem.upsert({
        where: { auditId_assetId: { auditId, assetId } },
        update: {
          result: input.result as never,
          findings: input.findings ?? null,
          ...(input.evidenceKeys ? { evidenceKeys: input.evidenceKeys } : {}),
          verifiedById: ctx.userId,
          verifiedAt: new Date(),
          resolution: input.resolution ?? null,
          resolvedAt: input.resolution ? new Date() : null,
        },
        create: {
          tenantId,
          auditId,
          assetId,
          result: input.result as never,
          findings: input.findings ?? null,
          ...(input.evidenceKeys ? { evidenceKeys: input.evidenceKeys } : {}),
          verifiedById: ctx.userId,
          verifiedAt: new Date(),
          resolution: input.resolution ?? null,
          resolvedAt: input.resolution ? new Date() : null,
        },
      });
    });
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_AUDIT_ITEM_RECORDED", entityType: "AssetAuditItem", entityId: item.id });
    return item;
  }

  async createDepreciationSchedule(
    ctx: ServerAuthContext,
    assetId: string,
    input: { method: "STRAIGHT_LINE" | "WRITTEN_DOWN_VALUE" | "UNITS_OF_PRODUCTION" | "OTHER"; capitalizedCostInr: number; residualValueInr: number; usefulLifeMonths: number; startAt: string; ratePercent?: number; policyVersion?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    await this.getScopedAsset(ctx, assetId);
    const schedule = await this.prisma.withTenant(tenantId, async (tx) => {
      const capitalized = input.capitalizedCostInr;
      const residual = input.residualValueInr;
      const depreciable = Math.max(0, capitalized - residual);
      const monthly =
        input.method === "STRAIGHT_LINE"
          ? depreciable / input.usefulLifeMonths
          : depreciable / input.usefulLifeMonths;
      let accumulated = 0;
      let bookValue = capitalized;

      const depreciation = await tx.assetDepreciation.create({
        data: {
          tenantId,
          assetId,
          method: input.method,
          capitalizedCostInr: capitalized,
          residualValueInr: residual,
          usefulLifeMonths: input.usefulLifeMonths,
          startAt: new Date(input.startAt),
          accumulatedInr: 0,
          bookValueInr: capitalized,
          ratePercent: input.ratePercent ?? null,
          policyVersion: input.policyVersion ?? null,
          createdById: ctx.userId,
        },
      });

      for (let index = 0; index < input.usefulLifeMonths; index += 1) {
        const opening = bookValue;
        const remainingLife = input.usefulLifeMonths - index;
        const depreciationInr =
          input.method === "WRITTEN_DOWN_VALUE" && input.ratePercent
            ? opening * (input.ratePercent / 100)
            : monthly;
        const capped = Math.max(0, opening - residual) < depreciationInr
          ? Math.max(0, opening - residual)
          : depreciationInr;
        const closing = Math.max(residual, opening - capped);
        accumulated = Math.min(capitalized - residual, accumulated + capped);
        const periodDate = new Date(input.startAt);
        periodDate.setUTCMonth(periodDate.getUTCMonth() + index);
        const period = `${periodDate.getUTCFullYear()}-${String(periodDate.getUTCMonth() + 1).padStart(2, "0")}`;
        await tx.assetDepreciationEntry.create({
          data: {
            tenantId,
            depreciationId: depreciation.id,
            assetId,
            period,
            openingInr: Number(opening.toFixed(2)),
            depreciationInr: Number(capped.toFixed(2)),
            accumulatedInr: Number(accumulated.toFixed(2)),
            closingInr: Number(closing.toFixed(2)),
            method: input.method,
            calculationNote: remainingLife > 0 ? "Calculated schedule entry" : null,
            createdById: ctx.userId,
          },
        });
        bookValue = closing;
      }

      return tx.assetDepreciation.findUnique({
        where: { id: depreciation.id },
        include: { entries: { orderBy: { period: "asc" } } },
      });
    });
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_DEPRECIATION_SCHEDULE_CREATED", entityType: "AssetDepreciation", entityId: schedule?.id });
    return schedule;
  }

  async requestDisposal(ctx: ServerAuthContext, assetId: string, input: AssetDisposalInput) {
    const tenantId = requireTenantId(ctx);
    const asset = await this.getScopedAsset(ctx, assetId);
    const disposal = await this.prisma.withTenant(tenantId, (tx) => tx.assetDisposal.create({ data: { tenantId, assetId, reason: input.reason, method: input.method ?? null, status: "PENDING_APPROVAL", conditionAtRequest: asset.condition, recommendation: input.recommendation ?? null, bookValueInr: null, estimatedValueInr: input.estimatedValueInr ?? null, requestedById: ctx.userId } }));
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_DISPOSAL_REQUESTED", entityType: "AssetDisposal", entityId: disposal.id });
    return disposal;
  }

  async updateDisposalStatus(
    ctx: ServerAuthContext,
    disposalId: string,
    input: { action: "APPROVE" | "REJECT" | "START" | "CONFIRM" | "CANCEL"; reason?: string; actualValueInr?: number; financeRef?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const disposal = await tx.assetDisposal.findFirst({
        where: { id: disposalId, tenantId },
        include: { asset: true },
      });
      if (!disposal) throw new NotFoundException({ code: "ASSET_DISPOSAL_NOT_FOUND", message: "Asset disposal not found" });
      assertPropertyAccess(ctx, disposal.asset.propertyId);

      let nextStatus: "APPROVED" | "REJECTED" | "IN_PROGRESS" | "DISPOSED" | "CANCELLED";
      if (input.action === "APPROVE") {
        if (disposal.status !== "PENDING_APPROVAL") throw new BadRequestException({ code: "INVALID_DISPOSAL_TRANSITION", message: "Disposal cannot be approved in its current status" });
        nextStatus = "APPROVED";
      } else if (input.action === "REJECT") {
        if (disposal.status !== "PENDING_APPROVAL") throw new BadRequestException({ code: "INVALID_DISPOSAL_TRANSITION", message: "Disposal cannot be rejected in its current status" });
        nextStatus = "REJECTED";
      } else if (input.action === "START") {
        if (disposal.status !== "APPROVED") throw new BadRequestException({ code: "INVALID_DISPOSAL_TRANSITION", message: "Disposal must be approved before start" });
        nextStatus = "IN_PROGRESS";
      } else if (input.action === "CONFIRM") {
        if (disposal.status !== "IN_PROGRESS" && disposal.status !== "APPROVED") throw new BadRequestException({ code: "INVALID_DISPOSAL_TRANSITION", message: "Disposal must be in progress before confirmation" });
        nextStatus = "DISPOSED";
      } else {
        if (disposal.status === "DISPOSED" || disposal.status === "CANCELLED" || disposal.status === "REJECTED") {
          throw new BadRequestException({ code: "INVALID_DISPOSAL_TRANSITION", message: "Disposal cannot be cancelled in its current status" });
        }
        nextStatus = "CANCELLED";
      }

      const now = new Date();
      const disposalUpdated = await tx.assetDisposal.update({
        where: { id: disposalId },
        data: {
          status: nextStatus,
          approvedById: input.action === "APPROVE" ? ctx.userId : disposal.approvedById,
          approvedAt: input.action === "APPROVE" ? now : disposal.approvedAt,
          disposedAt: input.action === "CONFIRM" ? now : disposal.disposedAt,
          actualValueInr: input.actualValueInr ?? disposal.actualValueInr,
          financeRef: input.financeRef ?? disposal.financeRef,
          recommendation: input.reason ?? disposal.recommendation,
        },
      });

      if (input.action === "CONFIRM") {
        await tx.asset.update({
          where: { id: disposal.assetId },
          data: { lifecycleStatus: "DISPOSED", condition: "RETIRED", isActive: false, conditionUpdatedAt: now },
        });
        await tx.assetLifecycleEvent.create({
          data: {
            tenantId,
            assetId: disposal.assetId,
            fromStatus: disposal.asset.lifecycleStatus,
            toStatus: "DISPOSED",
            actorId: ctx.userId,
            reason: input.reason ?? "Asset disposal confirmed",
            reference: disposalId,
          },
        });
      }
      return disposalUpdated;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "ASSET_DISPOSAL_STATUS_CHANGED",
      entityType: "AssetDisposal",
      entityId: disposalId,
      metadata: { action: input.action, actualValueInr: input.actualValueInr ?? null, financeRef: input.financeRef ?? null },
    });
    return updated;
  }

  async dashboard(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const base = { tenantId, isActive: true, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) };
      const [total, critical, inService, movements, warranties, amcs, calibrations, audits, disposals] = await Promise.all([
        tx.asset.count({ where: base }),
        tx.asset.count({ where: { ...base, criticality: "CRITICAL" } }),
        tx.asset.count({ where: { ...base, lifecycleStatus: "IN_SERVICE" } }),
        tx.assetMovement.count({ where: { tenantId, status: { in: ["REQUESTED", "PENDING_APPROVAL"] } } }),
        tx.assetWarranty.count({ where: { tenantId, status: { in: ["ACTIVE", "EXPIRING_SOON"] } } }),
        tx.assetAMC.count({ where: { tenantId, status: { in: ["ACTIVE", "EXPIRING_SOON"] } } }),
        tx.assetCalibration.count({ where: { tenantId, status: { in: ["DUE", "OVERDUE", "IN_PROGRESS"] } } }),
        tx.assetAudit.count({ where: { tenantId, status: { in: ["DRAFT", "ACTIVE"] } } }),
        tx.assetDisposal.count({ where: { tenantId, status: { in: ["DRAFT", "PENDING_APPROVAL"] } } }),
      ]);
      return { totalAssets: total, criticalAssets: critical, inServiceAssets: inService, pendingMovements: movements, activeWarranties: warranties, activeAmcs: amcs, calibrationAlerts: calibrations, activeAudits: audits, pendingDisposals: disposals };
    });
  }

  async lookupByQr(ctx: ServerAuthContext, qrToken: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const asset = await tx.asset.findFirst({
        where: { tenantId, qrToken, ...propertyScopeWhere(ctx) },
        include: {
          property: { select: { id: true, name: true } },
          pmSchedules: { where: { isActive: true } },
          workOrders: { take: 10, orderBy: { createdAt: "desc" } },
        },
      });
      if (!asset) {
        throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset QR not found" });
      }
      return asset;
    });
  }
}
