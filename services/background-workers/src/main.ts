import http from "http";
import crypto from "crypto";
import { Worker, Queue } from "bullmq";
import {
  MaintenanceCategory,
  MaintenanceMeter,
  MaintenanceOccurrence,
  MaintenancePlan,
  MaintenancePriority,
  MeterReading,
  MeterReadingSource,
  PmFrequency,
  Prisma,
  WorkOrderStatus,
  WorkOrderType,
  withPlatformContext,
  withTenantContext,
} from "@facility360/database";

const redisConnection = {
  host: process.env.REDIS_HOST ?? "localhost",
  port: Number(process.env.REDIS_PORT ?? 6379),
};

function advanceDate(from: Date, frequency: PmFrequency): Date {
  const next = new Date(from);
  if (frequency === "DAILY") next.setUTCDate(next.getUTCDate() + 1);
  else if (frequency === "WEEKLY") next.setUTCDate(next.getUTCDate() + 7);
  else if (frequency === "MONTHLY") next.setUTCMonth(next.getUTCMonth() + 1);
  else if (frequency === "QUARTERLY") next.setUTCMonth(next.getUTCMonth() + 3);
  else if (frequency === "ANNUAL") next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next;
}

async function runPmSweep() {
  const now = new Date();
  const dueTenants = await withPlatformContext(async (tx) => {
    const rows = await tx.maintenanceSchedule.findMany({
      where: { isActive: true, nextDueAt: { lte: now } },
      select: { tenantId: true },
      distinct: ["tenantId"],
    });
    return rows.map((r) => r.tenantId);
  });

  let totalCreated = 0;
  for (const tenantId of dueTenants) {
    const count = await withTenantContext(tenantId, async (tx) => {
      const due = await tx.maintenanceSchedule.findMany({
        where: { tenantId, isActive: true, nextDueAt: { lte: now } },
        include: { asset: true },
      });
      let generated = 0;
      for (const sched of due) {
        const existing = await tx.workOrder.findFirst({
          where: {
            tenantId,
            pmScheduleId: sched.id,
            type: WorkOrderType.PREVENTIVE,
            status: { not: WorkOrderStatus.CLOSED },
          },
          select: { id: true },
        });
        if (existing) continue;

        const woNumber = `PM-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
          .randomBytes(2)
          .toString("hex")
          .toUpperCase()}`;
        const steps = Array.isArray(sched.checklistTemplateJson)
          ? (sched.checklistTemplateJson as string[]).map((step) => ({ step, done: false }))
          : [];
        await tx.workOrder.create({
          data: {
            tenantId,
            propertyId: sched.propertyId,
            assetId: sched.assetId,
            pmScheduleId: sched.id,
            woNumber,
            title: `[PM] ${sched.title} — ${sched.asset.name}`,
            description: `Scheduled ${sched.frequency} preventive maintenance`,
            type: WorkOrderType.PREVENTIVE,
            priority: MaintenancePriority.NORMAL,
            status: WorkOrderStatus.SUBMITTED,
            checklistJson: steps as unknown as Prisma.InputJsonValue,
          },
        });
        await tx.maintenanceSchedule.update({
          where: { id: sched.id },
          data: {
            lastGeneratedAt: now,
            nextDueAt: advanceDate(sched.nextDueAt, sched.frequency),
          },
        });
        generated++;
      }
      return generated;
    });
    totalCreated += count;
  }
  return totalCreated;
}

// ---------------------------------------------------------------------------
// PM Occurrence Sweep — generates MaintenanceOccurrences from active
// MaintenancePlans that are due, idempotently (unique [planId, scheduledAt]).
// Runs every 15 minutes alongside the legacy maintenanceSchedule sweep.
// ---------------------------------------------------------------------------

