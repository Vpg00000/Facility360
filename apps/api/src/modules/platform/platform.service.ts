import { Injectable, NotFoundException } from "@nestjs/common";
import { OrgStatus, SubscriptionStatus, SupportTicketStatus } from "@facility360/database";
import {
  UpdateSupportTicketInput,
  UpdateTenantSubscriptionInput,
  UpsertEntitlementOverrideInput,
  UpsertPlanInput,
} from "@facility360/validation";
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
        openSupportTickets,
        capturedPaymentsAgg,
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
        tx.supportTicket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] } } }),
        tx.subscriptionPaymentTransaction.aggregate({
          where: { status: "CAPTURED" },
          _sum: { amountInr: true },
        }),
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
          openSupportTickets,
          collectedSaaSRevenueInr: Number(capturedPaymentsAgg._sum.amountInr ?? 0),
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
          entitlements: true,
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

  async listAddons() {
    return this.prisma.client.subscriptionAddon.findMany({
      orderBy: { monthlyPriceInr: "asc" },
    });
  }

  async upsertPlan(input: UpsertPlanInput, actorId: string) {
    const plan = await this.prisma.withPlatform(async (tx) => {
      const upserted = await tx.subscriptionPlan.upsert({
        where: { code: input.code.toUpperCase() },
        update: {
          name: input.name,
          description: input.description,
          billingCycle: input.billingCycle,
          basePriceInr: input.basePriceInr,
          isPublic: input.isPublic,
        },
        create: {
          code: input.code.toUpperCase(),
          name: input.name,
          description: input.description,
          billingCycle: input.billingCycle,
          basePriceInr: input.basePriceInr,
          isPublic: input.isPublic,
          isActive: true,
        },
      });

      for (const feat of input.features) {
        await tx.planFeature.upsert({
          where: { planId_featureKey: { planId: upserted.id, featureKey: feat.featureKey } },
          update: { isEnabled: feat.isEnabled, limitValue: feat.limitValue },
          create: {
            planId: upserted.id,
            featureKey: feat.featureKey,
            isEnabled: feat.isEnabled,
            limitValue: feat.limitValue,
          },
        });
      }

      return tx.subscriptionPlan.findUnique({
        where: { id: upserted.id },
        include: { features: true },
      });
    });

    await this.auditService.record({
      actorId,
      action: "PLATFORM_PLAN_UPSERTED",
      entityType: "SubscriptionPlan",
      entityId: plan?.id,
      metadata: { code: input.code, basePriceInr: input.basePriceInr },
    });

    return plan;
  }

  async updateTenantSubscription(
    organisationId: string,
    input: UpdateTenantSubscriptionInput,
    actorId: string
  ) {
    const sub = await this.prisma.withPlatform(async (tx) => {
      const org = await tx.organisation.findUnique({ where: { id: organisationId } });
      if (!org) {
        throw new NotFoundException("Organisation not found");
      }

      const now = new Date();
      const periodEnd = new Date(now.getTime() + input.periodDays * 24 * 60 * 60 * 1000);
      const existing = await tx.organisationSubscription.findFirst({
        where: { tenantId: organisationId },
        orderBy: { createdAt: "desc" },
      });

      const targetPlanId = input.planId ?? existing?.planId;
      if (!targetPlanId) {
        throw new NotFoundException("Target subscription plan not found");
      }

      const updatedSub = existing
        ? await tx.organisationSubscription.update({
            where: { id: existing.id },
            data: {
              planId: targetPlanId,
              status: input.status as SubscriptionStatus,
              currentPeriodStart: now,
              currentPeriodEnd:
                input.status === "SUSPENDED_READONLY" ? new Date(now.getTime() - 1000) : periodEnd,
            },
            include: { plan: true },
          })
        : await tx.organisationSubscription.create({
            data: {
              tenantId: organisationId,
              planId: targetPlanId,
              status: input.status as SubscriptionStatus,
              currentPeriodStart: now,
              currentPeriodEnd:
                input.status === "SUSPENDED_READONLY" ? new Date(now.getTime() - 1000) : periodEnd,
            },
            include: { plan: true },
          });

      if (input.status === "TRIAL") {
        await tx.organisation.update({
          where: { id: organisationId },
          data: { status: OrgStatus.TRIAL, updatedBy: actorId },
        });
      } else if (input.status === "ACTIVE") {
        await tx.organisation.update({
          where: { id: organisationId },
          data: { status: OrgStatus.ACTIVE, updatedBy: actorId },
        });
      }

      return updatedSub;
    });

    await this.auditService.record({
      tenantId: organisationId,
      actorId,
      action: "PLATFORM_SUBSCRIPTION_UPDATED",
      entityType: "OrganisationSubscription",
      entityId: sub.id,
      metadata: { status: input.status, periodDays: input.periodDays },
    });

    return sub;
  }

  async upsertEntitlementOverride(
    organisationId: string,
    input: UpsertEntitlementOverrideInput,
    actorId: string
  ) {
    const override = await this.prisma.withPlatform(async (tx) => {
      const org = await tx.organisation.findUnique({ where: { id: organisationId } });
      if (!org) {
        throw new NotFoundException("Organisation not found");
      }

      return tx.featureEntitlement.upsert({
        where: { tenantId_featureKey: { tenantId: organisationId, featureKey: input.featureKey } },
        update: {
          isEnabled: input.isEnabled,
          limitValue: input.limitValue,
          effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
        },
        create: {
          tenantId: organisationId,
          featureKey: input.featureKey,
          isEnabled: input.isEnabled,
          limitValue: input.limitValue,
          effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
        },
      });
    });

    await this.auditService.record({
      tenantId: organisationId,
      actorId,
      action: "PLATFORM_ENTITLEMENT_OVERRIDDEN",
      entityType: "FeatureEntitlement",
      entityId: override.id,
      metadata: {
        featureKey: input.featureKey,
        isEnabled: input.isEnabled,
        limitValue: input.limitValue,
      },
    });

    return override;
  }

  async listSupportTickets() {
    return this.prisma.withPlatform((tx) =>
      tx.supportTicket.findMany({
        include: {
          organisation: { select: { id: true, name: true, slug: true } },
          comments: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  async updateSupportTicket(
    ticketId: string,
    input: UpdateSupportTicketInput,
    actorId: string
  ) {
    const updated = await this.prisma.withPlatform(async (tx) => {
      const ticket = await tx.supportTicket.findUnique({ where: { id: ticketId } });
      if (!ticket) {
        throw new NotFoundException("Support ticket not found");
      }
      const next = await tx.supportTicket.update({
        where: { id: ticketId },
        data: {
          status: input.status as SupportTicketStatus,
          resolutionNotes: input.resolutionNotes ?? ticket.resolutionNotes,
          resolvedAt:
            input.status === "RESOLVED" || input.status === "CLOSED" ? new Date() : ticket.resolvedAt,
        },
        include: { organisation: { select: { id: true, name: true } }, comments: true },
      });

      if (input.resolutionNotes) {
        await tx.supportTicketComment.create({
          data: {
            tenantId: ticket.tenantId,
            ticketId: ticket.id,
            authorId: actorId,
            isStaffReply: true,
            message: input.resolutionNotes,
          },
        });
      }
      return next;
    });

    await this.auditService.record({
      tenantId: updated.tenantId,
      actorId,
      action: "PLATFORM_SUPPORT_TICKET_UPDATED",
      entityType: "support_tickets",
      entityId: updated.id,
      metadata: { status: input.status },
    });

    return updated;
  }

  async listRecentAuditLogs(limit = 50) {
    return this.prisma.withPlatform((tx) =>
      tx.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: Math.min(limit, 200),
      })
    );
  }
}
