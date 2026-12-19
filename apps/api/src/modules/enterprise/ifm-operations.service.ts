import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertScopedPropertyAccess, propertyScopeWhere, requireTenantId } from "../../common/scope.helper";

const DEFAULT_TEMPLATES = [
  {
    code: "TPL-OFFICE",
    name: "Corporate Office & Business Park",
    industryType: "CORPORATE_OFFICE",
    enabledModulesJson: ["workplace", "desks", "meeting_rooms", "parking", "housekeeping", "maintenance", "visitors"],
    slaDefaultsJson: { criticalMins: 120, highMins: 240, standardMins: 480 },
  },
  {
    code: "TPL-HOTEL",
    name: "Hotel & Hospitality Facility",
    industryType: "HOTEL",
    enabledModulesJson: ["hospitality_rooms", "housekeeping", "maintenance", "assets", "vendors"],
    slaDefaultsJson: { criticalMins: 30, highMins: 60, standardMins: 180 },
  },
  {
    code: "TPL-HOSPITAL",
    name: "Healthcare Non-Clinical Facility",
    industryType: "HOSPITAL",
    enabledModulesJson: ["environmental_monitoring", "critical_assets", "housekeeping", "maintenance", "permits"],
    slaDefaultsJson: { criticalMins: 15, highMins: 45, standardMins: 120 },
  },
  {
    code: "TPL-EDU",
    name: "School & University Campus",
    industryType: "UNIVERSITY",
    enabledModulesJson: ["campus_spaces", "housekeeping", "maintenance", "security", "events"],
    slaDefaultsJson: { criticalMins: 60, highMins: 180, standardMins: 360 },
  },
  {
    code: "TPL-FACTORY",
    name: "Industrial & Manufacturing Plant",
    industryType: "FACTORY",
    enabledModulesJson: ["permits", "shutdowns", "critical_assets", "maintenance", "utilities", "warehouses"],
    slaDefaultsJson: { criticalMins: 30, highMins: 90, standardMins: 240 },
  },
  {
    code: "TPL-WAREHOUSE",
    name: "Warehouse & Logistics Hub",
    industryType: "WAREHOUSE",
    enabledModulesJson: ["docks", "environmental_monitoring", "inventory", "maintenance", "security"],
    slaDefaultsJson: { criticalMins: 60, highMins: 180, standardMins: 480 },
  },
];