async function runPmOccurrenceSweep() {
  const now = new Date();
  const tenantIds = await withPlatformContext(async (tx) => {
    const rows = await tx.maintenancePlan.findMany({
      where: { isActive: true, startDate: { lte: now } },
      select: { tenantId: true },
      distinct: ["tenantId"],
    });
    return rows.map((r) => r.tenantId);
  });

  let totalOccurrences = 0;
  for (const tenantId of tenantIds) {
    const count = await withTenantContext(tenantId, async (tx) => {
      const plans = await tx.maintenancePlan.findMany({
        where: { tenantId, isActive: true, startDate: { lte: now } },
      });
      let generated = 0;
      for (const plan of plans) {
        const end = plan.endDate ? new Date(plan.endDate) : null;
        let cursor = new Date(plan.startDate);
        const windowStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000); // look back 7 days
        if (cursor < windowStart) cursor = new Date(windowStart);

        while (cursor <= now && (!end || cursor <= end)) {
          const existing = await tx.maintenanceOccurrence.findFirst({
            where: { planId: plan.id, scheduledAt: cursor },
          });
          if (!existing) {
            await tx.maintenanceOccurrence.create({
              data: {
                tenantId,
                planId: plan.id,
                propertyId: plan.propertyId,
                assetId: plan.assetId ?? null,
                scheduledAt: cursor,
                dueAt: advanceDate(cursor, plan.frequency),
                planVersion: plan.version,
                planSnapshotJson: {
                  name: plan.name,
                  code: plan.code,
                  category: plan.category,
                  frequency: plan.frequency,
                  priority: plan.priority,
                } as Prisma.InputJsonValue,
              },
            });
            generated++;
          }
          cursor = advanceDate(cursor, plan.frequency);
        }
      }
      return generated;
    });
    totalOccurrences += count;
  }
  return totalOccurrences;
}

// ---------------------------------------------------------------------------
// Meter-Based Maintenance Sweep — checks MaintenanceMeters whose latest
// reading crossed nextServiceThreshold and generates a predictive work order
// when none exists for the meter within the lookback window.
// ---------------------------------------------------------------------------

async function runMeterBasedMaintenanceSweep() {
  const now = new Date();
  const tenantIds = await withPlatformContext(async (tx) => {
    const rows = await tx.maintenanceMeter.findMany({
      where: { isActive: true, nextServiceThreshold: { not: null } },
      select: { tenantId: true },
      distinct: ["tenantId"],
    });
    return rows.map((r) => r.tenantId);
  });

  let totalCreated = 0;
  for (const tenantId of tenantIds) {
    const count = await withTenantContext(tenantId, async (tx) => {
      const meters = await tx.maintenanceMeter.findMany({
        where: {
          tenantId,
          isActive: true,
          nextServiceThreshold: { not: null },
        },
        include: { readings: { orderBy: { readingAt: "desc" }, take: 1 }, asset: true },
      });
      let created = 0;
      for (const meter of meters) {
        const latest = meter.readings?.[0] as MeterReading | undefined;
        if (!latest) continue;
        if (!meter.nextServiceThreshold || latest.readingValue < meter.nextServiceThreshold) continue;

        const recentWo = await tx.workOrder.findFirst({
          where: {
            tenantId,
            assetId: meter.assetId ?? null,
            type: WorkOrderType.PREDICTIVE,
            createdAt: { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) },
            status: { not: WorkOrderStatus.CLOSED },
          },
        });
        if (recentWo) continue;

        const woNumber = `PM-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
          .randomBytes(2)
          .toString("hex")
          .toUpperCase()}`;
        await tx.workOrder.create({
          data: {
            tenantId,
            propertyId: meter.propertyId,
            assetId: meter.assetId ?? null,
            woNumber,
            title: `[Meter Alert] ${meter.name} at ${latest.readingValue} ${meter.unitOfMeasurement}`,
            description: `Meter reading ${latest.readingValue} ${meter.unitOfMeasurement} reached service threshold ${meter.nextServiceThreshold}`,
            type: WorkOrderType.PREDICTIVE,
            priority: MaintenancePriority.HIGH,
            category: meter.assetId ? MaintenanceCategory.OTHER : MaintenanceCategory.UTILITY,
            status: WorkOrderStatus.SUBMITTED,
          },
        });
        created++;
      }
      return created;
    });
    totalCreated += count;
  }
  return totalCreated;
}

// ---------------------------------------------------------------------------
// Birthday & Anniversary Worker
// Runs daily at 01:30 UTC (07:00 IST) and creates system feed posts
// strictly inside each active organisation's RLS transaction boundary.
// ---------------------------------------------------------------------------

