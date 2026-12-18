import crypto from "crypto";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { HousekeepingStatus, Prisma } from "@facility360/database";
import {
  CreateHousekeepingZoneInput,
  SubmitHousekeepingLogInput,
  VerifyHousekeepingLogInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";

@Injectable()
export class HousekeepingService {
  constructor(private readonly prisma: PrismaService) {}

  async listZones(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.housekeepingZone.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          property: { select: { id: true, name: true } },
          logs: { take: 5, orderBy: { completedAt: "desc" } },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async createZone(ctx: ServerAuthContext, input: CreateHousekeepingZoneInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const qrToken = `F360-HK-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.housekeepingZone.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          name: input.name,
          floorLabel: input.floorLabel,
          frequency: input.frequency,
          checklistTemplateJson: input.checklistTemplate as unknown as Prisma.InputJsonValue,
          qrToken,
        },
      })
    );
  }

  async submitLog(ctx: ServerAuthContext, input: SubmitHousekeepingLogInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const zone = await tx.housekeepingZone.findFirst({
        where: { id: input.zoneId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!zone) {
        throw new NotFoundException({ code: "ZONE_NOT_FOUND", message: "Housekeeping zone not found" });
      }

      // Every checklist template task must be reported; incomplete work is
      // recorded as PENDING for supervisor follow-up, never as COMPLETED.
      const template = Array.isArray(zone.checklistTemplateJson)
        ? (zone.checklistTemplateJson as unknown as string[])
        : [];
      const answered = new Set(input.checklistResults.map((r) => r.task));
      const missing = template.filter((t) => !answered.has(t));
      if (missing.length > 0) {
        throw new BadRequestException({
          code: "HK_CHECKLIST_INCOMPLETE",
          message: `Checklist missing ${missing.length} required item(s): ${missing.slice(0, 5).join(", ")}`,
        });
      }
      const allDone = input.checklistResults.every((r) => r.completed);

      return tx.housekeepingLog.create({
        data: {
          tenantId,
          zoneId: zone.id,
          staffId: ctx.userId,
          checklistResultsJson: input.checklistResults as unknown as Prisma.InputJsonValue,
          status: allDone ? HousekeepingStatus.COMPLETED : HousekeepingStatus.PENDING,
        },
      });
    });
  }

  async verifyLog(
    ctx: ServerAuthContext,
    logId: string,
    input: VerifyHousekeepingLogInput
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const log = await tx.housekeepingLog.findFirst({
        where: { id: logId, tenantId },
        include: { zone: true },
      });
      if (!log) {
        throw new NotFoundException({ code: "HK_LOG_NOT_FOUND", message: "Housekeeping log not found" });
      }
      assertPropertyAccess(ctx, log.zone.propertyId);

      if (log.status !== HousekeepingStatus.COMPLETED) {
        throw new ConflictException({
          code: "HK_LOG_NOT_COMPLETED",
          message: `Only COMPLETED housekeeping logs can be verified (current status: ${log.status}).`,
        });
      }
      if (log.staffId === ctx.userId) {
        throw new ForbiddenException({
          code: "HK_SELF_VERIFICATION_DENIED",
          message: "Staff members cannot verify their own housekeeping logs.",
        });
      }

      return tx.housekeepingLog.update({
        where: { id: logId },
        data: {
          status: HousekeepingStatus.VERIFIED,
          qualityScore: input.qualityScore,
          notes: input.notes ?? null,
          supervisorId: ctx.userId,
          verifiedAt: new Date(),
        },
      });
    });
  }

  async generateTasksForDate(ctx: ServerAuthContext, propertyId: string, scheduledDateIso: string) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);
    const scheduledDate = new Date(scheduledDateIso.slice(0, 10) + "T00:00:00.000Z");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const zones = await tx.housekeepingZone.findMany({ where: { tenantId, propertyId } });
      const created = [];
      for (const z of zones) {
        const existing = await tx.housekeepingTask.findUnique({
          where: { tenantId_zoneId_scheduledDate: { tenantId, zoneId: z.id, scheduledDate } },
        });
        if (!existing) {
          created.push(
            await tx.housekeepingTask.create({
              data: {
                tenantId,
                zoneId: z.id,
                propertyId,
                scheduledDate,
                status: "SCHEDULED",
              },
            })
          );
        }
      }
      return { generatedCount: created.length, tasks: created };
    });
  }

  async listTasks(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.housekeepingTask.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        orderBy: [{ scheduledDate: "desc" }, { createdAt: "desc" }],
        take: 100,
      })
    );
  }

  async submitTaskForInspection(
    ctx: ServerAuthContext,
    taskId: string,
    checklistResults: Array<{ task: string; completed: boolean; notes?: string }>
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const task = await tx.housekeepingTask.findFirst({
        where: { id: taskId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!task) throw new NotFoundException({ code: "HK_TASK_NOT_FOUND", message: "Housekeeping task not found" });
      if (!["SCHEDULED", "IN_PROGRESS", "REWORK_REQUIRED", "REJECTED"].includes(task.status)) {
        throw new ConflictException({
          code: "HK_TASK_INVALID_STATE",
          message: `Cannot submit task from status ${task.status}`,
        });
      }
      return tx.housekeepingTask.update({
        where: { id: taskId },
        data: {
          assignedToId: task.assignedToId ?? ctx.userId,
          checklistResultsJson: checklistResults as unknown as Prisma.InputJsonValue,
          status: "SUBMITTED_FOR_INSPECTION",
        },
      });
    });
  }

  async inspectTask(
    ctx: ServerAuthContext,
    taskId: string,
    input: { decision: "APPROVED" | "REJECTED" | "REWORK_REQUIRED"; qualityScore?: number; rejectionReason?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const task = await tx.housekeepingTask.findFirst({
        where: { id: taskId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!task) throw new NotFoundException({ code: "HK_TASK_NOT_FOUND", message: "Housekeeping task not found" });
      if (task.status !== "SUBMITTED_FOR_INSPECTION") {
        throw new ConflictException({
          code: "HK_TASK_NOT_SUBMITTED",
          message: `Only SUBMITTED_FOR_INSPECTION tasks can be inspected (current: ${task.status})`,
        });
      }
      if (task.assignedToId === ctx.userId) {
        throw new ForbiddenException({
          code: "HK_SELF_INSPECTION_DENIED",
          message: "Assigned staff cannot inspect their own housekeeping task",
        });
      }
      if ((input.decision === "REJECTED" || input.decision === "REWORK_REQUIRED") && !input.rejectionReason?.trim()) {
        throw new BadRequestException({
          code: "REJECTION_REASON_REQUIRED",
          message: "A rejection or rework reason is required",
        });
      }

      return tx.housekeepingTask.update({
        where: { id: taskId },
        data: {
          status: input.decision,
          qualityScore: input.qualityScore ?? null,
          rejectionReason: input.rejectionReason?.trim() ?? null,
          inspectedById: ctx.userId,
          inspectedAt: new Date(),
        },
      });
    });
  }
}
