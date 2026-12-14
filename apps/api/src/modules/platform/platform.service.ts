import { Injectable, NotFoundException } from "@nestjs/common";
import { OrgStatus } from "@facility360/database";
import { PrismaService } from "../../common/prisma.service";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class PlatformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async getDashboard() {
    return this.prisma.withPlatform(async (tx) => {
      const [
        totalOrganisations,
        activeOrganisations,
        trialOrganisations,
        pendingOrganisations,
        suspendedOrganisations,
        totalProperties,
        totalUsers,
        activeSubscriptions,
        plans,
      ] = await Promise.all([
        tx.organisation.count({ where: { deletedAt: null } }),
        tx.organisation.count({ where: { status: OrgStatus.ACTIVE, deletedAt: null } }),
        tx.organisation.count({ where: { status: OrgStatus.TRIAL, deletedAt: null } }),
        tx.organisation.count({
          where: { status: OrgStatus.PENDING_APPROVAL, deletedAt: null },
        }),
        tx.organisation.count({ where: { status: OrgStatus.SUSPENDED, deletedAt: null } }),
        tx.property.count({ where: { deletedAt: null } }),
        tx.user.count({ where: { deletedAt: null } }),
        tx.organisationSubscription.findMany({
          where: { status: "ACTIVE" },
          include: { plan: true },
        }),
        tx.subscriptionPlan.count({ where: { isActive: true } }),
      ]);

      const mrrInr = activeSubscriptions.reduce(
        (sum, sub) => sum + Number(sub.plan.basePriceInr),
        0
      );

      return {
        kpis: {
          totalOrganisations,
          activeOrganisations,
          trialOrganisations,
          pendingOrganisations,
          suspendedOrganisations,
          totalProperties,
          totalUsers,
          activePlans: plans,
          mrrInr,
          arrInr: mrrInr * 12,
        },
      };
    });
  }

  async listOrganisations() {
    return this.prisma.withPlatform(async (tx) =>
      tx.organisation.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        include: {
          _count: {
            select: { properties: true, members: true },
          },
          subscriptions: {
            take: 1,
            orderBy: { createdAt: "desc" },
            include: { plan: true },
          },
        },
      })
    );
  }

  async updateOrganisationStatus(
    organisationId: string,
    status: OrgStatus,
    actorId: string
  ) {
    const updated = await this.prisma.withPlatform(async (tx) => {
      const org = await tx.organisation.findUnique({
        where: { id: organisationId },
      });
      if (!org) {
        throw new NotFoundException({
          code: "ORGANISATION_NOT_FOUND",
          message: "Organisation not found",
        });
      }
      return tx.organisation.update({
        where: { id: organisationId },
        data: { status, updatedBy: actorId },
      });
    });

    await this.auditService.record({
      tenantId: updated.id,
      actorId,
      action: `ORGANISATION_STATUS_${status}`,
      entityType: "Organisation",
      entityId: updated.id,
      metadata: { status },
    });

    return updated;
  }

  async listPlans() {
    return this.prisma.client.subscriptionPlan.findMany({
      include: { features: true },
      orderBy: { basePriceInr: "asc" },
    });
  }

  async listRecentAuditLogs(limit = 50) {
    return this.prisma.client.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: Math.min(limit, 200),
    });
  }
}
