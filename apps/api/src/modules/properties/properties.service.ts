import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  OccupancyStatus,
  Prisma,
  PropertyCategory,
  UnitType,
} from "@facility360/database";
import { resolveHierarchyConfig } from "@facility360/tenancy";
import {
  CreateBuildingInput,
  CreateClientInput,
  CreateFloorInput,
  CreatePropertyInput,
  CreateUnitInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { assertPropertyAccess } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { EntitlementService } from "../saas/entitlement.service";

@Injectable()
export class PropertiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly entitlementService: EntitlementService
  ) {}

  private requireTenantId(ctx: ServerAuthContext): string {
    if (!ctx.activeTenantId) {
      throw new ForbiddenException({
        code: "TENANT_CONTEXT_REQUIRED",
        message: "Active organisation context is required",
      });
    }
    return ctx.activeTenantId;
  }

  private propertyScopeFilter(ctx: ServerAuthContext) {
    if (ctx.allowedPropertyIds === null) return {};
    return { id: { in: ctx.allowedPropertyIds } };
  }

  async getDashboard(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    const propFilter = this.propertyScopeFilter(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const properties = await tx.property.findMany({
        where: { tenantId, deletedAt: null, ...propFilter },
        select: { id: true, category: true },
      });
      const propertyIds = properties.map((p) => p.id);

      const [clientsCount, buildingsCount, totalUnits, occupiedUnits] =
        await Promise.all([
          tx.client.count({ where: { tenantId, deletedAt: null } }),
          tx.building.count({
            where: { tenantId, propertyId: { in: propertyIds }, deletedAt: null },
          }),
          tx.unit.count({
            where: {
              tenantId,
              deletedAt: null,
              floor: { building: { propertyId: { in: propertyIds } } },
            },
          }),
          tx.unit.count({
            where: {
              tenantId,
              deletedAt: null,
              occupancyStatus: {
                in: [
                  OccupancyStatus.OWNER_OCCUPIED,
                  OccupancyStatus.TENANT_OCCUPIED,
                  OccupancyStatus.LEASED_OFFICE,
                ],
              },
              floor: { building: { propertyId: { in: propertyIds } } },
            },
          }),
        ]);

      return {
        kpis: {
          totalProperties: properties.length,
          totalClients: clientsCount,
          totalBuildings: buildingsCount,
          totalUnits,
          occupiedUnits,
          vacantUnits: Math.max(0, totalUnits - occupiedUnits),
        },
      };
    });
  }

  async listClients(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.client.findMany({
        where: { tenantId, deletedAt: null },
        include: { _count: { select: { properties: true } } },
        orderBy: { name: "asc" },
      })
    );
  }

  async createClient(ctx: ServerAuthContext, input: CreateClientInput) {
    const tenantId = this.requireTenantId(ctx);
    const client = await this.prisma.withTenant(tenantId, async (tx) =>
      tx.client.create({
        data: {
          tenantId,
          name: input.name,
          gstin: input.gstin || null,
          contactName: input.contactName,
          contactEmail: input.contactEmail.toLowerCase(),
          contactPhone: input.contactPhone,
          createdBy: ctx.userId,
        },
      })
    );

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CLIENT_CREATED",
      entityType: "Client",
      entityId: client.id,
      metadata: { name: client.name },
    });

    return client;
  }

  async listProperties(ctx: ServerAuthContext) {
    const tenantId = this.requireTenantId(ctx);
    const propFilter = this.propertyScopeFilter(ctx);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.property.findMany({
        where: { tenantId, deletedAt: null, ...propFilter },
        include: {
          client: { select: { id: true, name: true } },
          businessUnit: { select: { id: true, name: true, code: true } },
          branch: { select: { id: true, name: true, code: true } },
          _count: { select: { buildings: true, parking: true } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async getPropertyTree(ctx: ServerAuthContext, propertyId: string) {
    const tenantId = this.requireTenantId(ctx);
    if (
      ctx.allowedPropertyIds !== null &&
      !ctx.allowedPropertyIds.includes(propertyId)
    ) {
      throw new ForbiddenException({
        code: "PROPERTY_ACCESS_DENIED",
        message: "You are not authorised to view this property",
      });
    }

    const property = await this.prisma.withTenant(tenantId, async (tx) =>
      tx.property.findFirst({
        where: { id: propertyId, tenantId, deletedAt: null },
        include: {
          client: true,
          sites: true,
          towers: true,
          buildings: {
            where: { deletedAt: null },
            include: {
              floors: {
                where: { deletedAt: null },
                orderBy: { floorNumber: "asc" },
                include: {
                  units: {
                    where: { deletedAt: null },
                    orderBy: { unitNumber: "asc" },
                  },
                },
              },
            },
          },
          parking: true,
        },
      })
    );

    if (!property) {
      throw new NotFoundException({
        code: "PROPERTY_NOT_FOUND",
        message: "Property not found",
      });
    }
    return property;
  }

  async createProperty(ctx: ServerAuthContext, input: CreatePropertyInput) {
    const tenantId = this.requireTenantId(ctx);
    const currentPropertyCount = await this.prisma.withTenant(tenantId, (tx) =>
      tx.property.count({ where: { tenantId, deletedAt: null } })
    );
    await this.entitlementService.assertEntitlement(tenantId, "mod_properties", currentPropertyCount);

    const hierarchyConfig = resolveHierarchyConfig(
      input.categoryCode,
      input.hierarchyConfig
    );

    const property = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.property.findUnique({
        where: { tenantId_code: { tenantId, code: input.code } },
      });
      if (existing) {
        throw new ConflictException({
          code: "PROPERTY_CODE_EXISTS",
          message: "A property with this code already exists in your organisation",
        });
      }

      if (input.clientId) {
        const client = await tx.client.findFirst({
          where: { id: input.clientId, tenantId },
        });
        if (!client) {
          throw new NotFoundException({
            code: "CLIENT_NOT_FOUND",
            message: "Client not found in this organisation",
          });
        }
      }

      if (input.portfolioId) {
        const pf = await tx.propertyPortfolio.findFirst({
          where: { id: input.portfolioId, tenantId, deletedAt: null },
        });
        if (!pf) {
          throw new NotFoundException({
            code: "PORTFOLIO_NOT_FOUND",
            message: "Portfolio not found in this organisation",
          });
        }
      }

      if (input.businessUnitId) {
        const bu = await tx.businessUnit.findFirst({
          where: { id: input.businessUnitId, tenantId, deletedAt: null },
        });
        if (!bu) {
          throw new NotFoundException({
            code: "BUSINESS_UNIT_NOT_FOUND",
            message: "Business unit not found in this organisation",
          });
        }
      }

      if (input.branchId) {
        const br = await tx.organisationBranch.findFirst({
          where: { id: input.branchId, tenantId, deletedAt: null },
        });
        if (!br) {
          throw new NotFoundException({
            code: "BRANCH_NOT_FOUND",
            message: "Branch not found in this organisation",
          });
        }
      }

      return tx.property.create({
        data: {
          tenantId,
          clientId: input.clientId ?? null,
          portfolioId: input.portfolioId ?? null,
          businessUnitId: input.businessUnitId ?? null,
          branchId: input.branchId ?? null,
          name: input.name,
          code: input.code,
          category: input.categoryCode as PropertyCategory,
          addressLine1: input.addressLine1,
          city: input.city,
          state: input.state,
          country: input.country,
          postalCode: input.postalCode,
          timezone: input.timezone,
          hierarchyConfig: hierarchyConfig as unknown as Prisma.InputJsonValue,
          createdBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "PROPERTY_CREATED",
      entityType: "Property",
      entityId: property.id,
      metadata: { code: property.code, category: property.category },
    });

    return property;
  }

  async createBuilding(ctx: ServerAuthContext, input: CreateBuildingInput) {
    const tenantId = this.requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const prop = await tx.property.findFirst({
        where: { id: input.propertyId, tenantId, deletedAt: null },
      });
      if (!prop) {
        throw new NotFoundException({
          code: "PROPERTY_NOT_FOUND",
          message: "Property not found",
        });
      }
      return tx.building.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          siteId: input.siteId ?? null,
          name: input.name,
          code: input.code,
          totalFloors: input.totalFloors,
          createdBy: ctx.userId,
        },
      });
    });
  }

  async createFloor(ctx: ServerAuthContext, input: CreateFloorInput) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const building = await tx.building.findFirst({
        where: { id: input.buildingId, tenantId, deletedAt: null },
        select: { id: true, propertyId: true },
      });
      if (!building) {
        throw new NotFoundException({
          code: "BUILDING_NOT_FOUND",
          message: "Building not found",
        });
      }
      assertPropertyAccess(ctx, building.propertyId);
      return tx.floor.create({
        data: {
          tenantId,
          buildingId: input.buildingId,
          floorNumber: input.floorNumber,
          label: input.label,
        },
      });
    });
  }

  async createUnit(ctx: ServerAuthContext, input: CreateUnitInput) {
    const tenantId = this.requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const floor = await tx.floor.findFirst({
        where: { id: input.floorId, tenantId, deletedAt: null },
        include: { building: { select: { propertyId: true } } },
      });
      if (!floor) {
        throw new NotFoundException({
          code: "FLOOR_NOT_FOUND",
          message: "Floor not found",
        });
      }
      assertPropertyAccess(ctx, floor.building.propertyId);
      return tx.unit.create({
        data: {
          tenantId,
          floorId: input.floorId,
          unitNumber: input.unitNumber,
          unitType: input.unitType as UnitType,
          occupancyStatus: input.occupancyStatus as OccupancyStatus,
          areaSqft: input.areaSqft ?? null,
          createdBy: ctx.userId,
        },
      });
    });
  }
}
