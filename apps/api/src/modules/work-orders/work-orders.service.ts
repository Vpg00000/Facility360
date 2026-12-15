import crypto from "crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  ComplaintPriority,
  ComplaintStatus,
  PmFrequency,
  Prisma,
  WorkOrderStatus,
  WorkOrderType,
} from "@facility360/database";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
import {
  CreatePmScheduleInput,
  CreateWorkOrderInput,
  UpdateWorkOrderInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { AuthorizationService } from "../auth/authorization.service";

function advanceDate(from: Date, frequency: PmFrequency): Date {
  const next = new Date(from);
  switch (frequency) {
    case "DAILY":
      next.setUTCDate(next.getUTCDate() + 1);
      break;
    case "WEEKLY":
      next.setUTCDate(next.getUTCDate() + 7);
      break;
    case "MONTHLY":
      next.setUTCMonth(next.getUTCMonth() + 1);
      break;
    case "QUARTERLY":
      next.setUTCMonth(next.getUTCMonth() + 3);
      break;
    case "ANNUAL":
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      break;
  }
  return next;
}

@Injectable()
export class WorkOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() private readonly authorizationService?: AuthorizationService
  ) {}

  async listWorkOrders(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const canManageAll = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.WORK_ORDER_MANAGE,
      PERMISSIONS.WORK_ORDER_ASSIGN,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.workOrder.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(canManageAll ? {} : { assignedToId: ctx.userId }),
        },
        include: {
          property: { select: { id: true, name: true } },
          asset: { select: { id: true, name: true, qrToken: true } },
          complaint: { select: { id: true, ticketNumber: true } },
          assignedTo: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createWorkOrder(ctx: ServerAuthContext, input: CreateWorkOrderInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const woNumber = `WO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;

    const wo = await this.prisma.withTenant(tenantId, async (tx) => {
      const sla = await tx.slaPolicy.findUnique({
        where: {
          tenantId_targetType_priority: {
            tenantId,
            targetType: "WORK_ORDER",
            priority: input.priority as ComplaintPriority,
          },
        },
      });
      const slaMinutes = sla?.resolutionMinutes ?? 1440;

      if (input.complaintId) {
        await tx.complaint.updateMany({
          where: {
            id: input.complaintId,
            tenantId,
            status: { in: [ComplaintStatus.OPEN, ComplaintStatus.ACKNOWLEDGED] },
          },
          data: {
            status: ComplaintStatus.IN_PROGRESS,
            ...(input.assignedToId ? { assignedToId: input.assignedToId } : {}),
          },
        });
      }

      return tx.workOrder.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          complaintId: input.complaintId ?? null,
          assetId: input.assetId ?? null,
          assignedToId: input.assignedToId ?? null,
          woNumber,
          title: input.title,
          description: input.description,
          type: input.type as WorkOrderType,
          priority: input.priority as ComplaintPriority,
          status: input.assignedToId ? WorkOrderStatus.ASSIGNED : WorkOrderStatus.OPEN,
          checklistJson: (input.checklist ?? []) as unknown as Prisma.InputJsonValue,
          slaDueAt: new Date(Date.now() + slaMinutes * 60000),
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "WORK_ORDER_CREATED",
      entityType: "WorkOrder",
      entityId: wo.id,
      metadata: { woNumber: wo.woNumber, type: wo.type },
    });

    return wo;
  }

  async updateWorkOrder(
    ctx: ServerAuthContext,
    id: string,
    input: UpdateWorkOrderInput
  ) {
    const tenantId = requireTenantId(ctx);
    const nextStatus = input.status as WorkOrderStatus;

    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const wo = await tx.workOrder.findFirst({
        where: { id, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!wo) {
        throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
      }

      const isManager = hasAnyPermission(ctx.permissions, [
        PERMISSIONS.WORK_ORDER_MANAGE,
        PERMISSIONS.WORK_ORDER_ASSIGN,
      ]);

      if (!isManager) {
        if (wo.assignedToId !== ctx.userId) {
          throw new ForbiddenException({
            code: "WO_ACCESS_DENIED",
            message: "You can only update work orders assigned to you",
          });
        }
        if (input.assignedToId && input.assignedToId !== wo.assignedToId) {
          throw new ForbiddenException({
            code: "WO_REASSIGN_DENIED",
            message: "Only managers or supervisors can reassign work orders",
          });
        }
        if (nextStatus === WorkOrderStatus.COMPLETED || nextStatus === WorkOrderStatus.CANCELLED) {
          throw new ForbiddenException({
            code: "SUPERVISOR_VERIFY_REQUIRED",
            message: "Supervisor verification is required to complete or cancel a work order",
          });
        }
      }

      if (nextStatus === WorkOrderStatus.COMPLETED && this.authorizationService) {
        await this.authorizationService.checkApprovalAuthority(ctx, {
          module: "WORK_ORDER",
          action: "APPROVE",
          amountInr: input.materialCostInr ?? (wo.materialCostInr ? Number(wo.materialCostInr) : 0),
          creatorUserId: wo.assignedToId,
          propertyId: wo.propertyId,
        });
      }

      // Enforced status machine — no arbitrary jumps (e.g. OPEN→COMPLETED,
      // COMPLETED→OPEN). Terminal states cannot be reopened.
      const WO_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
        [WorkOrderStatus.OPEN]: [WorkOrderStatus.ASSIGNED, WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
        [WorkOrderStatus.ASSIGNED]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.OPEN, WorkOrderStatus.CANCELLED],
        [WorkOrderStatus.IN_PROGRESS]: [WorkOrderStatus.PENDING_VERIFICATION, WorkOrderStatus.CANCELLED],
        [WorkOrderStatus.PENDING_VERIFICATION]: [WorkOrderStatus.COMPLETED, WorkOrderStatus.IN_PROGRESS],
        [WorkOrderStatus.COMPLETED]: [],
        [WorkOrderStatus.CANCELLED]: [],
      };
      if (nextStatus !== wo.status && !(WO_TRANSITIONS[wo.status] ?? []).includes(nextStatus)) {
        throw new BadRequestException({
          code: "INVALID_WO_TRANSITION",
          message: `Cannot move work order from ${wo.status} to ${nextStatus}`,
        });
      }

      // Submitting for verification / completing requires technician notes.
      if (
        (nextStatus === WorkOrderStatus.PENDING_VERIFICATION || nextStatus === WorkOrderStatus.COMPLETED) &&
        !input.completionNotes?.trim()
      ) {
        throw new BadRequestException({
          code: "WO_COMPLETION_NOTES_REQUIRED",
          message: "Completion notes are required when submitting or completing a work order",
        });
      }

      const result = await tx.workOrder.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(isManager && input.assignedToId ? { assignedToId: input.assignedToId } : {}),
          ...(input.checklist ? { checklistJson: input.checklist as unknown as Prisma.InputJsonValue } : {}),
          ...(input.labourMinutes !== undefined ? { labourMinutes: input.labourMinutes } : {}),
          ...(input.materialCostInr !== undefined ? { materialCostInr: input.materialCostInr } : {}),
          ...(input.completionNotes ? { completionNotes: input.completionNotes } : {}),
          ...(nextStatus === WorkOrderStatus.IN_PROGRESS && !wo.startedAt ? { startedAt: new Date() } : {}),
          ...(nextStatus === WorkOrderStatus.COMPLETED
            ? { completedAt: new Date(), verifiedById: ctx.userId }
            : {}),
        },
      });

      if (nextStatus === WorkOrderStatus.COMPLETED && wo.complaintId) {
        await tx.complaint.updateMany({
          where: { id: wo.complaintId, tenantId, status: { not: ComplaintStatus.CLOSED } },
          data: {
            status: ComplaintStatus.RESOLVED,
            resolvedAt: new Date(),
            resolutionNotes: input.completionNotes ?? "Completed via Work Order " + wo.woNumber,
          },
        });
      }

      return result;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: `WORK_ORDER_${nextStatus}`,
      entityType: "WorkOrder",
      entityId: updated.id,
    });

    return updated;
  }

  // ---- PREVENTIVE MAINTENANCE ----
  async listPmSchedules(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenanceSchedule.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          asset: { select: { id: true, name: true, qrToken: true } },
          property: { select: { id: true, name: true } },
        },
        orderBy: { nextDueAt: "asc" },
      })
    );
  }

  async createPmSchedule(ctx: ServerAuthContext, input: CreatePmScheduleInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const asset = await tx.asset.findFirst({
        where: { id: input.assetId, tenantId, propertyId: input.propertyId },
      });
      if (!asset) {
        throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found in property" });
      }
      return tx.maintenanceSchedule.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          assetId: input.assetId,
          title: input.title,
          frequency: input.frequency as PmFrequency,
          checklistTemplateJson: input.checklistTemplate as unknown as Prisma.InputJsonValue,
          nextDueAt: new Date(input.nextDueAt),
        },
      });
    });
  }

  async generateDuePmWorkOrders(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const now = new Date();

    return this.prisma.withTenant(tenantId, async (tx) => {
      const dueSchedules = await tx.maintenanceSchedule.findMany({
        where: {
          tenantId,
          isActive: true,
          nextDueAt: { lte: now },
          ...propertyScopeWhere(ctx),
        },
        include: { asset: true },
      });

      const generated = [];
      for (const sched of dueSchedules) {
        const woNumber = `PM-${now.toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
          .randomBytes(2)
          .toString("hex")
          .toUpperCase()}`;
        const steps = Array.isArray(sched.checklistTemplateJson)
          ? (sched.checklistTemplateJson as string[]).map((step) => ({ step, done: false }))
          : [];

        const wo = await tx.workOrder.create({
          data: {
            tenantId,
            propertyId: sched.propertyId,
            assetId: sched.assetId,
            pmScheduleId: sched.id,
            woNumber,
            title: `[PM] ${sched.title} — ${sched.asset.name}`,
            description: `Preventive maintenance generated from schedule (${sched.frequency})`,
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

        generated.push(wo);
      }

      return { generatedCount: generated.length, workOrders: generated };
    });
  }
}
