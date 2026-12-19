import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "crypto";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

@Injectable()
export class PlatformGovernanceService {
  constructor(private readonly prisma: PrismaService) {}

  // ==========================================
  // 1. SAAS COUPONS & PROMOTIONS
  // ==========================================
  async listCoupons() {
    return this.prisma.withPlatform((tx) =>
      tx.subscriptionCoupon.findMany({
        include: { _count: { select: { redemptions: true } } },
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  async createCoupon(
    actorId: string,
    dto: {
      code: string;
      description?: string;
      discountType: "PERCENTAGE" | "FIXED_INR";
      discountValue: number;
      maxDiscountInr?: number;
      applicablePlanCodes?: string[];
      maxRedemptions?: number;
      validUntil?: string;
    },
  ) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withPlatform(async (tx) => {
      const dup = await tx.subscriptionCoupon.findFirst({ where: { code } });
      if (dup) throw new ConflictException(`Coupon ${code} already exists`);
      return tx.subscriptionCoupon.create({
        data: {
          code,
          description: dto.description?.trim(),
          discountType: dto.discountType,
          discountValue: dto.discountValue,
          maxDiscountInr: dto.maxDiscountInr ?? null,
          applicablePlanCodes: dto.applicablePlanCodes ?? [],
          maxRedemptions: dto.maxRedemptions ?? null,
          validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
          createdById: actorId,
        },
      });
    });
  }

  async redeemCouponForTenant(
    ctx: ServerAuthContext,
    dto: { code: string; baseAmountInr: number; planCode?: string; subscriptionId?: string },
  ) {
    const tenantId = requireTenantId(ctx);
    const code = dto.code.trim().toUpperCase();

    return this.prisma.withPlatform(async (tx) => {
      const coupon = await tx.subscriptionCoupon.findFirst({ where: { code, isActive: true } });
      if (!coupon) throw new NotFoundException(`Active coupon ${code} not found`);
      if (coupon.validUntil && coupon.validUntil < new Date()) {
        throw new BadRequestException(`Coupon ${code} has expired`);
      }
      if (coupon.maxRedemptions !== null && coupon.redemptionCount >= coupon.maxRedemptions) {
        throw new BadRequestException(`Coupon ${code} redemption limit reached`);
      }
      if (
        coupon.applicablePlanCodes.length > 0 &&
        dto.planCode &&
        !coupon.applicablePlanCodes.includes(dto.planCode)
      ) {
        throw new BadRequestException(`Coupon ${code} is not valid for plan ${dto.planCode}`);
      }

      const existing = await tx.couponRedemption.findFirst({
        where: { couponId: coupon.id, tenantId },
      });
      if (existing) {
        throw new ConflictException(`Coupon ${code} has already been redeemed by this organisation`);
      }

      let discountAmount =
        coupon.discountType === "PERCENTAGE"
          ? (Number(dto.baseAmountInr) * Number(coupon.discountValue)) / 100
          : Number(coupon.discountValue);

      if (coupon.maxDiscountInr !== null) {
        discountAmount = Math.min(discountAmount, Number(coupon.maxDiscountInr));
      }
      discountAmount = Number(Math.min(discountAmount, Number(dto.baseAmountInr)).toFixed(2));

      const redemption = await tx.couponRedemption.create({
        data: {
          couponId: coupon.id,
          tenantId,
          subscriptionId: dto.subscriptionId,
          discountAmountInr: discountAmount,
          redeemedById: ctx.userId,
        },
      });
      await tx.subscriptionCoupon.update({
        where: { id: coupon.id },
        data: { redemptionCount: { increment: 1 } },
      });

      return {
        redemption,
        baseAmountInr: dto.baseAmountInr,
        discountAmountInr: discountAmount,
        netAmountInr: Number((dto.baseAmountInr - discountAmount).toFixed(2)),
      };
    });
  }

  // ==========================================
  // 2. USAGE METERING (IDEMPOTENT)
  // ==========================================
  async recordUsageEvent(
    tenantId: string,
    dto: { meterKey: string; quantity: number; idempotencyKey: string },
  ) {
    const meterKey = dto.meterKey.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.usageMeterEvent.findFirst({
        where: { tenantId, meterKey, idempotencyKey: dto.idempotencyKey },
      });
      if (existing) return { duplicate: true, event: existing };
      const event = await tx.usageMeterEvent.create({
        data: {
          tenantId,
          meterKey,
          quantity: dto.quantity,
          idempotencyKey: dto.idempotencyKey,
        },
      });
      return { duplicate: false, event };
    });
  }

  async getTenantUsageSummary(tenantId: string) {
    const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const rows = await tx.usageMeterEvent.findMany({
        where: { tenantId, recordedAt: { gte: monthStart } },
      });
      const totals: Record<string, number> = {};
      for (const r of rows) {
        totals[r.meterKey] = Number(((totals[r.meterKey] ?? 0) + Number(r.quantity)).toFixed(3));
      }
      return { periodStart: monthStart.toISOString(), meters: totals };
    });
  }

  // ==========================================
  // 3. DUNNING & PLATFORM REVENUE ANALYTICS
  // ==========================================
  async recordDunningAttempt(dto: { tenantId: string; subscriptionId: string; failureReason: string }) {
    return this.prisma.withTenant(dto.tenantId, async (tx) => {
      const count = await tx.dunningAttempt.count({
        where: { tenantId: dto.tenantId, subscriptionId: dto.subscriptionId },
      });
      return tx.dunningAttempt.create({
        data: {
          tenantId: dto.tenantId,
          subscriptionId: dto.subscriptionId,
          attemptNumber: count + 1,
          failureReason: dto.failureReason.trim(),
          status: count >= 2 ? "SUSPENDED" : "SCHEDULED",
          nextRetryAt: new Date(Date.now() + 24 * 3600_000),
        },
      });
    });
  }

  async listFailedPaymentsAndDunning() {
    return this.prisma.withPlatform(async (tx) => {
      const [failedTxns, dunning] = await Promise.all([
        tx.subscriptionPaymentTransaction.findMany({
          where: { status: { in: ["FAILED", "PENDING"] } },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
        tx.dunningAttempt.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
      ]);
      return { failedTransactions: failedTxns, dunningAttempts: dunning };
    });
  }

  async getPlatformRevenueAnalytics() {
    return this.prisma.withPlatform(async (tx) => {
      const [subs, paidTxns, discountAgg, failedCount] = await Promise.all([
        tx.organisationSubscription.findMany({ include: { plan: true } }),
        tx.subscriptionPaymentTransaction.findMany({ where: { status: "CAPTURED" } }),
        tx.couponRedemption.aggregate({ _sum: { discountAmountInr: true } }),
        tx.subscriptionPaymentTransaction.count({ where: { status: "FAILED" } }),
      ]);

      let mrrInr = 0;
      let activeCount = 0;
      let trialCount = 0;
      let pastDueCount = 0;

      for (const s of subs) {
        if (s.status === "ACTIVE") {
          activeCount += 1;
          const monthly =
            s.plan.billingCycle === "ANNUAL" ? Number(s.plan.basePriceInr) / 12 : Number(s.plan.basePriceInr);
          mrrInr += monthly;
        } else if (s.status === "TRIAL") {
          trialCount += 1;
        } else if (s.status === "PAST_DUE") {
          pastDueCount += 1;
        }
      }

      const confirmedCollectionsInr = paidTxns.reduce((sum, t) => sum + Number(t.amountInr), 0);
      return {
        freshness: "LIVE_QUERY",
        mrrInr: Number(mrrInr.toFixed(2)),
        arrInr: Number((mrrInr * 12).toFixed(2)),
        confirmedCollectionsInr: Number(confirmedCollectionsInr.toFixed(2)),
        totalCouponDiscountsInr: Number(discountAgg._sum?.discountAmountInr ?? 0),
        failedPaymentsCount: failedCount,
        subscriptions: { total: subs.length, active: activeCount, trial: trialCount, pastDue: pastDueCount },
      };
    });
  }

  // ==========================================
  // 4. CONTROLLED CUSTOMER SUPPORT ACCESS (SoD + TIME-BOUND)
  // ==========================================
  async listSupportAccessRequests(tenantId?: string) {
    return this.prisma.withPlatform((tx) =>
      tx.supportAccessRequest.findMany({
        where: tenantId ? { tenantId } : {},
        include: { organisation: { select: { name: true, slug: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    );
  }

  async requestSupportAccess(
    actorId: string,
    dto: { tenantId: string; supportTicketId?: string; reason: string; scope?: string; durationMins?: number },
  ) {
    return this.prisma.withPlatform((tx) =>
      tx.supportAccessRequest.create({
        data: {
          tenantId: dto.tenantId,
          supportTicketId: dto.supportTicketId,
          requestedById: actorId,
          reason: dto.reason.trim(),
          scope: dto.scope ?? "READ_ONLY_CONFIG",
          durationMins: Math.min(240, Math.max(15, dto.durationMins ?? 60)),
          status: "PENDING",
        },
      }),
    );
  }

  async decideSupportAccess(
    actorId: string,
    requestId: string,
    dto: { decision: "APPROVED" | "REJECTED" },
  ) {
    return this.prisma.withPlatform(async (tx) => {
      const req = await tx.supportAccessRequest.findFirst({ where: { id: requestId } });
      if (!req) throw new NotFoundException("Support access request not found");
      if (req.status !== "PENDING") {
        throw new BadRequestException(`Support access request is already ${req.status}`);
      }
      if (dto.decision === "APPROVED" && req.requestedById === actorId) {
        throw new ForbiddenException("Separation of duties: requesting administrator cannot self-approve support access");
      }

      return tx.supportAccessRequest.update({
        where: { id: requestId },
        data: {
          status: dto.decision === "APPROVED" ? "ACTIVE" : "REJECTED",
          approvedById: actorId,
          expiresAt: dto.decision === "APPROVED" ? new Date(Date.now() + req.durationMins * 60_000) : null,
        },
      });
    });
  }

  async revokeSupportAccess(requestId: string) {
    return this.prisma.withPlatform(async (tx) => {
      const req = await tx.supportAccessRequest.findFirst({ where: { id: requestId } });
      if (!req) throw new NotFoundException("Support access request not found");
      return tx.supportAccessRequest.update({
        where: { id: requestId },
        data: { status: "REVOKED", revokedAt: new Date() },
      });
    });
  }

  async listMyTenantSupportAccess(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.supportAccessRequest.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
    );
  }

  // ==========================================
  // 5. FEATURE FLAGS, INCIDENTS, MAINTENANCE & BACKUP OVERSIGHT
  // ==========================================
  async listFeatureFlags() {
    return this.prisma.withPlatform((tx) =>
      tx.platformFeatureFlag.findMany({ orderBy: { flagKey: "asc" } }),
    );
  }

  async upsertFeatureFlag(
    actorId: string,
    dto: {
      flagKey: string;
      name: string;
      description?: string;
      defaultEnabled?: boolean;
      rolloutPercent?: number;
      targetTenantIds?: string[];
      targetPlanCodes?: string[];
    },
  ) {
    const flagKey = dto.flagKey.trim().toLowerCase();
    return this.prisma.withPlatform((tx) =>
      tx.platformFeatureFlag.upsert({
        where: { flagKey },
        create: {
          flagKey,
          name: dto.name.trim(),
          description: dto.description?.trim(),
          defaultEnabled: dto.defaultEnabled ?? false,
          rolloutPercent: Math.min(100, Math.max(0, dto.rolloutPercent ?? 0)),
          targetTenantIds: dto.targetTenantIds ?? [],
          targetPlanCodes: dto.targetPlanCodes ?? [],
          updatedById: actorId,
        },
        update: {
          name: dto.name.trim(),
          description: dto.description?.trim(),
          defaultEnabled: dto.defaultEnabled ?? false,
          rolloutPercent: Math.min(100, Math.max(0, dto.rolloutPercent ?? 0)),
          targetTenantIds: dto.targetTenantIds ?? [],
          targetPlanCodes: dto.targetPlanCodes ?? [],
          updatedById: actorId,
        },
      }),
    );
  }

  async evaluateFeatureFlag(flagKeyRaw: string, tenantId: string, planCode?: string) {
    const flagKey = flagKeyRaw.trim().toLowerCase();
    const flag = await this.prisma.withPlatform((tx) =>
      tx.platformFeatureFlag.findFirst({ where: { flagKey, isActive: true } }),
    );
    if (!flag) return { flagKey, enabled: false, reason: "FLAG_NOT_FOUND" };
    if (flag.targetTenantIds.includes(tenantId)) return { flagKey, enabled: true, reason: "TENANT_TARGET" };
    if (planCode && flag.targetPlanCodes.includes(planCode)) return { flagKey, enabled: true, reason: "PLAN_TARGET" };
    if (flag.defaultEnabled) return { flagKey, enabled: true, reason: "DEFAULT_ENABLED" };
    if (flag.rolloutPercent > 0) {
      const bucket = parseInt(createHash("sha256").update(`${flagKey}:${tenantId}`).digest("hex").slice(0, 8), 16) % 100;
      return { flagKey, enabled: bucket < flag.rolloutPercent, reason: "PERCENTAGE_ROLLOUT", bucket };
    }
    return { flagKey, enabled: false, reason: "DISABLED" };
  }

  async listIncidents() {
    return this.prisma.withPlatform((tx) =>
      tx.platformIncident.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    );
  }

  async createIncident(
    actorId: string,
    dto: { title: string; affectedService: string; severity?: string; impactSummary?: string },
  ) {
    return this.prisma.withPlatform((tx) =>
      tx.platformIncident.create({
        data: {
          incidentNumber: `PINC-${Date.now().toString().slice(-6)}`,
          title: dto.title.trim(),
          affectedService: dto.affectedService.trim(),
          severity: dto.severity ?? "MEDIUM",
          impactSummary: dto.impactSummary?.trim(),
          ownerId: actorId,
        },
      }),
    );
  }

  async updateIncidentStatus(incidentId: string, status: string) {
    return this.prisma.withPlatform((tx) =>
      tx.platformIncident.update({
        where: { id: incidentId },
        data: {
          status,
          ...(status === "RESOLVED" || status === "CLOSED" ? { resolvedAt: new Date() } : {}),
        },
      }),
    );
  }

  async listMaintenanceWindows() {
    return this.prisma.withPlatform((tx) =>
      tx.platformMaintenanceWindow.findMany({ orderBy: { startsAt: "desc" }, take: 30 }),
    );
  }

  async createMaintenanceWindow(
    actorId: string,
    dto: { title: string; affectedServices: string[]; startsAt: string; endsAt: string },
  ) {
    return this.prisma.withPlatform((tx) =>
      tx.platformMaintenanceWindow.create({
        data: {
          title: dto.title.trim(),
          affectedServices: dto.affectedServices,
          startsAt: new Date(dto.startsAt),
          endsAt: new Date(dto.endsAt),
          ownerId: actorId,
        },
      }),
    );
  }

  async listBackupRecords() {
    return this.prisma.withPlatform((tx) =>
      tx.platformBackupRecord.findMany({ orderBy: { recordedAt: "desc" }, take: 30 }),
    );
  }

  async recordBackupVerification(
    actorId: string,
    dto: { backupType: string; storageRef?: string; status: string; rpoMinutes?: number; rtoMinutes?: number; notes?: string },
  ) {
    return this.prisma.withPlatform((tx) =>
      tx.platformBackupRecord.create({
        data: {
          backupType: dto.backupType,
          storageRef: dto.storageRef,
          status: dto.status,
          rpoMinutes: dto.rpoMinutes ?? null,
          rtoMinutes: dto.rtoMinutes ?? null,
          verifiedById: actorId,
          notes: dto.notes?.trim(),
        },
      }),
    );
  }
}
