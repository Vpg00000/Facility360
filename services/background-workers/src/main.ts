import http from "http";
import crypto from "crypto";
import { Worker, Queue } from "bullmq";
import {
  ComplaintPriority,
  PmFrequency,
  Prisma,
  WorkOrderStatus,
  WorkOrderType,
  withPlatformContext,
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
  return withPlatformContext(async (tx) => {
    const due = await tx.maintenanceSchedule.findMany({
      where: { isActive: true, nextDueAt: { lte: now } },
      include: { asset: true },
    });
    for (const sched of due) {
      const woNumber = `PM-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
        .randomBytes(2)
        .toString("hex")
        .toUpperCase()}`;
      const steps = Array.isArray(sched.checklistTemplateJson)
        ? (sched.checklistTemplateJson as string[]).map((step) => ({ step, done: false }))
        : [];
      await tx.workOrder.create({
        data: {
          tenantId: sched.tenantId,
          propertyId: sched.propertyId,
          assetId: sched.assetId,
          pmScheduleId: sched.id,
          woNumber,
          title: `[PM] ${sched.title} — ${sched.asset.name}`,
          description: `Scheduled ${sched.frequency} preventive maintenance`,
          type: WorkOrderType.PREVENTIVE,
          priority: ComplaintPriority.MEDIUM,
          status: WorkOrderStatus.OPEN,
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
    }
    return due.length;
  });
}

// ---------------------------------------------------------------------------
// Birthday & Anniversary Worker
// Runs daily at 01:30 UTC (07:00 IST) and creates system feed posts
// for users who have opted in and given consent.
// ---------------------------------------------------------------------------

async function runBirthdaySweep() {
  const today = new Date();
  const mm = String(today.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(today.getUTCDate()).padStart(2, "0");

  return withPlatformContext(async (tx) => {
    // Cast to any because Prisma client needs regeneration after schema migration.
    // These fields exist in the new migration; types will resolve after `prisma generate`.
    const txAny = tx as any;

    // Fetch profiles with DOB that have opted in and given consent
    const profiles = await txAny.userProfile.findMany({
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

    let created = 0;

    for (const profile of profiles as any[]) {
      if (!profile.dateOfBirth) continue;

      const dob = new Date(profile.dateOfBirth);
      const dobMm = String(dob.getUTCMonth() + 1).padStart(2, "0");
      const dobDd = String(dob.getUTCDate()).padStart(2, "0");

      if (dobMm !== mm || dobDd !== dd) continue;

      for (const membership of profile.user.memberships as any[]) {
        const tenantId = membership.tenantId;

        const occupancies = await txAny.propertyOccupancy.findMany({
          where: { userId: profile.userId, tenantId, isActive: true },
          select: { propertyId: true },
        });

        for (const occ of occupancies as any[]) {
          const settings = await txAny.propertyFeedSettings.findUnique({
            where: {
              tenantId_propertyId: { tenantId, propertyId: occ.propertyId },
            },
          });
          if (settings && !settings.birthdayPostsEnabled) continue;

          // Idempotent — don't create duplicate posts for today
          const existing = await txAny.communityFeedPost.findFirst({
            where: {
              tenantId,
              propertyId: occ.propertyId,
              authorId: profile.userId,
              postType: "BIRTHDAY",
              createdAt: {
                gte: new Date(`${today.getUTCFullYear()}-${mm}-${dd}T00:00:00Z`),
                lt: new Date(`${today.getUTCFullYear()}-${mm}-${dd}T23:59:59Z`),
              },
            },
          });
          if (existing) continue;

          await txAny.communityFeedPost.create({
            data: {
              tenantId,
              propertyId: occ.propertyId,
              authorId: profile.userId,
              postType: "BIRTHDAY",
              visibility: "PROPERTY",
              status: "PUBLISHED",
              content: `🎂 Wishing ${profile.fullName} a very Happy Birthday! 🥳`,
              mediaKeys: [],
              thumbnailKeys: [],
              allowComments: true,
              allowReactions: true,
            },
          });

          const propertyMembers = await txAny.propertyOccupancy.findMany({
            where: { tenantId, propertyId: occ.propertyId, isActive: true },
            select: { userId: true },
          });

          for (const member of (propertyMembers as any[]).slice(0, 200)) {
            if (member.userId === profile.userId) continue;
            await txAny.notification.create({
              data: {
                tenantId,
                userId: member.userId,
                channel: "IN_APP",
                category: "EVENT",
                title: `🎂 Happy Birthday, ${profile.fullName}!`,
                body: `Today is ${profile.fullName}'s birthday. Wish them well!`,
                entityType: "community_feed_posts",
                dedupeKey: `bday_${profile.userId}_${tenantId}_${occ.propertyId}_${today.getUTCFullYear()}${mm}${dd}`,
                deliveryStatus: "DELIVERED",
              },
            }).catch(() => {});
          }

          created++;
        }
      }
    }

    return created;
  });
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

  // Kubernetes readiness/liveness HTTP probe on port 4200
  const healthServer = http.createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", service: "facility360-workers" }));
  });
  healthServer.listen(Number(process.env.WORKERS_PORT ?? 4200));

  const shutdown = async () => {
    await pmWorker.close();
    await pmQueue.close();
    await birthdayWorker.close();
    await birthdayQueue.close();
    await lifecycleWorker.close();
    await lifecycleQueue.close();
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
