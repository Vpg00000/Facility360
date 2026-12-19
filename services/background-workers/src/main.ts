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
async function runWorkforceDailySweep(): Promise<{ hkTasks: number; endedDeployments: number }> {
  const now = new Date();
  const todayUtc = new Date(now.toISOString().slice(0, 10) + "T00:00:00.000Z");
  const tenantIds = await withPlatformContext(async (tx) => {
    const orgs = await tx.organisation.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL"] } },
      select: { id: true },
    });
    return orgs.map((o) => o.id);
  });

  let hkTasks = 0;
  let endedDeployments = 0;
  for (const tenantId of tenantIds) {
    const res = await withTenantContext(tenantId, async (tx) => {
      const ended = await tx.workforceDeployment.updateMany({
        where: { tenantId, status: "ACTIVE", endDate: { lt: now } },
        data: { status: "ENDED" },
      });
      const zones = await tx.housekeepingZone.findMany({
        where: { tenantId, frequency: "DAILY" },
        select: { id: true, propertyId: true },
      });
      let created = 0;
      for (const z of zones) {
        const exists = await tx.housekeepingTask.findUnique({
          where: { tenantId_zoneId_scheduledDate: { tenantId, zoneId: z.id, scheduledDate: todayUtc } },
        });
        if (!exists) {
          await tx.housekeepingTask.create({
            data: { tenantId, zoneId: z.id, propertyId: z.propertyId, scheduledDate: todayUtc, status: "SCHEDULED" },
          });
          created++;
        }
      }
      return { created, ended: ended.count };
    });
    hkTasks += res.created;
    endedDeployments += res.ended;
  }
  return { hkTasks, endedDeployments };
}

async function runAssetExpirySweep(): Promise<{ warrantiesExpiring: number; calibrationsDue: number }> {
  const now = new Date();
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const tenantIds = await withPlatformContext(async (tx) => {
    const orgs = await tx.organisation.findMany({
      where: { status: { in: ["ACTIVE", "TRIAL"] } },
      select: { id: true },
    });
    return orgs.map((o) => o.id);
  });

  let warrantiesExpiring = 0;
  let calibrationsDue = 0;
  for (const tenantId of tenantIds) {
    const counts = await withTenantContext(tenantId, async (tx) => {
      const w = await tx.assetWarranty.updateMany({
        where: { tenantId, status: "ACTIVE", endAt: { gte: now, lte: in30Days } },
        data: { status: "EXPIRING_SOON" },
      });
      const c = await tx.assetCalibration.updateMany({
        where: { tenantId, status: "SCHEDULED", nextDueAt: { lte: now } },
        data: { status: "OVERDUE" },
      });
      return { w: w.count, c: c.count };
    });
    warrantiesExpiring += counts.w;
    calibrationsDue += counts.c;
  }
  return { warrantiesExpiring, calibrationsDue };
}

