import crypto from "crypto";
import { Injectable, NotFoundException } from "@nestjs/common";
import { CreateAssetInput } from "@facility360/validation";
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

  async listAssets(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.asset.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          property: { select: { id: true, name: true, code: true } },
          _count: { select: { workOrders: true, pmSchedules: true } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createAsset(ctx: ServerAuthContext, input: CreateAssetInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const qrToken = `F360-AST-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

    const asset = await this.prisma.withTenant(tenantId, async (tx) => {
      const prop = await tx.property.findFirst({
        where: { id: input.propertyId, tenantId, deletedAt: null },
      });
      if (!prop) {
        throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Property not found" });
      }
      return tx.asset.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          name: input.name,
          category: input.category,
          serialNumber: input.serialNumber ?? null,
          qrToken,
          locationLabel: input.locationLabel,
          amcVendorName: input.amcVendorName ?? null,
          warrantyEnd: input.warrantyEnd ? new Date(input.warrantyEnd) : null,
          purchaseCostInr: input.purchaseCostInr ?? null,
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
