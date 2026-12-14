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

async function bootstrap() {
  const pmQueue = new Queue("facility360-pm-sweep", { connection: redisConnection });
  await pmQueue.upsertJobScheduler("pm-sweep-15m", { every: 15 * 60 * 1000 }, { name: "sweep" });

  const worker = new Worker(
    "facility360-pm-sweep",
    async () => {
      const count = await runPmSweep();
      console.log(`[workers] PM sweep generated ${count} work orders`);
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
    await worker.close();
    await pmQueue.close();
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