async function runSlaMonitorSweep() {
  const now = new Date();
  const tenantIds = await withPlatformContext(async (tx) => {
    const rows = await tx.slaTracking.findMany({
      where: {
        resolvedAt: null,
        pausedAt: null,
        status: { in: ["ON_TRACK", "AT_RISK"] },
      },
      select: { tenantId: true },
      distinct: ["tenantId"],
    });
    return rows.map((r) => r.tenantId);
  });

  let atRiskCount = 0;
  let breachedCount = 0;
  let escalatedCount = 0;

  for (const tenantId of tenantIds) {
    const counts = await withTenantContext(tenantId, async (tx) => {
      const trackings = await tx.slaTracking.findMany({
        where: {
          tenantId,
          resolvedAt: null,
          pausedAt: null,
          status: { in: ["ON_TRACK", "AT_RISK"] },
        },
        include: {
          ticket: { select: { id: true, ticketNumber: true, title: true, requesterUserId: true } },
          slaPolicy: { include: { escalations: { where: { isActive: true }, orderBy: { level: "asc" } } } },
        },
        take: 200,
      });

      let atRisk = 0;
      let breached = 0;
      let escalated = 0;

      for (const tr of trackings) {
        const firstResponseBreach =
          !tr.firstResponseAt && tr.firstResponseTarget ? now > tr.firstResponseTarget : tr.firstResponseBreach;
        let nextStatus = tr.status;
        let resolutionBreach = tr.resolutionBreach;

        if (tr.resolutionTarget) {
          if (now > tr.resolutionTarget) {
            nextStatus = "BREACHED";
            resolutionBreach = true;
          } else {
            const totalMs = Math.max(1, tr.resolutionTarget.getTime() - tr.createdAt.getTime());
            const elapsedMs = now.getTime() - tr.createdAt.getTime();
            if (elapsedMs / totalMs >= 0.75 && nextStatus === "ON_TRACK") {
              nextStatus = "AT_RISK";
            }
          }
        }

        if (nextStatus !== tr.status || firstResponseBreach !== tr.firstResponseBreach || resolutionBreach !== tr.resolutionBreach) {
          await tx.slaTracking.update({
            where: { id: tr.id },
            data: {
              status: nextStatus,
              firstResponseBreach,
              resolutionBreach,
              ...(nextStatus === "BREACHED" && !tr.breachAt ? { breachAt: now } : {}),
            },
          });
          await tx.ticket.update({
            where: { id: tr.ticketId },
            data: { slaStatus: nextStatus },
          });
          if (nextStatus === "AT_RISK") atRisk++;
          if (nextStatus === "BREACHED") breached++;
        }

        if (nextStatus === "BREACHED" && tr.slaPolicy.escalations.length > 0) {
          for (const esc of tr.slaPolicy.escalations) {
            const existingExec = await tx.slaEscalationExecution.findFirst({
              where: { tenantId, escalationId: esc.id, ticketId: tr.ticketId },
              select: { id: true },
            });
            if (existingExec) continue;

            await tx.slaEscalationExecution.create({
              data: {
                tenantId,
                escalationId: esc.id,
                ticketId: tr.ticketId,
                triggeredAt: now,
                status: "TRIGGERED",
              },
            });
            await tx.ticketEscalation.create({
              data: {
                tenantId,
                ticketId: tr.ticketId,
                level: esc.level,
                triggeredBy: "SYSTEM_SLA_MONITOR",
                triggeredAt: now,
                notes: `Auto-escalated on SLA breach (${tr.ticket.ticketNumber})`,
              },
            });
            if (esc.targetUserId) {
              await tx.notification.create({
                data: {
                  tenantId,
                  userId: esc.targetUserId,
                  category: "TICKET_SLA_ESCALATION",
                  title: `SLA Escalation (${esc.level}): ${tr.ticket.ticketNumber}`,
                  body: `Ticket "${tr.ticket.title}" breached SLA and was escalated.`,
                  channel: "IN_APP",
                },
              });
            }
            escalated++;
          }
        }
      }
      return { atRisk, breached, escalated };
    });

    atRiskCount += counts.atRisk;
    breachedCount += counts.breached;
    escalatedCount += counts.escalated;
  }

  return { atRiskCount, breachedCount, escalatedCount };
}