async function runBirthdaySweep() {
  const today = new Date();
  const mm = String(today.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(today.getUTCDate()).padStart(2, "0");

  const candidates = await withPlatformContext(async (tx) => {
    const profiles = await tx.userProfile.findMany({
      where: {
        dateOfBirth: { not: null },
        showBirthdayOnFeed: true,
        birthdayConsentAt: { not: null },
      },
      include: {
        user: {
          include: {
            memberships: { where: { status: "ACTIVE" } },
          },
        },
      },
    });
    return profiles
      .filter((p) => {
        if (!p.dateOfBirth) return false;
        const dob = new Date(p.dateOfBirth);
        return (
          String(dob.getUTCMonth() + 1).padStart(2, "0") === mm &&
          String(dob.getUTCDate()).padStart(2, "0") === dd
        );
      })
      .flatMap((p) =>
        p.user.memberships.map((m) => ({
          tenantId: m.tenantId,
          userId: p.userId,
          fullName: p.fullName,
        }))
      );
  });

  let created = 0;
  for (const target of candidates) {
    created += await withTenantContext(target.tenantId, async (tx) => {
      const occupancies = await tx.propertyOccupancy.findMany({
        where: { userId: target.userId, tenantId: target.tenantId, isActive: true },
        select: { propertyId: true },
      });

      let tenantCount = 0;
      for (const occ of occupancies) {
        const settings = await tx.propertyFeedSettings.findUnique({
          where: {
            tenantId_propertyId: { tenantId: target.tenantId, propertyId: occ.propertyId },
          },
        });
        if (settings && !settings.birthdayPostsEnabled) continue;

        const existing = await tx.communityFeedPost.findFirst({
          where: {
            tenantId: target.tenantId,
            propertyId: occ.propertyId,
            authorId: target.userId,
            postType: "BIRTHDAY",
            createdAt: {
              gte: new Date(`${today.getUTCFullYear()}-${mm}-${dd}T00:00:00Z`),
              lt: new Date(`${today.getUTCFullYear()}-${mm}-${dd}T23:59:59Z`),
            },
          },
        });
        if (existing) continue;

        await tx.communityFeedPost.create({
          data: {
            tenantId: target.tenantId,
            propertyId: occ.propertyId,
            authorId: target.userId,
            postType: "BIRTHDAY",
            visibility: "PROPERTY",
            status: "PUBLISHED",
            content: `🎂 Wishing ${target.fullName} a very Happy Birthday! 🥳`,
            mediaKeys: [],
            thumbnailKeys: [],
            allowComments: true,
            allowReactions: true,
          },
        });

        const propertyMembers = await tx.propertyOccupancy.findMany({
          where: { tenantId: target.tenantId, propertyId: occ.propertyId, isActive: true },
          select: { userId: true },
        });

        for (const member of propertyMembers.slice(0, 200)) {
          if (member.userId === target.userId) continue;
          await tx.notification.create({
            data: {
              tenantId: target.tenantId,
              userId: member.userId,
              channel: "IN_APP",
              category: "EVENT",
              title: `🎂 Happy Birthday, ${target.fullName}!`,
              body: `Today is ${target.fullName}'s birthday. Wish them well!`,
              entityType: "community_feed_posts",
              dedupeKey: `bday_${target.userId}_${target.tenantId}_${occ.propertyId}_${today.getUTCFullYear()}${mm}${dd}`,
              deliveryStatus: "DELIVERED",
            },
          }).catch(() => {});
        }
        tenantCount++;
      }
      return tenantCount;
    });
  }

  return created;
}

async function runSecurityExpirySweep() {
  const now = new Date();
  const walkInCutoff = new Date(now.getTime() - 4 * 60 * 60 * 1000);

  const tenantIds = await withPlatformContext(async (tx) => {
    const [passTenants, walkInTenants] = await Promise.all([
      tx.visitorPass.findMany({
        where: { status: { in: ["APPROVED", "INVITED", "PENDING_APPROVAL"] }, validTo: { lt: now }, deletedAt: null },
        select: { tenantId: true },
        distinct: ["tenantId"],
      }),
      tx.walkInVisitor.findMany({
        where: { approvalStatus: "PENDING", approvalRequestedAt: { lt: walkInCutoff }, deletedAt: null },
        select: { tenantId: true },
        distinct: ["tenantId"],
      }),
    ]);
    return Array.from(new Set([...passTenants, ...walkInTenants].map((r) => r.tenantId)));
  });

  let expiredTotal = 0;
  for (const tenantId of tenantIds) {
    const count = await withTenantContext(tenantId, async (tx) => {
      const [passes, walkIns] = await Promise.all([
        tx.visitorPass.updateMany({
          where: {
            tenantId,
            status: { in: ["APPROVED", "INVITED", "PENDING_APPROVAL"] },
            validTo: { lt: now },
            deletedAt: null,
          },
          data: { status: "EXPIRED" },
        }),
        tx.walkInVisitor.updateMany({
          where: {
            tenantId,
            approvalStatus: "PENDING",
            approvalRequestedAt: { lt: walkInCutoff },
            deletedAt: null,
          },
          data: { approvalStatus: "EXPIRED" },
        }),
      ]);
      return passes.count + walkIns.count;
    });
    expiredTotal += count;
  }
  return expiredTotal;
}

async function bootstrap() {
  const pmQueue = new Queue("facility360-pm-sweep", { connection: redisConnection });
  await pmQueue.upsertJobScheduler("pm-sweep-15m", { every: 15 * 60 * 1000 }, { name: "sweep" });

  const pmWorker = new Worker(
    "facility360-pm-sweep",
    async () => {
      const count = await runPmSweep();
      console.log(`[workers] PM sweep generated ${count} work orders`);
    },
    { connection: redisConnection }
  );

  // PM occurrence queue — generates MaintenanceOccurrences from MaintenancePlans (every 15 min)
  const pmOccurrenceQueue = new Queue("facility360-pm-occurrence", { connection: redisConnection });
  await pmOccurrenceQueue.upsertJobScheduler("pm-occurrence-15m", { every: 15 * 60 * 1000 }, { name: "occurrence-sweep" });
  const pmOccurrenceWorker = new Worker(
    "facility360-pm-occurrence",
    async () => {
      const count = await runPmOccurrenceSweep();
      console.log(`[workers] PM occurrence sweep generated ${count} occurrences`);
    },
    { connection: redisConnection }
  );

  // Meter-based maintenance queue — generates predictive WOs when thresholds crossed (every 15 min)
  const meterQueue = new Queue("facility360-meter-maintenance", { connection: redisConnection });
  await meterQueue.upsertJobScheduler("meter-maintenance-15m", { every: 15 * 60 * 1000 }, { name: "meter-sweep" });
  const meterWorker = new Worker(
    "facility360-meter-maintenance",
    async () => {
      const count = await runMeterBasedMaintenanceSweep();
      console.log(`[workers] Meter-based maintenance sweep created ${count} predictive work orders`);
    },
    { connection: redisConnection }
  );

  // Birthday queue — runs daily at 01:30 UTC (07:00 IST)
  const birthdayQueue = new Queue("facility360-birthday", { connection: redisConnection });
  await birthdayQueue.upsertJobScheduler(
    "birthday-daily-0130utc",
    { pattern: "30 1 * * *" }, // cron: 01:30 UTC every day
    { name: "birthday-check" }
  );

  const birthdayWorker = new Worker(
    "facility360-birthday",
    async () => {
      const count = await runBirthdaySweep();
      console.log(`[workers] Birthday sweep created ${count} feed posts`);
    },
    { connection: redisConnection }
  );

  // Tenant lifecycle & draft cleanup scheduler (hourly)
  const lifecycleQueue = new Queue("facility360-tenant-lifecycle", { connection: redisConnection });
  await lifecycleQueue.upsertJobScheduler(
    "tenant-lifecycle-hourly",
    { every: 60 * 60 * 1000 },
    { name: "lifecycle-sweep" }
  );

  const lifecycleWorker = new Worker(
    "facility360-tenant-lifecycle",
    async () => {
      const cleanedDrafts = await withPlatformContext(async (tx) => {
        const deleted = await tx.organisationRegistrationDraft.deleteMany({
          where: { submittedOrgId: null, expiresAt: { lt: new Date() } },
        });
        return deleted.count;
      });
      console.log(`[workers] Tenant lifecycle sweep cleaned ${cleanedDrafts} expired onboarding drafts`);
    },
    { connection: redisConnection }
  );

  // Security pass & walk-in expiry scheduler (every 15 minutes)
  const securityQueue = new Queue("facility360-security-expiry", { connection: redisConnection });
  await securityQueue.upsertJobScheduler(
    "security-expiry-15m",
    { every: 15 * 60 * 1000 },
    { name: "security-expiry-sweep" }
  );
  const securityWorker = new Worker(
    "facility360-security-expiry",
    async () => {
      const count = await runSecurityExpirySweep();
      console.log(`[workers] Security expiry sweep expired ${count} passes/walk-ins`);
    },
    { connection: redisConnection }
  );

  // Kubernetes readiness/liveness HTTP probe on port 4200
  const healthServer = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", service: "facility360-workers" }));
  });
  healthServer.listen(Number(process.env.WORKERS_PORT ?? 4200));

  const shutdown = async () => {
    await pmWorker.close();
    await pmQueue.close();
    await pmOccurrenceWorker.close();
    await pmOccurrenceQueue.close();
    await meterWorker.close();
    await meterQueue.close();
    await birthdayWorker.close();
    await birthdayQueue.close();
    await lifecycleWorker.close();
    await lifecycleQueue.close();
    await securityWorker.close();
    await securityQueue.close();
    healthServer.close();
    process.exit(0);
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

bootstrap().catch((err) => {
  console.error("[workers] fatal startup error", err);
  process.exit(1);
});