@Injectable()
export class IfmOperationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listTemplates(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.industryTemplate.findMany({ where: { tenantId }, orderBy: { name: "asc" } })
    );
  }

  async seedDefaultTemplates(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      let seeded = 0;
      for (const tpl of DEFAULT_TEMPLATES) {
        const exists = await tx.industryTemplate.findFirst({ where: { tenantId, code: tpl.code } });
        if (!exists) {
          await tx.industryTemplate.create({ data: { tenantId, ...tpl } });
          seeded++;
        }
      }
      return { seededCount: seeded, totalDefaults: DEFAULT_TEMPLATES.length };
    });
  }

  async listContractScopes(ctx: ServerAuthContext, contractId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.contractServiceScope.findMany({
        where: { tenantId, contractId },
        orderBy: { serviceCategory: "asc" },
      })
    );
  }

  async addContractScope(
    ctx: ServerAuthContext,
    contractId: string,
    body: {
      propertyId?: string;
      serviceCategory: string;
      slaTargetMins?: number;
      responsibleTeam: string;
      chargeTreatment?: string;
      rateInr?: number;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const contract = await tx.serviceContract.findFirst({ where: { id: contractId, tenantId } });
      if (!contract) throw new NotFoundException("Service contract not found in tenant.");
      return tx.contractServiceScope.create({
        data: {
          tenantId,
          contractId,
          propertyId: body.propertyId ?? contract.propertyId,
          serviceCategory: body.serviceCategory,
          slaTargetMins: body.slaTargetMins ?? 240,
          responsibleTeam: body.responsibleTeam,
          chargeTreatment: body.chargeTreatment ?? "CONTRACTED",
          rateInr: body.rateInr,
        },
      });
    });
  }

  async listSites(ctx: ServerAuthContext, filters?: { region?: string; industryType?: string }) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.enterpriseSiteProfile.findMany({
        where: {
          tenantId,
          ...propertyScopeWhere(ctx),
          ...(filters?.region ? { region: filters.region } : {}),
          ...(filters?.industryType ? { industryType: filters.industryType } : {}),
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async createSite(
    ctx: ServerAuthContext,
    body: {
      siteCode: string;
      name: string;
      region: string;
      cluster?: string;
      customerId?: string;
      contractId?: string;
      propertyId: string;
      industryType?: string;
      criticality?: string;
      operatingHours?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dup = await tx.enterpriseSiteProfile.findFirst({ where: { tenantId, siteCode: body.siteCode } });
      if (dup) throw new ConflictException(`Site code ${body.siteCode} already exists.`);
      return tx.enterpriseSiteProfile.create({
        data: {
          tenantId,
          siteCode: body.siteCode,
          name: body.name,
          region: body.region,
          cluster: body.cluster,
          customerId: body.customerId,
          contractId: body.contractId,
          propertyId: body.propertyId,
          industryType: body.industryType ?? "CORPORATE_OFFICE",
          criticality: body.criticality ?? "STANDARD",
          siteManagerId: ctx.userId,
          operatingHours: body.operatingHours,
        },
      });
    });
  }

  async listServiceRequests(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.facilityServiceRequest.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createServiceRequest(
    ctx: ServerAuthContext,
    body: {
      customerId?: string;
      contractId?: string;
      propertyId: string;
      serviceCategory: string;
      priority?: string;
      description: string;
      estimatedCostInr?: number;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, async (tx) => {
      let chargeTreatment = "CONTRACTED";
      let customerApprovalStatus = "NOT_REQUIRED";

      if (body.contractId) {
        const scope = await tx.contractServiceScope.findFirst({
          where: { tenantId, contractId: body.contractId, serviceCategory: body.serviceCategory, isActive: true },
        });
        if (scope) {
          chargeTreatment = scope.chargeTreatment;
        } else {
          chargeTreatment = "ADDITIONAL_CHARGEABLE";
        }
      }
      if (chargeTreatment === "ADDITIONAL_CHARGEABLE") {
        customerApprovalStatus = "PENDING_CUSTOMER";
      }

      const routedModule =
        body.serviceCategory === "HOUSEKEEPING"
          ? "HOUSEKEEPING"
          : body.serviceCategory === "SECURITY"
          ? "SECURITY"
          : "MAINTENANCE";

      const requestNumber = await nextDocumentNumber(tx, tenantId, "FSR");
      return tx.facilityServiceRequest.create({
        data: {
          tenantId,
          requestNumber,
          customerId: body.customerId,
          contractId: body.contractId,
          propertyId: body.propertyId,
          serviceCategory: body.serviceCategory,
          priority: body.priority ?? "MEDIUM",
          description: body.description,
          chargeTreatment,
          estimatedCostInr: body.estimatedCostInr,
          customerApprovalStatus,
          routedModule,
          status: customerApprovalStatus === "PENDING_CUSTOMER" ? "PENDING_APPROVAL" : "ACCEPTED",
          requestedById: ctx.userId,
        },
      });
    });
  }

  async approveAdditionalWork(ctx: ServerAuthContext, requestId: string, approved: boolean) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const req = await tx.facilityServiceRequest.findFirst({ where: { id: requestId, tenantId } });
      if (!req) throw new NotFoundException("Facility service request not found.");
      assertScopedPropertyAccess(ctx, req.propertyId);
      return tx.facilityServiceRequest.update({
        where: { id: req.id },
        data: {
          customerApprovalStatus: approved ? "APPROVED" : "REJECTED",
          status: approved ? "ACCEPTED" : "REJECTED",
        },
      });
    });
  }

  async getControlRoomDashboard(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const scope = propertyScopeWhere(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        activeSites,
        activeContracts,
        openWorkOrders,
        activePermits,
        envAlerts,
        roomsOnHold,
        openServiceRequests,
      ] = await Promise.all([
        tx.enterpriseSiteProfile.count({ where: { tenantId, ...scope, status: "ACTIVE" } }),
        tx.serviceContract.count({ where: { tenantId, ...scope, status: "ACTIVE" } }),
        tx.workOrder.count({ where: { tenantId, ...scope, status: { notIn: ["COMPLETED", "CANCELLED"] } } }),
        tx.workPermit.count({ where: { tenantId, ...scope, status: { in: ["APPROVED", "ACTIVE"] } } }),
        tx.environmentalReading.count({ where: { tenantId, ...scope, isAlert: true } }),
        tx.hospitalityRoomStatus.count({ where: { tenantId, ...scope, maintenanceHold: true } }),
        tx.facilityServiceRequest.count({ where: { tenantId, ...scope, status: { notIn: ["CLOSED", "REJECTED", "CANCELLED"] } } }),
      ]);

      return {
        activeSites,
        activeContracts,
        openWorkOrders,
        activePermits,
        envAlerts,
        roomsOnHold,
        openServiceRequests,
        lastUpdatedAt: new Date().toISOString(),
      };
    });
  }
}
