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

  async createWarranty(ctx: ServerAuthContext, assetId: string, input: AssetWarrantyInput) {
    const tenantId = requireTenantId(ctx);
    await this.getScopedAsset(ctx, assetId);
    const warranty = await this.prisma.withTenant(tenantId, (tx) => tx.assetWarranty.create({ data: { tenantId, assetId, provider: input.provider ?? null, warrantyType: input.warrantyType ?? null, startAt: input.startAt ? new Date(input.startAt) : null, endAt: input.endAt ? new Date(input.endAt) : null, coverage: input.coverage ?? null, documentRef: input.documentRef ?? null, status: input.endAt && new Date(input.endAt) < new Date() ? "EXPIRED" : "ACTIVE", createdById: ctx.userId } }));
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_WARRANTY_CREATED", entityType: "AssetWarranty", entityId: warranty.id });
    return warranty;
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

  async requestDisposal(ctx: ServerAuthContext, assetId: string, input: AssetDisposalInput) {
    const tenantId = requireTenantId(ctx);
    const asset = await this.getScopedAsset(ctx, assetId);
    const disposal = await this.prisma.withTenant(tenantId, (tx) => tx.assetDisposal.create({ data: { tenantId, assetId, reason: input.reason, method: input.method ?? null, status: "PENDING_APPROVAL", conditionAtRequest: asset.condition, recommendation: input.recommendation ?? null, bookValueInr: null, estimatedValueInr: input.estimatedValueInr ?? null, requestedById: ctx.userId } }));
    await this.auditService.record({ tenantId, actorId: ctx.userId, action: "ASSET_DISPOSAL_REQUESTED", entityType: "AssetDisposal", entityId: disposal.id });
    return disposal;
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