async function runCsatReminderSweep() {
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const tenantIds = await withPlatformContext(async (tx) => {
    const rows = await tx.ticket.findMany({
      where: {
        status: { in: ["RESOLVED", "CLOSED"] },
        csatSubmittedAt: null,
        resolvedAt: { gte: sevenDaysAgo, lte: oneDayAgo },
        requesterUserId: { not: null },
        deletedAt: null,
      },
      select: { tenantId: true },
      distinct: ["tenantId"],
    });
    return rows.map((r) => r.tenantId);
  });

  let remindersSent = 0;
  for (const tenantId of tenantIds) {
    const count = await withTenantContext(tenantId, async (tx) => {
      const tickets = await tx.ticket.findMany({
        where: {
          tenantId,
          status: { in: ["RESOLVED", "CLOSED"] },
          csatSubmittedAt: null,
          resolvedAt: { gte: sevenDaysAgo, lte: oneDayAgo },
          requesterUserId: { not: null },
          deletedAt: null,
        },
        select: { id: true, ticketNumber: true, title: true, requesterUserId: true },
        take: 100,
      });
      let sent = 0;
      for (const t of tickets) {
        if (!t.requesterUserId) continue;
        const already = await tx.notification.findFirst({
          where: {
            tenantId,
            userId: t.requesterUserId,
            category: "CSAT_REMINDER",
            title: { contains: t.ticketNumber },
          },
          select: { id: true },
        });
        if (already) continue;
        await tx.notification.create({
          data: {
            tenantId,
            userId: t.requesterUserId,
            category: "CSAT_REMINDER",
            title: `Rate your experience for ${t.ticketNumber}`,
            body: `Your ticket "${t.title}" has been resolved. Please share your feedback.`,
            channel: "IN_APP",
          },
        });
        sent++;
      }
      return sent;
    });
    remindersSent += count;
  }
  return remindersSent;
}

async function runSecurityPatrolAndSosSweep() {
  const now = new Date();
  const patrolCutoff = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  const sosCutoff = new Date(now.getTime() - 5 * 60 * 1000);

  const tenantIds = await withPlatformContext(async (tx) => {
    const [patrolTenants, sosTenants] = await Promise.all([
      tx.patrolExecution.findMany({
        where: { status: "IN_PROGRESS", startedAt: { lte: patrolCutoff } },
        select: { tenantId: true },
        distinct: ["tenantId"],
      }),
      tx.emergencyAlert.findMany({
        where: { status: "TRIGGERED", createdAt: { lte: sosCutoff }, escalationLevel: 0 },
        select: { tenantId: true },
        distinct: ["tenantId"],
      }),
    ]);
    return Array.from(new Set([...patrolTenants.map((r) => r.tenantId), ...sosTenants.map((r) => r.tenantId)]));
  });

  let latePatrols = 0;
  let escalatedSos = 0;
  for (const tenantId of tenantIds) {
    const res = await withTenantContext(tenantId, async (tx) => {
      const patrols = await tx.patrolExecution.updateMany({
        where: { tenantId, status: "IN_PROGRESS", startedAt: { lte: patrolCutoff } },
        data: { status: "LATE" },
      });
      const sos = await tx.emergencyAlert.updateMany({
        where: { tenantId, status: "TRIGGERED", createdAt: { lte: sosCutoff }, escalationLevel: 0 },
        data: { escalationLevel: 1, escalatedAt: now },
      });
      return { late: patrols.count, sos: sos.count };
    });
    latePatrols += res.late;
    escalatedSos += res.sos;
  }
  return { latePatrols, escalatedSos };
}

