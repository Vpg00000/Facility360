import { ForbiddenException, Injectable } from "@nestjs/common";
import {
  EntitlementEvaluation,
  evaluateTenantEntitlement,
  FeatureRuleInput,
} from "@facility360/billing";
import { PrismaService } from "../../common/prisma.service";

@Injectable()
export class EntitlementService {
  constructor(private readonly prisma: PrismaService) {}

  async getEntitlementContext(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [subscription, rawOverrides, tenantAddons] = await Promise.all([
        tx.organisationSubscription.findFirst({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
          include: {
            plan: { include: { features: true } },
          },
        }),
        tx.featureEntitlement.findMany({
          where: { tenantId },
        }),
        tx.tenantSubscriptionAddon.findMany({
          where: { tenantId, status: "ACTIVE" },
          include: { addon: true },
        }),
      ]);

      let effectiveStatus: string | null = subscription?.status ?? null;
      if (
        subscription &&
        (subscription.status === "TRIAL" || subscription.status === "ACTIVE") &&
        subscription.currentPeriodEnd < new Date()
      ) {
        effectiveStatus = "EXPIRED";
      }

      const planFeatures: FeatureRuleInput[] =
        subscription?.plan.features.map((f) => ({
          featureKey: f.featureKey,
          isEnabled: f.isEnabled,
          limitValue: f.limitValue,
        })) ?? [];

      const overrides: FeatureRuleInput[] = rawOverrides.map((o) => ({
        featureKey: o.featureKey,
        isEnabled: o.isEnabled,
        limitValue: o.limitValue,
        effectiveFrom: o.effectiveFrom,
        effectiveTo: o.effectiveTo,
      }));

      // Merge active add-ons cleanly onto effective feature rules
      for (const ta of tenantAddons) {
        const boost = ta.addon.limitBoost !== null ? ta.addon.limitBoost * ta.quantity : null;
        const existingOverride = overrides.find((o) => o.featureKey === ta.addon.featureKey);
        const existingPlanRule = planFeatures.find((f) => f.featureKey === ta.addon.featureKey);

        if (boost === null) {
          if (!existingOverride) {
            overrides.push({
              featureKey: ta.addon.featureKey,
              isEnabled: true,
              limitValue: null,
            });
          }
        } else {
          const baseLimit = existingOverride?.limitValue ?? existingPlanRule?.limitValue ?? 0;
          const boostedLimit = baseLimit === null ? null : baseLimit + boost;
          if (existingOverride) {
            existingOverride.limitValue = boostedLimit;
          } else {
            overrides.push({
              featureKey: ta.addon.featureKey,
              isEnabled: true,
              limitValue: boostedLimit,
            });
          }
        }
      }

      return {
        subscription,
        effectiveStatus,
        planFeatures,
        overrides,
        tenantAddons,
      };
    });
  }

  async evaluateFeature(
    tenantId: string,
    featureKey: string,
    currentUsage = 0
  ): Promise<EntitlementEvaluation> {
    const context = await this.getEntitlementContext(tenantId);
    return evaluateTenantEntitlement({
      subscriptionStatus: context.effectiveStatus,
      planFeatures: context.planFeatures,
      overrides: context.overrides,
      featureKey,
      currentUsage,
    });
  }

  async assertEntitlement(
    tenantId: string,
    featureKey: string,
    currentUsage = 0
  ): Promise<EntitlementEvaluation> {
    const result = await this.evaluateFeature(tenantId, featureKey, currentUsage);
    if (!result.allowed) {
      throw new ForbiddenException({
        code: result.isExpiredReadOnly
          ? "SUBSCRIPTION_EXPIRED_READ_ONLY"
          : "PLAN_ENTITLEMENT_DENIED",
        message: result.reason ?? "Your current subscription does not allow this action.",
      });
    }
    return result;
  }

  async getUsageSnapshot(tenantId: string) {
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [propertiesCount, membersCount, workOrdersCount, invoicesCount, supportTicketsCount] =
        await Promise.all([
          tx.property.count({ where: { tenantId, deletedAt: null } }),
          tx.organisationMember.count({ where: { tenantId, status: "ACTIVE" } }),
          tx.workOrder.count({ where: { tenantId } }),
          tx.invoice.count({ where: { tenantId } }),
          tx.supportTicket.count({ where: { tenantId } }),
        ]);

      const now = new Date();
      const periodLabel = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

      return {
        periodLabel,
        propertiesCount,
        membersCount,
        workOrdersCount,
        invoicesCount,
        supportTicketsCount,
      };
    });
  }
}