async function runOccupancyExpirySweep() {
  const now = new Date();
  const tenantIds = await withPlatformContext(async (tx) => {
    const [tRows, oRows, rRows] = await Promise.all([
      tx.tenancy.findMany({
        where: { status: "ACTIVE", endDate: { lte: now }, deletedAt: null },
        select: { tenantId: true },
        distinct: ["tenantId"],
      }),
      tx.occupancy.findMany({
        where: { status: "ACTIVE", moveOutDate: { lte: now }, deletedAt: null },
        select: { tenantId: true },
        distinct: ["tenantId"],
      }),
      tx.ownerRepresentative.findMany({
        where: { isActive: true, validTo: { lte: now } },
        select: { tenantId: true },
        distinct: ["tenantId"],
      }),
    ]);
    return Array.from(new Set([...tRows, ...oRows, ...rRows].map((r) => r.tenantId)));
  });

  let expiredTenancies = 0;
  let endedOccupancies = 0;
  let expiredReps = 0;
  for (const tenantId of tenantIds) {
    const res = await withTenantContext(tenantId, async (tx) => {
      const t = await tx.tenancy.updateMany({
        where: { tenantId, status: "ACTIVE", endDate: { lte: now }, deletedAt: null },
        data: { status: "EXPIRED" },
      });
      const o = await tx.occupancy.updateMany({
        where: { tenantId, status: "ACTIVE", moveOutDate: { lte: now }, deletedAt: null },
        data: { status: "ENDED" },
      });
      const r = await tx.ownerRepresentative.updateMany({
        where: { tenantId, isActive: true, validTo: { lte: now } },
        data: { isActive: false },
      });
      return { t: t.count, o: o.count, r: r.count };
    });
    expiredTenancies += res.t;
    endedOccupancies += res.o;
    expiredReps += res.r;
  }
  return { expiredTenancies, endedOccupancies, expiredReps };
}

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

  const workforceQueue = new Queue("facility360-workforce-daily", { connection: redisConnection });
  await workforceQueue.upsertJobScheduler(
    "workforce-daily-1h",
    { every: 60 * 60 * 1000 },
    { name: "workforce-daily-sweep" }
  );
  const workforceWorker = new Worker(
    "facility360-workforce-daily",
    async () => {
      const res = await runWorkforceDailySweep();
      console.log(`[workers] Workforce sweep: ${res.hkTasks} HK tasks, ${res.endedDeployments} ended deployments`);
    },
    { connection: redisConnection }
  );

  const procurementQueue = new Queue("facility360-procurement-alerts", { connection: redisConnection });
  await procurementQueue.upsertJobScheduler(
    "procurement-alerts-1h",
    { every: 60 * 60 * 1000 },
    { name: "procurement-expiry-and-reorder-sweep" }
  );
  const procurementWorker = new Worker(
    "facility360-procurement-alerts",
    async () => {
      const tenants = await withPlatformContext((tx) =>
        tx.organisation.findMany({ where: { status: "APPROVED" }, select: { id: true } })
      );
      let expiredBatches = 0;
      for (const t of tenants) {
        const res = await withTenantContext(t.id, (tx) =>
          tx.inventoryBatch.updateMany({
            where: { tenantId: t.id, status: "AVAILABLE", expiryDate: { lt: new Date() } },
            data: { status: "EXPIRED" },
          })
        );
        expiredBatches += res.count;
      }
      console.log(`[workers] Procurement sweep marked ${expiredBatches} expired batches`);
    },
    { connection: redisConnection }
  );
  void procurementWorker;

  const assetQueue = new Queue("facility360-asset-expiry", { connection: redisConnection });
  await assetQueue.upsertJobScheduler(
    "asset-expiry-6h",
    { every: 6 * 60 * 60 * 1000 },
    { name: "asset-expiry-sweep" }
  );
  const assetWorker = new Worker(
    "facility360-asset-expiry",
    async () => {
      const res = await runAssetExpirySweep();
      console.log(`[workers] Asset sweep: ${res.warrantiesExpiring} warranties expiring, ${res.calibrationsDue} calibrations overdue`);
    },
    { connection: redisConnection }
  );

  const slaQueue = new Queue("facility360-sla-monitor", { connection: redisConnection });
  await slaQueue.upsertJobScheduler(
    "sla-monitor-5m",
    { every: 5 * 60 * 1000 },
    { name: "sla-monitor-sweep" }
  );
  const slaWorker = new Worker(
    "facility360-sla-monitor",
    async () => {
      const res = await runSlaMonitorSweep();
      console.log(
        `[workers] SLA sweep: ${res.atRiskCount} at-risk, ${res.breachedCount} breached, ${res.escalatedCount} escalated`
      );
    },
    { connection: redisConnection }
  );

  const csatQueue = new Queue("facility360-csat-reminder", { connection: redisConnection });
  await csatQueue.upsertJobScheduler(
    "csat-reminder-6h",
    { every: 6 * 60 * 60 * 1000 },
    { name: "csat-reminder-sweep" }
  );
  const csatWorker = new Worker(
    "facility360-csat-reminder",
    async () => {
      const count = await runCsatReminderSweep();
      console.log(`[workers] CSAT reminder sweep sent ${count} reminders`);
    },
    { connection: redisConnection }
  );

  const patrolSosQueue = new Queue("facility360-security-patrol-sos", { connection: redisConnection });
  await patrolSosQueue.upsertJobScheduler(
    "security-patrol-sos-5m",
    { every: 5 * 60 * 1000 },
    { name: "security-patrol-sos-sweep" }
  );
  const patrolSosWorker = new Worker(
    "facility360-security-patrol-sos",
    async () => {
      const res = await runSecurityPatrolAndSosSweep();
      console.log(`[workers] Security patrol/SOS sweep: ${res.latePatrols} late patrols, ${res.escalatedSos} escalated SOS`);
    },
    { connection: redisConnection }
  );

  const occupancyExpiryQueue = new Queue("facility360-occupancy-expiry", { connection: redisConnection });
  await occupancyExpiryQueue.upsertJobScheduler(
    "occupancy-expiry-6h",
    { every: 6 * 60 * 60 * 1000 },
    { name: "occupancy-expiry-sweep" }
  );
  const occupancyExpiryWorker = new Worker(
    "facility360-occupancy-expiry",
    async () => {
      const res = await runOccupancyExpirySweep();
      console.log(
        `[workers] Occupancy sweep: ${res.expiredTenancies} expired tenancies, ${res.endedOccupancies} ended occupancies, ${res.expiredReps} expired reps`
      );
    },
    { connection: redisConnection }
  );

  // Phase 17: Document/Contract Expiry & Webhook Retry Sweep
  const docContractExpiryQueue = new Queue("facility360-doc-contract-expiry", { connection: redisConnection });
  await docContractExpiryQueue.upsertJobScheduler(
    "doc-contract-expiry-6h",
    { every: 6 * 60 * 60 * 1000 },
    { name: "doc-contract-expiry-sweep" }
  );
  const docContractExpiryWorker = new Worker(
    "facility360-doc-contract-expiry",
    async () => {
      const now = new Date();
      const [expDocs, expContracts] = await withPlatformContext(async (tx) => {
        const docsRes = await tx.documentRecord.updateMany({
          where: { expiryDate: { lt: now }, status: { in: ["ACTIVE", "APPROVED", "VERIFIED"] } },
          data: { status: "EXPIRED" },
        });
        const ctrRes = await tx.contractLifecycle.updateMany({
          where: { expiryDate: { lt: now }, status: "ACTIVE" },
          data: { status: "EXPIRED" },
        });
        return [docsRes.count, ctrRes.count];
      });
      console.log(`[workers] Phase 17 expiry sweep: ${expDocs} expired docs, ${expContracts} expired contracts`);
    },
    { connection: redisConnection }
  );

  // Phase 18: Scheduled Report Due Sweep
  const intelligenceScheduleQueue = new Queue("facility360-intelligence-schedules", { connection: redisConnection });
  await intelligenceScheduleQueue.upsertJobScheduler(
    "intelligence-schedule-6h",
    { every: 6 * 60 * 60 * 1000 },
    { name: "intelligence-schedule-sweep" }
  );
  const intelligenceScheduleWorker = new Worker(
    "facility360-intelligence-schedules",
    async () => {
      const dueCount = await withPlatformContext((tx) =>
        tx.reportSchedule.count({ where: { isActive: true, nextExecutionAt: { lte: new Date() } } })
      );
      console.log(`[workers] Phase 18 scheduled reports due: ${dueCount}`);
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
    await workforceWorker.close();
    await workforceQueue.close();
    await assetWorker.close();
    await assetQueue.close();
    await slaWorker.close();
    await slaQueue.close();
    await csatWorker.close();
    await csatQueue.close();
    await patrolSosWorker.close();
    await patrolSosQueue.close();
    await occupancyExpiryWorker.close();
    await occupancyExpiryQueue.close();
    await docContractExpiryWorker.close();
    await docContractExpiryQueue.close();
    await intelligenceScheduleWorker.close();
    await intelligenceScheduleQueue.close();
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
