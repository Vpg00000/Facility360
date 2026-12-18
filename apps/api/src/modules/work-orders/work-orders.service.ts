import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  ComplaintPriority,
  ComplaintStatus,
  DispatchStatus,
  DowntimeCategory,
  FailureCategory,
  MaintenanceCategory,
  MaintenanceImpact,
  MaintenanceMeter,
  MaintenancePlan,
  MaintenanceOccurrence,
  MaintenancePriority,
  MaintenanceSeverity,
  MaintenanceTeam,
  MaintenanceTeamType,
  MaintenanceUrgency,
  MaintenanceVerification,
  MaintenanceVerificationStatus,
  MeterReading,
  MeterReadingSource,
  MeterType,
  MaterialRequestStatus,
  PmFrequency,
  Prisma,
  SafetyPermit,
  SafetyPermitType,
  TechnicianProfile,
  TechnicianSkillLevel,
  WorkOrderDispatch,
  WorkOrderLabour,
  WorkOrderMaterial,
  WorkOrderStatus,
  WorkOrderType,
  WorkPermitStatus,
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
import { NotificationsService } from "../notifications/notifications.service";
import { RealtimePublisher } from "../../common/realtime.publisher";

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

const WO_TRANSITIONS: Record<WorkOrderStatus, WorkOrderStatus[]> = {
  [WorkOrderStatus.DRAFT]: [WorkOrderStatus.SUBMITTED, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.SUBMITTED]: [WorkOrderStatus.PENDING_APPROVAL, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.PENDING_APPROVAL]: [WorkOrderStatus.APPROVED, WorkOrderStatus.REJECTED, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.APPROVED]: [WorkOrderStatus.PLANNED, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.REJECTED]: [WorkOrderStatus.DRAFT, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.PLANNED]: [WorkOrderStatus.READY_FOR_DISPATCH, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.READY_FOR_DISPATCH]: [WorkOrderStatus.ASSIGNED, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.ASSIGNED]: [WorkOrderStatus.ACCEPTED, WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.ON_HOLD, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.ACCEPTED]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.ON_HOLD, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.IN_PROGRESS]: [WorkOrderStatus.ON_HOLD, WorkOrderStatus.WAITING_FOR_PARTS, WorkOrderStatus.WAITING_FOR_VENDOR, WorkOrderStatus.WAITING_FOR_ACCESS, WorkOrderStatus.PENDING_VERIFICATION, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.ON_HOLD]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.WAITING_FOR_PARTS]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.WAITING_FOR_VENDOR]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.WAITING_FOR_ACCESS]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.WAITING_FOR_APPROVAL]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.COMPLETION_SUBMITTED]: [WorkOrderStatus.PENDING_VERIFICATION, WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.PENDING_VERIFICATION]: [WorkOrderStatus.VERIFIED, WorkOrderStatus.VERIFICATION_REJECTED, WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.VERIFICATION_REJECTED]: [WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.VERIFIED]: [WorkOrderStatus.COMPLETED, WorkOrderStatus.CANCELLED],
  [WorkOrderStatus.COMPLETED]: [WorkOrderStatus.CLOSED],
  [WorkOrderStatus.CLOSED]: [],
  [WorkOrderStatus.CANCELLED]: [],
};

export type WorkOrderListItem = {
  id: string;
  woNumber: string;
  title: string;
  status: string;
  priority: string;
  type: string;
  assignedTo?: { id: string; fullName?: string };
  property?: { id: string; name: string };
  asset?: { id: string; name: string };
  slaDueAt?: Date;
  createdAt: Date;
};

const jsonOrDbNull = (v: unknown) =>
  v === undefined || v === null ? Prisma.DbNull : (v as Prisma.InputJsonValue);

// WorkOrder.priority uses MaintenancePriority; legacy complaint-scale inputs
// (LOW/MEDIUM/HIGH/URGENT) are mapped onto it.
const toMaintenancePriority = (p: string | undefined): MaintenancePriority => {
  switch (p) {
    case "LOW": return MaintenancePriority.LOW;
    case "MEDIUM":
    case "NORMAL": return MaintenancePriority.NORMAL;
    case "HIGH": return MaintenancePriority.HIGH;
    case "URGENT": return MaintenancePriority.URGENT;
    case "CRITICAL": return MaintenancePriority.CRITICAL;
    default: return MaintenancePriority.NORMAL;
  }
};

@Injectable()
export class WorkOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() private readonly authorizationService?: AuthorizationService,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly realtime?: RealtimePublisher
  ) {}

  // =========================================================================
  // WORK ORDER NUMBERING — DB-backed WO-YYYY-000001 sequence with year rollover
  // =========================================================================

  private async generateWoNumber(tenantId: string, tx: Prisma.TransactionClient): Promise<string> {
    const now = new Date();
    const year = now.getUTCFullYear();
    const prefix = `WO-${year}-`;

    const existing = await tx.workOrder.aggregate({
      where: {
        tenantId,
        woNumber: { startsWith: prefix },
      },
      _max: { woNumber: true },
    });

    let nextSeq = 1;
    const max = existing._max.woNumber;
    if (max) {
      const match = max.match(/-(\d+)$/);
      if (match) nextSeq = parseInt(match[1], 10) + 1;
    }

    return `${prefix}${String(nextSeq).padStart(6, "0")}`;
  }

  // =========================================================================
  // VALIDATION HELPERS
  // =========================================================================

  private assertAssetInTenantProperty(
    asset: { id: string; tenantId: string; propertyId: string } | null,
    tenantId: string,
    propertyId: string
  ): void {
    if (!asset) {
      throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found" });
    }
    if (asset.tenantId !== tenantId) {
      throw new ForbiddenException({ code: "ASSET_TENANT_MISMATCH", message: "Asset belongs to a different organisation" });
    }
    if (asset.propertyId !== propertyId) {
      throw new ForbiddenException({ code: "ASSET_PROPERTY_MISMATCH", message: "Asset does not belong to this property" });
    }
  }

  private assertComplaintInTenantProperty(
    complaint: { id: string; tenantId: string; propertyId: string; status: ComplaintStatus } | null,
    tenantId: string,
    propertyId: string,
    inputPropertyId: string
  ): void {
    if (!complaint) {
      throw new NotFoundException({ code: "COMPLAINT_NOT_FOUND", message: "Complaint not found" });
    }
    if (complaint.tenantId !== tenantId) {
      throw new ForbiddenException({ code: "COMPLAINT_TENANT_MISMATCH", message: "Complaint belongs to a different organisation" });
    }
    if (complaint.propertyId !== inputPropertyId) {
      throw new ForbiddenException({ code: "COMPLAINT_PROPERTY_MISMATCH", message: "Complaint does not belong to this property" });
    }
    if (complaint.status === ComplaintStatus.CLOSED) {
      throw new BadRequestException({ code: "COMPLAINT_CLOSED", message: "Cannot link a closed complaint" });
    }
  }

  // =========================================================================
  // LIST WORK ORDERS
  // =========================================================================

  async listWorkOrders(ctx: ServerAuthContext, propertyId?: string, filters?: {
    status?: WorkOrderStatus[];
    type?: WorkOrderType[];
    assignedToId?: string;
    teamId?: string;
    priority?: string;
    fromDate?: Date;
    toDate?: Date;
  }) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const canManageAll = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.WORK_ORDER_MANAGE,
      PERMISSIONS.WORK_ORDER_ASSIGN,
      PERMISSIONS.WORK_ORDER_APPROVE,
      PERMISSIONS.WORK_ORDER_CLOSE,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const where: Prisma.WorkOrderWhereInput = {
        tenantId,
        ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        ...(canManageAll ? {} : { assignedToId: ctx.userId }),
        ...(filters?.status ? { status: { in: filters.status } } : {}),
        ...(filters?.type ? { type: { in: filters.type } } : {}),
        ...(filters?.assignedToId ? { assignedToId: filters.assignedToId } : {}),
        ...(filters?.teamId ? { teamId: filters.teamId } : {}),
        ...(filters?.priority ? { priority: filters.priority as MaintenancePriority } : {}),
        ...(filters?.fromDate || filters?.toDate
          ? {
              createdAt: {
                ...(filters.fromDate ? { gte: filters.fromDate } : {}),
                ...(filters.toDate ? { lte: filters.toDate } : {}),
              },
            }
          : {}),
      };

      const [items, total] = await Promise.all([
        tx.workOrder.findMany({
          where,
          include: {
            property: { select: { id: true, name: true } },
            asset: { select: { id: true, name: true, qrToken: true } },
            complaint: { select: { id: true, ticketNumber: true } },
            assignedTo: { select: { id: true, profile: { select: { fullName: true } } } },
            team: { select: { id: true, name: true } },
            verification: { select: { id: true, status: true } },
          },
          orderBy: { createdAt: "desc" },
        }),
        tx.workOrder.count({ where }),
      ]);

      return { items, total };
    });
  }

  // =========================================================================
  // CREATE WORK ORDER
  // =========================================================================

  async createWorkOrder(ctx: ServerAuthContext, input: CreateWorkOrderInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const sla = await tx.slaPolicy.findUnique({
        where: {
          tenantId_targetType_priority: {
            tenantId,
            targetType: "WORK_ORDER",
            priority: input.priority as ComplaintPriority,
          },
        },
      });
      const slaMinutes = sla?.resolutionTargetMinutes ?? 1440;
      const slaDueAt = new Date(Date.now() + slaMinutes * 60000);

      // Validate asset belongs to same tenant/property
      if (input.assetId) {
        const asset = await tx.asset.findFirst({
          where: { id: input.assetId, tenantId, propertyId: input.propertyId },
        });
        this.assertAssetInTenantProperty(asset, tenantId, input.propertyId);
      }

      // Validate complaint belongs to same tenant/property and is open
      if (input.complaintId) {
        const complaint = await tx.complaint.findUnique({
          where: { id: input.complaintId },
        });
        this.assertComplaintInTenantProperty(complaint, tenantId, input.propertyId, input.propertyId);
      }

      const woNumber = await this.generateWoNumber(tenantId, tx);

      const wo = await tx.workOrder.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          complaintId: input.complaintId ?? null,
          assetId: input.assetId ?? null,
          assignedToId: input.assignedToId ?? null,
          teamId: (input as any).teamId ?? null,
          woNumber,
          title: input.title,
          description: input.description,
          type: input.type as WorkOrderType,
          category: (input as any).category as MaintenanceCategory | undefined,
          priority: toMaintenancePriority(input.priority),
          status: WorkOrderStatus.DRAFT,
          checklistJson: (input.checklist ?? []) as unknown as Prisma.InputJsonValue,
          slaDueAt,
          safetyPermitRequired: (input as any).safetyPermitRequired ?? false,
        },
        include: {
          property: { select: { id: true, name: true } },
          asset: { select: { id: true, name: true } },
          assignedTo: { select: { id: true, profile: { select: { fullName: true } } } },
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "WORK_ORDER_CREATED",
        entityType: "WorkOrder",
        entityId: wo.id,
        metadata: { woNumber: wo.woNumber, type: wo.type, propertyId: input.propertyId },
      });

      if (this.notificationsService) {
        void this.notificationsService.sendNotification(ctx, {
          channel: "IN_APP",
          category: "WORK_ORDER",
          title: `New Work Order: ${wo.woNumber}`,
          body: wo.title,
          entityType: "WorkOrder",
          entityId: wo.id,
          dedupeKey: `wo_created_${wo.id}`,
        }).catch(() => undefined);
      }

      return wo;
    });
  }

  // =========================================================================
  // UPDATE WORK ORDER — full state machine + completion evidence
  // =========================================================================

  async updateWorkOrder(
    ctx: ServerAuthContext,
    id: string,
    input: UpdateWorkOrderInput & {
      category?: MaintenanceCategory;
      severity?: MaintenanceSeverity;
      impact?: MaintenanceImpact;
      urgency?: MaintenanceUrgency;
      plannedStartAt?: string;
      plannedEndAt?: string;
      safetyPermitRequired?: boolean;
      safetyPermitId?: string;
      teamId?: string;
      completionEvidence?: { photos?: string[]; notes?: string };
    }
  ) {
    const tenantId = requireTenantId(ctx);
    const nextStatus = input.status as WorkOrderStatus | undefined;

    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const wo = await tx.workOrder.findFirst({
        where: { id, tenantId, ...propertyScopeWhere(ctx) },
        include: { verification: true, checklist: true, materials: true, labour: true },
      });
      if (!wo) {
        throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
      }

      const isManager = hasAnyPermission(ctx.permissions, [
        PERMISSIONS.WORK_ORDER_MANAGE,
        PERMISSIONS.WORK_ORDER_ASSIGN,
        PERMISSIONS.WORK_ORDER_APPROVE,
        PERMISSIONS.WORK_ORDER_CLOSE,
      ]);
      const isExecutor = hasAnyPermission(ctx.permissions, [PERMISSIONS.WORK_ORDER_EXECUTE]);

      if (!isManager && !isExecutor) {
        throw new ForbiddenException({
          code: "WO_ACCESS_DENIED",
          message: "You are not permitted to update this work order",
        });
      }

      if (!isManager && wo.assignedToId !== ctx.userId) {
        throw new ForbiddenException({
          code: "WO_ACCESS_DENIED",
          message: "You can only update work orders assigned to you",
        });
      }

      if (!isManager && input.assignedToId && input.assignedToId !== wo.assignedToId) {
        throw new ForbiddenException({
          code: "WO_REASSIGN_DENIED",
          message: "Only managers or supervisors can reassign work orders",
        });
      }
      if (!isManager && input.teamId !== undefined && input.teamId !== wo.teamId) {
        throw new ForbiddenException({
          code: "WO_REASSIGN_DENIED",
          message: "Only managers or supervisors can reassign work order teams",
        });
      }

      // Status transition validation
      if (nextStatus && nextStatus !== wo.status) {
        const allowed = WO_TRANSITIONS[wo.status] ?? [];
        if (!allowed.includes(nextStatus)) {
          throw new BadRequestException({
            code: "INVALID_WO_TRANSITION",
            message: `Cannot move work order from ${wo.status} to ${nextStatus}`,
          });
        }
      }

      if (
        !isManager &&
        (nextStatus === WorkOrderStatus.COMPLETED || nextStatus === WorkOrderStatus.CLOSED)
      ) {
        throw new ForbiddenException({
          code: "WO_VERIFY_DENIED",
          message: "Technicians cannot verify or close work orders directly; submit for verification instead",
        });
      }
      if (nextStatus === WorkOrderStatus.COMPLETED && wo.assignedToId === ctx.userId) {
        throw new ForbiddenException({
          code: "WO_SELF_VERIFICATION_DENIED",
          message: "Assigned technician cannot self-verify their own work order",
        });
      }

      // Terminal states cannot be modified
      const terminalStates = [WorkOrderStatus.CLOSED, WorkOrderStatus.CANCELLED];
      if (wo.status === WorkOrderStatus.CLOSED || wo.status === WorkOrderStatus.CANCELLED) {
        throw new BadRequestException({
          code: "WO_TERMINAL_STATE",
          message: `Work order is in terminal state ${wo.status} and cannot be modified`,
        });
      }

      // Completion evidence required for PENDING_VERIFICATION / COMPLETED
      if (
        (nextStatus === WorkOrderStatus.PENDING_VERIFICATION ||
          nextStatus === WorkOrderStatus.COMPLETION_SUBMITTED) &&
        !input.completionNotes?.trim()
      ) {
        throw new BadRequestException({
          code: "WO_COMPLETION_NOTES_REQUIRED",
          message: "Completion notes are required when submitting for verification",
        });
      }

      // Approval authority for COMPLETED with material cost
      if (nextStatus === WorkOrderStatus.COMPLETED && this.authorizationService) {
        await this.authorizationService.checkApprovalAuthority(ctx, {
          module: "WORK_ORDER",
          action: "APPROVE",
          amountInr: input.materialCostInr ?? (wo.materialCostInr ? Number(wo.materialCostInr) : 0),
          creatorUserId: wo.assignedToId ?? ctx.userId,
          propertyId: wo.propertyId,
        });
      }

      const data: Prisma.WorkOrderUpdateInput = {};

      if (nextStatus) data.status = nextStatus;
      if (input.title) data.title = input.title;
      if (input.description) data.description = input.description;
      if (input.category !== undefined) data.category = input.category;
      if (input.severity !== undefined) data.severity = input.severity;
      if (input.impact !== undefined) data.impact = input.impact;
      if (input.urgency !== undefined) data.urgency = input.urgency;
      if (input.assignedToId !== undefined && isManager) data.assignedTo = { connect: { id: input.assignedToId } };
      if (input.teamId !== undefined && isManager) data.team = { connect: { id: input.teamId } };
      if (input.checklist) data.checklistJson = input.checklist as unknown as Prisma.InputJsonValue;
      if (input.labourMinutes !== undefined) data.labourMinutes = input.labourMinutes;
      if (input.materialCostInr !== undefined) data.materialCostInr = input.materialCostInr;
      if (input.completionNotes !== undefined) data.completionNotes = input.completionNotes;
      if (input.plannedStartAt) data.plannedStartAt = new Date(input.plannedStartAt);
      if (input.plannedEndAt) data.plannedEndAt = new Date(input.plannedEndAt);
      if (input.safetyPermitRequired !== undefined) data.safetyPermitRequired = input.safetyPermitRequired;
      if (input.safetyPermitId) data.safetyPermit = { connect: { id: input.safetyPermitId } };

      // Timestamp tracking
      if (nextStatus === WorkOrderStatus.IN_PROGRESS && !wo.actualStartAt) {
        data.actualStartAt = new Date();
      }
      if (nextStatus === WorkOrderStatus.COMPLETED) {
        data.actualEndAt = new Date();
        data.verifiedBy = { connect: { id: ctx.userId } };
      }

      const result = await tx.workOrder.update({
        where: { id },
        data,
        include: {
          property: { select: { id: true, name: true } },
          asset: { select: { id: true, name: true } },
          assignedTo: { select: { id: true, profile: { select: { fullName: true } } } },
          team: { select: { id: true, name: true } },
          verification: { select: { id: true, status: true, verifiedAt: true } },
          materials: true,
          labour: true,
        },
      });

      // Complaint sync on completion
      if (nextStatus === WorkOrderStatus.COMPLETED && wo.complaintId) {
        await tx.complaint.updateMany({
          where: { id: wo.complaintId, tenantId, status: { not: ComplaintStatus.CLOSED } },
          data: {
            status: ComplaintStatus.RESOLVED,
            resolvedAt: new Date(),
            resolutionNotes: input.completionNotes ?? `Resolved via Work Order ${wo.woNumber}`,
          },
        });
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: `WORK_ORDER_${nextStatus ?? wo.status}`,
        entityType: "WorkOrder",
        entityId: result.id,
        metadata: { woNumber: result.woNumber, fromStatus: wo.status, toStatus: nextStatus ?? wo.status },
      });

      if (this.realtime && nextStatus && nextStatus !== wo.status) {
        this.realtime.publish({
          type: "work_order:status_changed",
          tenantId,
          propertyId: wo.propertyId,
          userId: wo.assignedToId ?? undefined,
          payload: { workOrderId: result.id, woNumber: result.woNumber, fromStatus: wo.status, toStatus: nextStatus },
        });
      }

      return result;
    });

    return updated;
  }

  // =========================================================================
  // COMPLETION EVIDENCE / CHECKLIST FLOW
  // =========================================================================

  async submitChecklist(
    ctx: ServerAuthContext,
    workOrderId: string,
    items: Array<{ step: string; done: boolean; evidence?: string; notes?: string }>,
    submittedById: string
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const wo = await tx.workOrder.findFirst({
        where: { id: workOrderId, tenantId },
        include: { checklist: true },
      });
      if (!wo) {
        throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
      }

      const completedItemsCount = items.filter((i) => i.done).length;
      const allRequiredCompleted = items.every((i) => !i.done === false);

      let checklist;
      if (wo.checklist) {
        checklist = await tx.workOrderChecklist.update({
          where: { id: wo.checklist.id },
          data: {
            itemsJson: items as unknown as Prisma.InputJsonValue,
            completedItemsCount,
            totalItemsCount: items.length,
            allRequiredCompleted,
            submittedById,
            submittedAt: new Date(),
          },
        });
      } else {
        checklist = await tx.workOrderChecklist.create({
          data: {
            tenantId,
            workOrderId,
            itemsJson: items as unknown as Prisma.InputJsonValue,
            completedItemsCount,
            totalItemsCount: items.length,
            allRequiredCompleted,
            submittedById,
            submittedAt: new Date(),
          },
        });
      }

      // Move to COMPLETION_SUBMITTED if all required items done and not already in verification
      if (allRequiredCompleted && wo.status === WorkOrderStatus.IN_PROGRESS) {
        await tx.workOrder.update({
          where: { id: workOrderId },
          data: { status: WorkOrderStatus.COMPLETION_SUBMITTED },
        });
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "WORK_ORDER_CHECKLIST_SUBMITTED",
        entityType: "WorkOrderChecklist",
        entityId: checklist.id,
        metadata: { workOrderId, completedItemsCount, totalItemsCount: items.length },
      });

      return checklist;
    });
  }

  async verifyWorkOrder(
    ctx: ServerAuthContext,
    workOrderId: string,
    input: {
      status: MaintenanceVerificationStatus;
      checklistCompleted?: boolean;
      measurementsVerified?: boolean;
      evidenceReviewed?: boolean;
      safetyCompliance?: boolean;
      rejectedReason?: string;
      reworkRequired?: boolean;
      reworkDetails?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    const canVerify = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.WORK_ORDER_MANAGE,
      PERMISSIONS.WORK_ORDER_APPROVE,
    ]);
    if (!canVerify) {
      throw new ForbiddenException({ code: "VERIFY_FORBIDDEN", message: "Only supervisors can verify work orders" });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const wo = await tx.workOrder.findFirst({
        where: { id: workOrderId, tenantId, ...propertyScopeWhere(ctx) },
        include: { verification: true },
      });
      if (!wo) {
        throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
      }
      if (wo.assignedToId === ctx.userId) {
        throw new ForbiddenException({
          code: "WO_SELF_VERIFICATION_DENIED",
          message: "Assigned technician cannot verify their own work order",
        });
      }

      if (wo.status !== WorkOrderStatus.PENDING_VERIFICATION && wo.status !== WorkOrderStatus.COMPLETION_SUBMITTED) {
        throw new BadRequestException({
          code: "WO_NOT_PENDING_VERIFICATION",
          message: "Work order is not pending verification",
        });
      }

      let verification;
      if (wo.verification) {
        verification = await tx.maintenanceVerification.update({
          where: { id: wo.verification.id },
          data: {
            status: input.status,
            verifierId: ctx.userId,
            checklistCompleted: input.checklistCompleted ?? false,
            measurementsVerified: input.measurementsVerified ?? false,
            evidenceReviewed: input.evidenceReviewed ?? false,
            safetyCompliance: input.safetyCompliance ?? false,
            rejectedReason: input.rejectedReason ?? null,
            reworkRequired: input.reworkRequired ?? false,
            reworkDetails: input.reworkDetails ?? null,
            verifiedAt: input.status === MaintenanceVerificationStatus.APPROVED ? new Date() : null,
          },
        });
      } else {
        verification = await tx.maintenanceVerification.create({
          data: {
            tenantId,
            workOrderId,
            verifierId: ctx.userId,
            status: input.status,
            checklistCompleted: input.checklistCompleted ?? false,
            measurementsVerified: input.measurementsVerified ?? false,
            evidenceReviewed: input.evidenceReviewed ?? false,
            safetyCompliance: input.safetyCompliance ?? false,
            rejectedReason: input.rejectedReason ?? null,
            reworkRequired: input.reworkRequired ?? false,
            reworkDetails: input.reworkDetails ?? null,
            verifiedAt: input.status === MaintenanceVerificationStatus.APPROVED ? new Date() : null,
          },
        });
      }

      // Transition work order based on verification result
      if (input.status === MaintenanceVerificationStatus.APPROVED) {
        await tx.workOrder.update({
          where: { id: workOrderId },
          data: {
            status: WorkOrderStatus.COMPLETED,
            actualEndAt: new Date(),
            verifiedById: ctx.userId,
            verificationStatus: MaintenanceVerificationStatus.APPROVED,
          },
        });

        if (wo.complaintId) {
          await tx.complaint.updateMany({
            where: { id: wo.complaintId, tenantId, status: { not: ComplaintStatus.CLOSED } },
            data: {
              status: ComplaintStatus.RESOLVED,
              resolvedAt: new Date(),
              resolutionNotes: `Verified and completed via Work Order ${wo.woNumber}`,
            },
          });
        }
      } else if (input.status === MaintenanceVerificationStatus.REJECTED) {
        await tx.workOrder.update({
          where: { id: workOrderId },
          data: {
            status: WorkOrderStatus.VERIFICATION_REJECTED,
            verificationStatus: MaintenanceVerificationStatus.REJECTED,
          },
        });
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: `WORK_ORDER_VERIFICATION_${input.status}`,
        entityType: "MaintenanceVerification",
        entityId: verification.id,
        metadata: { workOrderId, status: input.status, rejectedReason: input.rejectedReason },
      });

      return verification;
    });
  }

  // =========================================================================
  // PREVENTIVE MAINTENANCE — plans + occurrences with idempotency
  // =========================================================================

  async createMaintenancePlan(ctx: ServerAuthContext, input: {
    propertyId: string;
    assetId?: string;
    name: string;
    code: string;
    category: MaintenanceCategory;
    frequency: PmFrequency;
    jobPlanId?: string;
    checklistTemplateId?: string;
    assignedTeamId?: string;
    responsibleSupervisorId?: string;
    priority?: MaintenancePriority;
    customIntervalDays?: number;
    specificWeekdays?: number[];
    specificDaysOfMonth?: number[];
    specificDates?: Date[];
    meterBasedConfigJson?: Record<string, unknown>;
    conditionBasedConfigJson?: Record<string, unknown>;
    startDate: Date;
    endDate?: Date;
    estimatedDurationMinutes?: number;
    maintenanceWindowStart?: string;
    maintenanceWindowEnd?: string;
    applicableSlaPolicyId?: string;
  }) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Validate asset belongs to same tenant/property
      if (input.assetId) {
        const asset = await tx.asset.findFirst({
          where: { id: input.assetId, tenantId, propertyId: input.propertyId },
        });
        if (!asset) {
          throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found in property" });
        }
      }

      // Validate team
      if (input.assignedTeamId) {
        const team = await tx.maintenanceTeam.findFirst({
          where: { id: input.assignedTeamId, tenantId },
        });
        if (!team) {
          throw new NotFoundException({ code: "TEAM_NOT_FOUND", message: "Maintenance team not found" });
        }
      }

      const plan = await tx.maintenancePlan.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          assetId: input.assetId ?? null,
          name: input.name,
          code: input.code,
          category: input.category,
          frequency: input.frequency,
          jobPlanId: input.jobPlanId ?? null,
          checklistTemplateId: input.checklistTemplateId ?? null,
          assignedTeamId: input.assignedTeamId ?? null,
          responsibleSupervisorId: input.responsibleSupervisorId ?? null,
          priority: input.priority ?? MaintenancePriority.NORMAL,
          customIntervalDays: input.customIntervalDays ?? null,
          specificWeekdays: input.specificWeekdays ?? [],
          specificDaysOfMonth: input.specificDaysOfMonth ?? [],
          specificDates: input.specificDates ?? [],
          meterBasedConfigJson: jsonOrDbNull(input.meterBasedConfigJson),
          conditionBasedConfigJson: jsonOrDbNull(input.conditionBasedConfigJson),
          startDate: new Date(input.startDate),
          endDate: input.endDate ?? null,
          estimatedDurationMinutes: input.estimatedDurationMinutes ?? null,
          maintenanceWindowStart: input.maintenanceWindowStart ?? null,
          maintenanceWindowEnd: input.maintenanceWindowEnd ?? null,
          applicableSlaPolicyId: input.applicableSlaPolicyId ?? null,
        },
        include: {
          asset: { select: { id: true, name: true } },
          assignedTeam: { select: { id: true, name: true } },
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "MAINTENANCE_PLAN_CREATED",
        entityType: "MaintenancePlan",
        entityId: plan.id,
        metadata: { planCode: plan.code, name: plan.name, propertyId: input.propertyId },
      });

      return plan;
    });
  }

  async generatePmOccurrences(ctx: ServerAuthContext, planId: string, fromDate: Date, toDate: Date) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const plan = await tx.maintenancePlan.findFirst({
        where: { id: planId, tenantId, isActive: true },
      });
      if (!plan) {
        throw new NotFoundException({ code: "PM_PLAN_NOT_FOUND", message: "Maintenance plan not found" });
      }

      const occurrences: MaintenanceOccurrence[] = [];
      let cursor = new Date(plan.startDate);
      if (cursor < fromDate) cursor = new Date(fromDate);

      while (cursor <= toDate && (!plan.endDate || cursor <= plan.endDate)) {
        // Check idempotency — unique constraint on [planId, scheduledAt]
        const existing = await tx.maintenanceOccurrence.findFirst({
          where: { planId, scheduledAt: cursor },
        });
        if (existing) {
          cursor = advanceDate(cursor, plan.frequency);
          continue;
        }

        const occurrence = await tx.maintenanceOccurrence.create({
          data: {
            tenantId,
            planId,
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
        occurrences.push(occurrence);
        cursor = advanceDate(cursor, plan.frequency);
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "PM_OCCURRENCES_GENERATED",
        entityType: "MaintenancePlan",
        entityId: planId,
        metadata: { occurrenceCount: occurrences.length, fromDate, toDate },
      });

      return { generatedCount: occurrences.length, occurrences };
    });
  }

  async generateWorkOrderFromOccurrence(
    ctx: ServerAuthContext,
    occurrenceId: string,
    overrideTitle?: string
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM maintenance_occurrences WHERE id = ${occurrenceId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const occurrence = await tx.maintenanceOccurrence.findFirst({
        where: { id: occurrenceId, tenantId },
        include: { plan: { include: { asset: true, assignedTeam: true } } },
      });
      if (!occurrence) {
        throw new NotFoundException({ code: "OCCURRENCE_NOT_FOUND", message: "Maintenance occurrence not found" });
      }

      if (occurrence.generatedWorkOrderId) {
        const existingWo = await tx.workOrder.findUnique({ where: { id: occurrence.generatedWorkOrderId } });
        return { workOrder: existingWo, alreadyGenerated: true };
      }

      if (occurrence.status === "GENERATED") {
        throw new ConflictException({ code: "OCCURRENCE_ALREADY_GENERATED", message: "Work order already generated for this occurrence" });
      }

      const plan = occurrence.plan;
      const woNumber = await this.generateWoNumber(tenantId, tx);

      const wo = await tx.workOrder.create({
        data: {
          tenantId,
          propertyId: occurrence.propertyId,
          assetId: occurrence.assetId ?? null,
          planId: plan.id,
          occurrenceId: occurrence.id,
          woNumber,
          title: overrideTitle ?? `[PM] ${plan.name} — ${plan.asset?.name ?? "Asset"}`,
          description: `Preventive maintenance generated from plan ${plan.code}`,
          type: WorkOrderType.PREVENTIVE,
          priority: plan.priority,
          category: plan.category,
          status: WorkOrderStatus.PLANNED,
          plannedStartAt: occurrence.scheduledAt,
          plannedEndAt: occurrence.dueAt,
          slaDueAt: occurrence.dueAt,
        },
        include: {
          property: { select: { id: true, name: true } },
          asset: { select: { id: true, name: true } },
        },
      });

      await tx.maintenanceOccurrence.update({
        where: { id: occurrenceId },
        data: {
          status: "GENERATED",
          generatedWorkOrderId: wo.id,
          generationAttemptedAt: new Date(),
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "PM_WORK_ORDER_GENERATED",
        entityType: "WorkOrder",
        entityId: wo.id,
        metadata: { woNumber: wo.woNumber, occurrenceId, planId: plan.id },
      });

      return { workOrder: wo, alreadyGenerated: false };
    });
  }

  async listPmSchedules(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenancePlan.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          asset: { select: { id: true, name: true } },
          property: { select: { id: true, name: true } },
          assignedTeam: { select: { id: true, name: true } },
          occurrences: {
            where: { status: { not: "CANCELLED" } },
            orderBy: { scheduledAt: "asc" },
            take: 5,
          },
        },
        orderBy: { name: "asc" },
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
        const existing = await tx.workOrder.findFirst({
          where: {
            tenantId,
            pmScheduleId: sched.id,
            type: WorkOrderType.PREVENTIVE,
            status: { not: WorkOrderStatus.CLOSED },
          },
        });
        if (existing) continue; // idempotency — skip if already generated

        const woNumber = await this.generateWoNumber(tenantId, tx);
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

        generated.push(wo);
      }

      return { generatedCount: generated.length, workOrders: generated };
    });
  }

  // =========================================================================
  // METER-BASED MAINTENANCE
  // =========================================================================

  async createMaintenanceMeter(ctx: ServerAuthContext, input: {
    propertyId: string;
    assetId?: string;
    name: string;
    code: string;
    meterType: MeterType;
    unitOfMeasurement: string;
    currentReading?: number;
    thresholdWarning?: number;
    thresholdCritical?: number;
    nextServiceThreshold?: number;
  }) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      if (input.assetId) {
        const asset = await tx.asset.findFirst({
          where: { id: input.assetId, tenantId, propertyId: input.propertyId },
        });
        if (!asset) {
          throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found" });
        }
      }

      return tx.maintenanceMeter.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          assetId: input.assetId ?? null,
          name: input.name,
          code: input.code,
          meterType: input.meterType,
          unitOfMeasurement: input.unitOfMeasurement,
          currentReading: input.currentReading ?? null,
          thresholdWarning: input.thresholdWarning ?? null,
          thresholdCritical: input.thresholdCritical ?? null,
          nextServiceThreshold: input.nextServiceThreshold ?? null,
        },
      });
    });
  }

  async submitMeterReading(ctx: ServerAuthContext, input: {
    meterId: string;
    readingValue: number;
    readingAt: Date;
    source?: MeterReadingSource;
    notes?: string;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const meter = await tx.maintenanceMeter.findFirst({
        where: { id: input.meterId, tenantId },
      });
      if (!meter) {
        throw new NotFoundException({ code: "METER_NOT_FOUND", message: "Meter not found" });
      }

      const reading = await tx.meterReading.create({
        data: {
          tenantId,
          meterId: input.meterId,
          readingValue: input.readingValue,
          readingAt: new Date(input.readingAt),
          source: input.source ?? MeterReadingSource.MANUAL,
          submittedById: ctx.userId,
          notes: input.notes ?? null,
        },
      });

      // Update meter current reading
      await tx.maintenanceMeter.update({
        where: { id: input.meterId },
        data: {
          previousReading: meter.currentReading,
          currentReading: input.readingValue,
          lastReadingAt: new Date(input.readingAt),
          lastReadingSource: input.source ?? MeterReadingSource.MANUAL,
        },
      });

      // Check thresholds and trigger work order if needed — only once per
      // meter while a predictive WO is still open (dedupe across readings)
      if (meter.nextServiceThreshold && Number(input.readingValue) >= Number(meter.nextServiceThreshold)) {
        const existingAlert = await tx.workOrder.findFirst({
          where: {
            tenantId,
            propertyId: meter.propertyId,
            type: WorkOrderType.PREDICTIVE,
            title: { startsWith: `[Meter Alert] ${meter.name}` },
            status: { notIn: [WorkOrderStatus.CLOSED, WorkOrderStatus.CANCELLED, WorkOrderStatus.COMPLETED] },
          },
          select: { id: true },
        });
        if (!existingAlert) {
          await this.createMeterBasedWorkOrder(ctx, tx, meter, input.readingValue);
        }
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "METER_READING_SUBMITTED",
        entityType: "MeterReading",
        entityId: reading.id,
        metadata: { meterId: input.meterId, readingValue: input.readingValue },
      });

      return reading;
    });
  }

  private async createMeterBasedWorkOrder(
    ctx: ServerAuthContext,
    tx: Prisma.TransactionClient,
    meter: MaintenanceMeter,
    readingValue: number
  ) {
    const woNumber = await this.generateWoNumber(ctx.activeTenantId!, tx);
    const wo = await tx.workOrder.create({
      data: {
        tenantId: ctx.activeTenantId!,
        propertyId: meter.propertyId,
        assetId: meter.assetId ?? null,
        woNumber,
        title: `[Meter Alert] ${meter.name} at ${readingValue} ${meter.unitOfMeasurement}`,
        description: `Meter reading ${readingValue} ${meter.unitOfMeasurement} reached service threshold`,
        type: WorkOrderType.PREDICTIVE,
        priority: MaintenancePriority.HIGH,
        category: meter.assetId ? MaintenanceCategory.OTHER : MaintenanceCategory.UTILITY,
        status: WorkOrderStatus.SUBMITTED,
      },
    });
    return wo;
  }

  async listMeters(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenanceMeter.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          isActive: true,
        },
        include: {
          asset: { select: { id: true, name: true } },
          readings: { orderBy: { readingAt: "desc" }, take: 5 },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  // =========================================================================
  // CHECKLIST TEMPLATES & INSPECTIONS
  // =========================================================================

  async createChecklistTemplate(ctx: ServerAuthContext, input: {
    name: string;
    code: string;
    category: MaintenanceCategory;
    itemsJson: Record<string, unknown>;
    description?: string;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.maintenanceChecklistTemplate.findFirst({
        where: { tenantId, code: input.code },
      });
      if (existing) {
        throw new ConflictException({ code: "TEMPLATE_CODE_EXISTS", message: "Checklist template code already exists" });
      }

      return tx.maintenanceChecklistTemplate.create({
        data: {
          tenantId,
          name: input.name,
          code: input.code,
          category: input.category,
          itemsJson: input.itemsJson as Prisma.InputJsonValue,
          description: input.description ?? null,
        },
      });
    });
  }

  async listChecklistTemplates(ctx: ServerAuthContext, category?: MaintenanceCategory) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenanceChecklistTemplate.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(category ? { category } : {}),
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async createInspection(ctx: ServerAuthContext, input: {
    propertyId: string;
    assetId?: string;
    templateId?: string;
    inspectorId: string;
    inspectionType: string;
    scheduledAt: Date;
    workOrderId?: string;
  }) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const inspection = await tx.maintenanceInspection.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          assetId: input.assetId ?? null,
          templateId: input.templateId ?? null,
          inspectorId: input.inspectorId,
          inspectionType: input.inspectionType,
          status: "SCHEDULED",
          scheduledAt: new Date(input.scheduledAt),
          workOrderId: input.workOrderId ?? null,
        },
        include: {
          asset: { select: { id: true, name: true } },
          inspector: { select: { id: true, profile: { select: { fullName: true } } } },
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "MAINTENANCE_INSPECTION_CREATED",
        entityType: "MaintenanceInspection",
        entityId: inspection.id,
        metadata: { inspectionType: input.inspectionType, propertyId: input.propertyId },
      });

      return inspection;
    });
  }

  async completeInspection(
    ctx: ServerAuthContext,
    inspectionId: string,
    input: {
      overallResult: string;
      findingsJson?: Record<string, unknown>;
      correctiveWorkOrderId?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const inspection = await tx.maintenanceInspection.findFirst({
        where: { id: inspectionId, tenantId },
      });
      if (!inspection) {
        throw new NotFoundException({ code: "INSPECTION_NOT_FOUND", message: "Inspection not found" });
      }

      return tx.maintenanceInspection.update({
        where: { id: inspectionId },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          overallResult: input.overallResult as any,
          findingsJson: jsonOrDbNull(input.findingsJson),
          correctiveWorkOrderId: input.correctiveWorkOrderId ?? null,
        },
      });
    });
  }

  // =========================================================================
  // TEAMS, TECHNICIANS & DISPATCH
  // =========================================================================

  async createMaintenanceTeam(ctx: ServerAuthContext, input: {
    name: string;
    code: string;
    type: MaintenanceTeamType;
    description?: string;
    supervisorId?: string;
    membersJson?: Record<string, unknown>;
    skillTags?: string[];
    shiftScheduleJson?: Record<string, unknown>;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.maintenanceTeam.findFirst({
        where: { tenantId, code: input.code },
      });
      if (existing) {
        throw new ConflictException({ code: "TEAM_CODE_EXISTS", message: "Team code already exists" });
      }

      return tx.maintenanceTeam.create({
        data: {
          tenantId,
          name: input.name,
          code: input.code,
          type: input.type,
          description: input.description ?? null,
          supervisorId: input.supervisorId ?? null,
          membersJson: jsonOrDbNull(input.membersJson),
          shiftScheduleJson: jsonOrDbNull(input.shiftScheduleJson),
          skillTags: input.skillTags ?? [],
        },
      });
    });
  }

  async listTeams(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenanceTeam.findMany({
        where: { tenantId, isActive: true },
        include: {
          supervisor: { select: { id: true, profile: { select: { fullName: true } } } },
          _count: { select: { dispatches: true } },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async createTechnicianProfile(ctx: ServerAuthContext, input: {
    userId: string;
    tradeDiscipline: string;
    skillLevel?: TechnicianSkillLevel;
    skillTags?: string[];
    certificationsJson?: Record<string, unknown>;
    assignedTeamId?: string;
    assignedPropertiesJson?: Record<string, unknown>;
    shiftAvailabilityJson?: Record<string, unknown>;
    maxConcurrentWorkOrders?: number;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.technicianProfile.findFirst({
        where: { tenantId, userId: input.userId },
      });
      if (existing) {
        throw new ConflictException({ code: "TECHNICIAN_EXISTS", message: "Technician profile already exists" });
      }

      return tx.technicianProfile.create({
        data: {
          tenantId,
          userId: input.userId,
          tradeDiscipline: input.tradeDiscipline,
          skillLevel: input.skillLevel ?? TechnicianSkillLevel.TECHNICIAN,
          skillTags: input.skillTags ?? [],
          certificationsJson: jsonOrDbNull(input.certificationsJson),
          assignedTeamId: input.assignedTeamId ?? null,
          assignedPropertiesJson: jsonOrDbNull(input.assignedPropertiesJson),
          shiftAvailabilityJson: jsonOrDbNull(input.shiftAvailabilityJson),
          maxConcurrentWorkOrders: input.maxConcurrentWorkOrders ?? 5,
        },
      });
    });
  }

  async dispatchWorkOrder(ctx: ServerAuthContext, input: {
    workOrderId: string;
    technicianId: string;
    teamId?: string;
    assignedById?: string;
    scheduledAt?: Date;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const wo = await tx.workOrder.findFirst({
        where: { id: input.workOrderId, tenantId, ...propertyScopeWhere(ctx) },
        include: { dispatches: true },
      });
      if (!wo) {
        throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
      }

      // Check technician capacity
      const techProfile = await tx.technicianProfile.findFirst({
        where: { userId: input.technicianId, tenantId, isActive: true },
      });
      if (!techProfile) {
        throw new NotFoundException({ code: "TECHNICIAN_NOT_FOUND", message: "Technician not found" });
      }

      if (wo.plannedStartAt && wo.plannedEndAt) {
        const overlapping = await tx.workOrder.findFirst({
          where: {
            tenantId,
            id: { not: wo.id },
            assignedToId: input.technicianId,
            status: {
              in: [
                WorkOrderStatus.ASSIGNED,
                WorkOrderStatus.ACCEPTED,
                WorkOrderStatus.IN_PROGRESS,
              ],
            },
            plannedStartAt: { lt: wo.plannedEndAt },
            plannedEndAt: { gt: wo.plannedStartAt },
          },
          select: { id: true, woNumber: true },
        });
        if (overlapping) {
          throw new ConflictException({
            code: "TECHNICIAN_SCHEDULE_CONFLICT",
            message: `Technician already has overlapping scheduled work order ${overlapping.woNumber}`,
          });
        }
      }

      const activeDispatches = await tx.workOrderDispatch.count({
        where: {
          technicianId: input.technicianId,
          tenantId,
          status: { in: [DispatchStatus.PENDING, DispatchStatus.ACCEPTED, DispatchStatus.IN_PROGRESS, DispatchStatus.ON_SITE] },
        },
      });
      if (activeDispatches >= techProfile.maxConcurrentWorkOrders) {
        throw new ConflictException({
          code: "TECHNICIAN_AT_CAPACITY",
          message: "Technician is at maximum concurrent work orders",
        });
      }

      // Revoke previous active dispatch for this WO
      await tx.workOrderDispatch.updateMany({
        where: { workOrderId: input.workOrderId, tenantId, status: { in: [DispatchStatus.PENDING, DispatchStatus.ACCEPTED] } },
        data: { status: DispatchStatus.DECLINED, declineReason: "Superseded by new dispatch" },
      });

      const dispatch = await tx.workOrderDispatch.create({
        data: {
          tenantId,
          workOrderId: input.workOrderId,
          teamId: input.teamId ?? null,
          technicianId: input.technicianId,
          assignedById: input.assignedById ?? ctx.userId,
          status: DispatchStatus.PENDING,
          assignedAt: new Date(),
        },
        include: {
          technician: { select: { id: true, profile: { select: { fullName: true } } } },
          team: { select: { id: true, name: true } },
        },
      });

      // Move work order to ASSIGNED
      await tx.workOrder.update({
        where: { id: input.workOrderId },
        data: {
          status: WorkOrderStatus.ASSIGNED,
          assignedToId: input.technicianId,
          teamId: input.teamId ?? null,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "WORK_ORDER_DISPATCHED",
        entityType: "WorkOrderDispatch",
        entityId: dispatch.id,
        metadata: { workOrderId: input.workOrderId, technicianId: input.technicianId },
      });

      if (this.notificationsService) {
        void this.notificationsService.sendNotification(ctx, {
          channel: "IN_APP",
          category: "WORK_ORDER",
          title: `Work Order Dispatched: ${wo.woNumber}`,
          body: `You have been assigned to ${wo.title}`,
          entityType: "WorkOrder",
          entityId: input.workOrderId,
          targetUserId: input.technicianId,
          dedupeKey: `wo_dispatched_${input.workOrderId}_${input.technicianId}`,
        }).catch(() => undefined);
      }

      return dispatch;
    });
  }

  async respondToDispatch(
    ctx: ServerAuthContext,
    dispatchId: string,
    input: { action: "ACCEPT" | "DECLINE"; declineReason?: string }
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const dispatch = await tx.workOrderDispatch.findFirst({
        where: { id: dispatchId, tenantId },
      });
      if (!dispatch) {
        throw new NotFoundException({ code: "DISPATCH_NOT_FOUND", message: "Dispatch not found" });
      }

      if (dispatch.technicianId !== ctx.userId) {
        throw new ForbiddenException({ code: "DISPATCH_ACCESS_DENIED", message: "Only the assigned technician can respond" });
      }

      if (dispatch.status !== DispatchStatus.PENDING) {
        throw new BadRequestException({ code: "DISPATCH_NOT_PENDING", message: "Dispatch is no longer pending" });
      }

      if (input.action === "ACCEPT") {
        await tx.workOrderDispatch.update({
          where: { id: dispatchId },
          data: { status: DispatchStatus.ACCEPTED, acceptedAt: new Date() },
        });
        await tx.workOrder.update({
          where: { id: dispatch.workOrderId },
          data: { status: WorkOrderStatus.ACCEPTED },
        });
      } else {
        await tx.workOrderDispatch.update({
          where: { id: dispatchId },
          data: { status: DispatchStatus.DECLINED, declinedAt: new Date(), declineReason: input.declineReason ?? null },
        });
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: `WORK_ORDER_DISPATCH_${input.action}`,
        entityType: "WorkOrderDispatch",
        entityId: dispatchId,
        metadata: { workOrderId: dispatch.workOrderId, action: input.action },
      });

      return { success: true, action: input.action };
    });
  }

  // =========================================================================
  // MATERIALS & LABOUR
  // =========================================================================

  async addMaterial(ctx: ServerAuthContext, workOrderId: string, input: {
    itemId?: string;
    itemName: string;
    itemCode?: string;
    category: string;
    quantityRequired: number;
    unitOfMeasurement: string;
    unitCostInr?: number;
    storeId?: string;
    requestedById: string;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const wo = await tx.workOrder.findFirst({ where: { id: workOrderId, tenantId } });
      if (!wo) {
        throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
      }

      const totalCostInr = input.unitCostInr ? input.quantityRequired * input.unitCostInr : null;

      return tx.workOrderMaterial.create({
        data: {
          tenantId,
          workOrderId,
          itemId: input.itemId ?? null,
          itemName: input.itemName,
          itemCode: input.itemCode ?? null,
          category: input.category,
          quantityRequired: input.quantityRequired,
          unitOfMeasurement: input.unitOfMeasurement,
          unitCostInr: input.unitCostInr ?? null,
          totalCostInr,
          storeId: input.storeId ?? null,
          requestedById: input.requestedById,
          status: MaterialRequestStatus.REQUESTED,
        },
      });
    });
  }

  async addLabour(ctx: ServerAuthContext, workOrderId: string, input: {
    technicianId: string;
    role: string;
    startTime: Date;
    endTime?: Date;
    labourCategory?: string;
    costRateInrPerHour?: number;
    notes?: string;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const wo = await tx.workOrder.findFirst({ where: { id: workOrderId, tenantId } });
      if (!wo) {
        throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
      }

      const startTime = new Date(input.startTime);
      const endTime = input.endTime ? new Date(input.endTime) : null;
      const durationMinutes = endTime ? Math.round((endTime.getTime() - startTime.getTime()) / 60000) : null;
      const regularHours = durationMinutes ? durationMinutes / 60 : null;
      const totalCostInr = input.costRateInrPerHour && regularHours ? input.costRateInrPerHour * regularHours : null;

      return tx.workOrderLabour.create({
        data: {
          tenantId,
          workOrderId,
          technicianId: input.technicianId,
          role: input.role,
          startTime,
          endTime,
          durationMinutes,
          regularHours,
          labourCategory: input.labourCategory ?? null,
          costRateInrPerHour: input.costRateInrPerHour ?? null,
          totalCostInr,
          notes: input.notes ?? null,
        },
      });
    });
  }

  async approveMaterial(ctx: ServerAuthContext, materialId: string, approvedById: string, quantityApproved: number) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const material = await tx.workOrderMaterial.findFirst({
        where: { id: materialId, tenantId },
      });
      if (!material) {
        throw new NotFoundException({ code: "MATERIAL_NOT_FOUND", message: "Material request not found" });
      }

      return tx.workOrderMaterial.update({
        where: { id: materialId },
        data: {
          status: MaterialRequestStatus.APPROVED,
          quantityApproved,
          approvedById,
          approvedAt: new Date(),
        },
      });
    });
  }

  // =========================================================================
  // SAFETY PERMITS
  // =========================================================================

  async createSafetyPermit(ctx: ServerAuthContext, input: {
    propertyId: string;
    workOrderId?: string;
    permitType: SafetyPermitType;
    permitNumber: string;
    title: string;
    description?: string;
    requiredQualifications?: string[];
    ppeRequirementsJson?: Record<string, unknown>;
    isolationRequirements?: string;
    lockoutTagoutRef?: string;
    validFrom?: Date;
    validTo?: Date;
    requestedById: string;
  }) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.safetyPermit.findFirst({
        where: { tenantId, permitNumber: input.permitNumber },
      });
      if (existing) {
        throw new ConflictException({ code: "PERMIT_NUMBER_EXISTS", message: "Permit number already exists" });
      }

      if (input.workOrderId) {
        const wo = await tx.workOrder.findFirst({
          where: { id: input.workOrderId, tenantId, propertyId: input.propertyId },
        });
        if (!wo) {
          throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
        }
      }

      const permit = await tx.safetyPermit.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          permitType: input.permitType,
          permitNumber: input.permitNumber,
          title: input.title,
          description: input.description ?? null,
          requiredQualifications: input.requiredQualifications ?? [],
          ppeRequirementsJson: jsonOrDbNull(input.ppeRequirementsJson),
          isolationRequirements: input.isolationRequirements ?? null,
          lockoutTagoutRef: input.lockoutTagoutRef ?? null,
          status: WorkPermitStatus.DRAFT,
          requestedById: input.requestedById,
          validFrom: input.validFrom ?? null,
          validTo: input.validTo ?? null,
        },
      });

      if (input.workOrderId) {
        await tx.workOrder.update({
          where: { id: input.workOrderId },
          data: { safetyPermit: { connect: { id: permit.id } }, safetyPermitRequired: true },
        });
      }

      return permit;
    });
  }

  async approveSafetyPermit(ctx: ServerAuthContext, permitId: string, approvedById: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const permit = await tx.safetyPermit.findFirst({
        where: { id: permitId, tenantId },
      });
      if (!permit) {
        throw new NotFoundException({ code: "PERMIT_NOT_FOUND", message: "Safety permit not found" });
      }

      return tx.safetyPermit.update({
        where: { id: permitId },
        data: {
          status: WorkPermitStatus.APPROVED,
          approvedById,
          approvedAt: new Date(),
        },
      });
    });
  }

  // =========================================================================
  // WORK ORDER DETAILS (single WO with all relations)
  // =========================================================================

  async getWorkOrder(ctx: ServerAuthContext, id: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const wo = await tx.workOrder.findFirst({
        where: { id, tenantId, ...propertyScopeWhere(ctx) },
        include: {
          property: { select: { id: true, name: true } },
          asset: { select: { id: true, name: true, qrToken: true } },
          complaint: { select: { id: true, ticketNumber: true, status: true } },
          assignedTo: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          verifiedBy: { select: { id: true, profile: { select: { fullName: true } } } },
          team: { select: { id: true, name: true, code: true } },
          safetyPermit: true,
          verification: true,
          materials: true,
          labour: true,
          checklist: true,
          dispatches: {
            include: {
              technician: { select: { id: true, profile: { select: { fullName: true } } } },
              team: { select: { id: true, name: true } },
            },
            orderBy: { assignedAt: "desc" },
          },
          costRef: true,
        },
      });
      if (!wo) {
        throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
      }
      return wo;
    });
  }

  // =========================================================================
  // BREAKDOWN & FAILURE ANALYSIS
  // =========================================================================

  async recordBreakdown(ctx: ServerAuthContext, input: {
    propertyId: string;
    assetId: string;
    category: FailureCategory;
    symptoms: string;
    detectedById?: string;
    reportedById?: string;
    operationalImpact?: string;
    affectedService?: string;
    downtimeStartAt: Date;
  }) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const asset = await tx.asset.findFirst({
        where: { id: input.assetId, tenantId, propertyId: input.propertyId },
      });
      if (!asset) {
        throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found" });
      }

      return tx.maintenanceBreakdown.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          assetId: input.assetId,
          category: input.category,
          symptoms: input.symptoms,
          detectedById: input.detectedById ?? null,
          reportedById: input.reportedById ?? null,
          operationalImpact: input.operationalImpact ?? null,
          affectedService: input.affectedService ?? null,
          detectedAt: new Date(),
          downtimeStartAt: new Date(input.downtimeStartAt),
        },
      });
    });
  }

  async recordFailureAnalysis(ctx: ServerAuthContext, input: {
    breakdownId: string;
    assetId: string;
    category: FailureCategory;
    failureCode?: string;
    symptom: string;
    identifiedCause?: string;
    contributingFactorsJson?: Record<string, unknown>;
    correctiveAction?: string;
    preventiveAction?: string;
    followUpRequired?: boolean;
    followUpDate?: Date;
    reviewedById?: string;
    analysisDate: Date;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const breakdown = await tx.maintenanceBreakdown.findFirst({
        where: { id: input.breakdownId, tenantId },
      });
      if (!breakdown) {
        throw new NotFoundException({ code: "BREAKDOWN_NOT_FOUND", message: "Breakdown record not found" });
      }

      const existing = await tx.failureAnalysis.findFirst({
        where: { breakdownId: input.breakdownId },
      });
      if (existing) {
        throw new ConflictException({ code: "ANALYSIS_EXISTS", message: "Failure analysis already exists" });
      }

      return tx.failureAnalysis.create({
        data: {
          tenantId,
          breakdownId: input.breakdownId,
          assetId: input.assetId,
          category: input.category,
          failureCode: input.failureCode ?? null,
          symptom: input.symptom,
          identifiedCause: input.identifiedCause ?? null,
          contributingFactorsJson: jsonOrDbNull(input.contributingFactorsJson),
          correctiveAction: input.correctiveAction ?? null,
          preventiveAction: input.preventiveAction ?? null,
          followUpRequired: input.followUpRequired ?? false,
          followUpDate: input.followUpDate ?? null,
          status: "NOT_ASSESSED",
          reviewedById: input.reviewedById ?? null,
          analysisDate: new Date(input.analysisDate),
        },
      });
    });
  }

  // =========================================================================
  // JOB PLANS (versioned task definitions linked to PM plans)
  // =========================================================================

  async listJobPlans(ctx: ServerAuthContext, filters?: { category?: MaintenanceCategory; isActive?: boolean }) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenanceJobPlan.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(filters?.category ? { category: filters.category } : {}),
          ...(filters?.isActive !== undefined ? { isActive: filters.isActive } : {}),
        },
        orderBy: { updatedAt: "desc" },
        take: 200,
      })
    );
  }

  async getJobPlan(ctx: ServerAuthContext, id: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const plan = await tx.maintenanceJobPlan.findFirst({
        where: { id, tenantId, deletedAt: null },
        include: {
          plans: {
            where: { deletedAt: null },
            select: { id: true, name: true, code: true, propertyId: true, isActive: true },
            take: 50,
          },
        },
      });
      if (!plan) {
        throw new NotFoundException({ code: "JOB_PLAN_NOT_FOUND", message: "Job plan not found" });
      }
      return plan;
    });
  }

  async createJobPlan(ctx: ServerAuthContext, input: {
    name: string;
    code: string;
    description?: string;
    category: MaintenanceCategory;
    applicableAssetTypes: string[];
    expectedDurationMinutes: number;
    requiredSkills: string[];
    taskSequenceJson: Record<string, unknown>;
    checklistTemplateJson?: Record<string, unknown>;
    materialRequirementsJson?: Record<string, unknown>;
    safetyRequirementsJson?: Record<string, unknown>;
    requiredToolsJson?: Record<string, unknown>;
    requiredApproval: boolean;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.maintenanceJobPlan.findFirst({
        where: { tenantId, code: input.code, deletedAt: null },
        orderBy: { version: "desc" },
      });

      const plan = await tx.maintenanceJobPlan.create({
        data: {
          tenantId,
          name: input.name,
          code: input.code,
          description: input.description ?? null,
          category: input.category,
          applicableAssetTypes: input.applicableAssetTypes,
          expectedDurationMinutes: input.expectedDurationMinutes,
          requiredSkills: input.requiredSkills,
          taskSequenceJson: input.taskSequenceJson as Prisma.InputJsonValue,
          checklistTemplateJson: jsonOrDbNull(input.checklistTemplateJson),
          materialRequirementsJson: jsonOrDbNull(input.materialRequirementsJson),
          safetyRequirementsJson: jsonOrDbNull(input.safetyRequirementsJson),
          requiredToolsJson: jsonOrDbNull(input.requiredToolsJson),
          requiredApproval: input.requiredApproval,
          version: existing ? existing.version + 1 : 1,
          previousVersionId: existing?.id ?? null,
          createdBy: ctx.userId,
        },
      });

      if (existing) {
        await tx.maintenanceJobPlan.update({
          where: { id: existing.id },
          data: { isActive: false },
        });
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "MAINTENANCE_JOB_PLAN_CREATED",
        entityType: "MaintenanceJobPlan",
        entityId: plan.id,
        metadata: { code: input.code, version: plan.version },
      });

      return plan;
    });
  }

  // =========================================================================
  // INSPECTION TEMPLATES (versioned)
  // =========================================================================

  async listInspectionTemplates(ctx: ServerAuthContext, category?: MaintenanceCategory) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.inspectionTemplate.findMany({
        where: {
          tenantId,
          deletedAt: null,
          isActive: true,
          ...(category ? { category } : {}),
        },
        orderBy: { updatedAt: "desc" },
        take: 200,
      })
    );
  }

  async createInspectionTemplate(ctx: ServerAuthContext, input: {
    name: string;
    code: string;
    description?: string;
    category: MaintenanceCategory;
    itemsJson: Record<string, unknown>;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.inspectionTemplate.findFirst({
        where: { tenantId, code: input.code, deletedAt: null },
        orderBy: { version: "desc" },
      });

      const template = await tx.inspectionTemplate.create({
        data: {
          tenantId,
          name: input.name,
          code: input.code,
          description: input.description ?? null,
          category: input.category,
          itemsJson: input.itemsJson as Prisma.InputJsonValue,
          version: existing ? existing.version + 1 : 1,
          previousVersionId: existing?.id ?? null,
          createdBy: ctx.userId,
        },
      });

      if (existing) {
        await tx.inspectionTemplate.update({
          where: { id: existing.id },
          data: { isActive: false },
        });
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "INSPECTION_TEMPLATE_CREATED",
        entityType: "InspectionTemplate",
        entityId: template.id,
        metadata: { code: input.code, version: template.version },
      });

      return template;
    });
  }

  async listInspections(ctx: ServerAuthContext, filters?: {
    propertyId?: string;
    status?: string;
    workOrderId?: string;
    from?: Date;
    to?: Date;
  }) {
    const tenantId = requireTenantId(ctx);
    if (filters?.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenanceInspection.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...propertyScopeWhere(ctx),
          ...(filters?.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
          ...(filters?.workOrderId ? { workOrderId: filters.workOrderId } : {}),
          ...(filters?.from || filters?.to
            ? { scheduledAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } }
            : {}),
        },
        include: {
          asset: { select: { id: true, name: true } },
          inspector: { select: { id: true, profile: { select: { fullName: true } } } },
          template: { select: { id: true, name: true, code: true } },
        },
        orderBy: { scheduledAt: "desc" },
        take: 200,
      })
    );
  }

  // =========================================================================
  // PM PLANS & OCCURRENCES — READ
  // =========================================================================

  async listMaintenancePlans(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenancePlan.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...propertyScopeWhere(ctx),
          ...(propertyId ? { propertyId } : {}),
        },
        include: {
          jobPlan: { select: { id: true, name: true, code: true } },
          assignedTeam: { select: { id: true, name: true, code: true } },
          asset: { select: { id: true, name: true } },
          _count: { select: { occurrences: true } },
        },
        orderBy: { updatedAt: "desc" },
        take: 200,
      })
    );
  }

  async listMaintenanceOccurrences(ctx: ServerAuthContext, filters?: {
    planId?: string;
    propertyId?: string;
    status?: string;
    from?: Date;
    to?: Date;
  }) {
    const tenantId = requireTenantId(ctx);
    if (filters?.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenanceOccurrence.findMany({
        where: {
          tenantId,
          ...(filters?.planId ? { planId: filters.planId } : {}),
          ...(filters?.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
          ...(filters?.from || filters?.to
            ? { scheduledAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } }
            : {}),
        },
        include: {
          plan: { select: { id: true, name: true, code: true, frequency: true } },
          generatedWorkOrder: { select: { id: true, woNumber: true, status: true } },
        },
        orderBy: { scheduledAt: "desc" },
        take: 300,
      })
    );
  }

  // =========================================================================
  // DISPATCH — READ
  // =========================================================================

  async listDispatches(ctx: ServerAuthContext, filters?: {
    workOrderId?: string;
    technicianId?: string;
    teamId?: string;
    status?: DispatchStatus;
  }) {
    const tenantId = requireTenantId(ctx);
    const canViewAll = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.WORK_ORDER_MANAGE,
      PERMISSIONS.WORK_ORDER_ASSIGN,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.workOrderDispatch.findMany({
        where: {
          tenantId,
          ...(filters?.workOrderId ? { workOrderId: filters.workOrderId } : {}),
          ...(filters?.technicianId ? { technicianId: filters.technicianId } : {}),
          ...(filters?.teamId ? { teamId: filters.teamId } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
          ...(canViewAll ? {} : { technicianId: ctx.userId }),
        },
        include: {
          workOrder: { select: { id: true, woNumber: true, title: true, status: true, priority: true } },
          technician: { select: { id: true, profile: { select: { fullName: true } } } },
          team: { select: { id: true, name: true, code: true } },
        },
        orderBy: { assignedAt: "desc" },
        take: 200,
      })
    );
  }

  // =========================================================================
  // BREAKDOWNS — READ & RESOLVE
  // =========================================================================

  async listBreakdowns(ctx: ServerAuthContext, filters?: {
    propertyId?: string;
    assetId?: string;
    isRecurring?: boolean;
    from?: Date;
    to?: Date;
  }) {
    const tenantId = requireTenantId(ctx);
    if (filters?.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.maintenanceBreakdown.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...propertyScopeWhere(ctx),
          ...(filters?.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters?.assetId ? { assetId: filters.assetId } : {}),
          ...(filters?.isRecurring !== undefined ? { isRecurring: filters.isRecurring } : {}),
          ...(filters?.from || filters?.to
            ? { detectedAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } }
            : {}),
        },
        include: {
          asset: { select: { id: true, name: true, serialNumber: true } },
          detectedBy: { select: { id: true, profile: { select: { fullName: true } } } },
          resolutionWO: { select: { id: true, woNumber: true, status: true } },
          _count: { select: { downtimeRecords: true, failureAnalyses: true } },
        },
        orderBy: { detectedAt: "desc" },
        take: 200,
      })
    );
  }

  async resolveBreakdown(ctx: ServerAuthContext, breakdownId: string, input: {
    downtimeEndAt: Date;
    resolutionWorkOrderId?: string;
    resolutionReference?: string;
    notes?: string;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const breakdown = await tx.maintenanceBreakdown.findFirst({
        where: { id: breakdownId, tenantId, deletedAt: null },
      });
      if (!breakdown) {
        throw new NotFoundException({ code: "BREAKDOWN_NOT_FOUND", message: "Breakdown record not found" });
      }

      const endAt = new Date(input.downtimeEndAt);
      const totalDowntimeMinutes = Math.max(
        0,
        Math.round((endAt.getTime() - breakdown.downtimeStartAt.getTime()) / 60000)
      );

      const updated = await tx.maintenanceBreakdown.update({
        where: { id: breakdownId },
        data: {
          downtimeEndAt: endAt,
          totalDowntimeMinutes,
          resolutionWorkOrderId: input.resolutionWorkOrderId ?? null,
          resolutionReference: input.resolutionReference ?? null,
        },
      });

      await tx.downtimeRecord.updateMany({
        where: { breakdownId, endAt: null },
        data: { endAt, durationMinutes: totalDowntimeMinutes },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "MAINTENANCE_BREAKDOWN_RESOLVED",
        entityType: "MaintenanceBreakdown",
        entityId: breakdownId,
        metadata: { totalDowntimeMinutes },
      });

      return updated;
    });
  }

  // =========================================================================
  // FAILURE ANALYSES — READ
  // =========================================================================

  async listFailureAnalyses(ctx: ServerAuthContext, filters?: {
    breakdownId?: string;
    assetId?: string;
    followUpRequired?: boolean;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.failureAnalysis.findMany({
        where: {
          tenantId,
          ...(filters?.breakdownId ? { breakdownId: filters.breakdownId } : {}),
          ...(filters?.assetId ? { assetId: filters.assetId } : {}),
          ...(filters?.followUpRequired !== undefined ? { followUpRequired: filters.followUpRequired } : {}),
        },
        include: {
          breakdown: { select: { id: true, symptoms: true, detectedAt: true } },
          asset: { select: { id: true, name: true, serialNumber: true } },
        },
        orderBy: { analysisDate: "desc" },
        take: 200,
      })
    );
  }

  // =========================================================================
  // SAFETY PERMITS — READ
  // =========================================================================

  async listSafetyPermits(ctx: ServerAuthContext, filters?: {
    propertyId?: string;
    workOrderId?: string;
    status?: WorkPermitStatus;
  }) {
    const tenantId = requireTenantId(ctx);
    if (filters?.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.safetyPermit.findMany({
        where: {
          tenantId,
          ...(filters?.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters?.workOrderId ? { workOrderId: filters.workOrderId } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
        },
        include: {
          workOrder: { select: { id: true, woNumber: true, title: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
    );
  }

  // =========================================================================
  // DOWNTIME RECORDS
  // =========================================================================

  async listDowntimes(ctx: ServerAuthContext, filters?: {
    propertyId?: string;
    assetId?: string;
    from?: Date;
    to?: Date;
  }) {
    const tenantId = requireTenantId(ctx);
    if (filters?.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.downtimeRecord.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...propertyScopeWhere(ctx),
          ...(filters?.propertyId ? { propertyId: filters.propertyId } : {}),
          ...(filters?.assetId ? { assetId: filters.assetId } : {}),
          ...(filters?.from || filters?.to
            ? { startAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } }
            : {}),
        },
        include: {
          asset: { select: { id: true, name: true, serialNumber: true } },
          breakdown: { select: { id: true, category: true } },
        },
        orderBy: { startAt: "desc" },
        take: 300,
      })
    );
  }

  async recordDowntime(ctx: ServerAuthContext, input: {
    propertyId: string;
    assetId: string;
    breakdownId?: string;
    category: DowntimeCategory;
    startAt: Date;
    endAt?: Date;
    affectedUnits?: number;
    affectedSpaces?: number;
    serviceDisruption?: string;
    notes?: string;
  }) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const asset = await tx.asset.findFirst({
        where: { id: input.assetId, tenantId, propertyId: input.propertyId },
      });
      if (!asset) {
        throw new NotFoundException({ code: "ASSET_NOT_FOUND", message: "Asset not found" });
      }
      if (input.breakdownId) {
        const breakdown = await tx.maintenanceBreakdown.findFirst({
          where: { id: input.breakdownId, tenantId, propertyId: input.propertyId },
        });
        if (!breakdown) {
          throw new NotFoundException({ code: "BREAKDOWN_NOT_FOUND", message: "Breakdown record not found" });
        }
      }

      const startAt = new Date(input.startAt);
      const endAt = input.endAt ? new Date(input.endAt) : null;
      const durationMinutes = endAt
        ? Math.max(0, Math.round((endAt.getTime() - startAt.getTime()) / 60000))
        : null;

      const record = await tx.downtimeRecord.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          assetId: input.assetId,
          breakdownId: input.breakdownId ?? null,
          category: input.category,
          startAt,
          endAt,
          durationMinutes,
          affectedUnits: input.affectedUnits ?? null,
          affectedSpaces: input.affectedSpaces ?? null,
          serviceDisruption: input.serviceDisruption ?? null,
          notes: input.notes ?? null,
          createdBy: ctx.userId,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "DOWNTIME_RECORDED",
        entityType: "DowntimeRecord",
        entityId: record.id,
        metadata: { assetId: input.assetId, category: input.category },
      });

      return record;
    });
  }

  // =========================================================================
  // COST REFERENCES — per-WO upsert
  // =========================================================================

  async upsertCostReference(ctx: ServerAuthContext, input: {
    workOrderId: string;
    labourCostInr: number;
    materialCostInr: number;
    vendorCostInr: number;
    budgetReference?: string;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const wo = await tx.workOrder.findFirst({
        where: { id: input.workOrderId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!wo) {
        throw new NotFoundException({ code: "WO_NOT_FOUND", message: "Work order not found" });
      }

      const totalCostInr =
        Math.round((input.labourCostInr + input.materialCostInr + input.vendorCostInr) * 100) / 100;

      const costRef = await tx.maintenanceCostReference.upsert({
        where: { workOrderId: input.workOrderId },
        create: {
          tenantId,
          workOrderId: input.workOrderId,
          labourCostInr: input.labourCostInr,
          materialCostInr: input.materialCostInr,
          vendorCostInr: input.vendorCostInr,
          totalCostInr,
          budgetReference: input.budgetReference ?? null,
        },
        update: {
          labourCostInr: input.labourCostInr,
          materialCostInr: input.materialCostInr,
          vendorCostInr: input.vendorCostInr,
          totalCostInr,
          budgetReference: input.budgetReference ?? undefined,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "MAINTENANCE_COST_REFERENCE_UPSERTED",
        entityType: "MaintenanceCostReference",
        entityId: costRef.id,
        metadata: { workOrderId: input.workOrderId, totalCostInr },
      });

      return costRef;
    });
  }

  // =========================================================================
  // TECHNICIAN PROFILES & METER READINGS — READ
  // =========================================================================

  async listTechnicianProfiles(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.technicianProfile.findMany({
        where: { tenantId },
        include: {
          user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          assignedTeam: { select: { id: true, name: true, code: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
    );
  }

  async listMeterReadings(ctx: ServerAuthContext, meterId: string, filters?: {
    from?: Date;
    to?: Date;
    take?: number;
  }) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const meter = await tx.maintenanceMeter.findFirst({
        where: { id: meterId, tenantId },
        select: { id: true },
      });
      if (!meter) {
        throw new NotFoundException({ code: "METER_NOT_FOUND", message: "Meter not found" });
      }

      return tx.meterReading.findMany({
        where: {
          tenantId,
          meterId,
          ...(filters?.from || filters?.to
            ? { readingAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } }
            : {}),
        },
        orderBy: { readingAt: "desc" },
        take: filters?.take ?? 100,
      });
    });
  }

  // =========================================================================
  // MAINTENANCE DASHBOARD — KPIs
  // =========================================================================

  async getMaintenanceDashboard(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const scope = propertyScopeWhere(ctx);
    const propFilter = propertyId ? { propertyId } : {};
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        woByStatus,
        overdueCount,
        pendingVerification,
        pendingMaterials,
        pendingPermits,
        pendingDispatches,
        dueOccurrences,
        generatedOccurrences,
        overdueOccurrences,
        meterAlerts,
        downtimeAgg,
        breakdowns30d,
        completedWos30d,
      ] = await Promise.all([
        tx.workOrder.groupBy({
          by: ["status"],
          where: { tenantId, ...scope, ...propFilter, status: { notIn: [WorkOrderStatus.CLOSED, WorkOrderStatus.CANCELLED] } },
          _count: { _all: true },
        }),
        tx.workOrder.count({
          where: {
            tenantId, ...scope, ...propFilter,
            slaDueAt: { lt: now },
            status: { notIn: [WorkOrderStatus.COMPLETED, WorkOrderStatus.CLOSED, WorkOrderStatus.CANCELLED, WorkOrderStatus.VERIFIED] },
          },
        }),
        tx.workOrder.count({
          where: { tenantId, ...scope, ...propFilter, status: WorkOrderStatus.PENDING_VERIFICATION },
        }),
        tx.workOrderMaterial.count({
          where: { tenantId, status: MaterialRequestStatus.REQUESTED, workOrder: { ...scope, ...propFilter } },
        }),
        tx.safetyPermit.count({
          where: { tenantId, status: { in: [WorkPermitStatus.DRAFT, WorkPermitStatus.SUBMITTED] }, ...scope, ...propFilter },
        }),
        tx.workOrderDispatch.count({
          where: {
            tenantId,
            status: DispatchStatus.PENDING,
            ...(hasAnyPermission(ctx.permissions, [PERMISSIONS.WORK_ORDER_MANAGE, PERMISSIONS.WORK_ORDER_ASSIGN])
              ? {}
              : { technicianId: ctx.userId }),
          },
        }),
        tx.maintenanceOccurrence.count({
          where: { tenantId, status: "PENDING", dueAt: { lte: now }, ...scope, ...propFilter },
        }),
        tx.maintenanceOccurrence.count({
          where: { tenantId, status: "GENERATED", scheduledAt: { gte: thirtyDaysAgo }, ...scope, ...propFilter },
        }),
        tx.maintenanceOccurrence.count({
          where: {
            tenantId, status: "PENDING", dueAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) }, ...scope, ...propFilter,
          },
        }),
        tx.maintenanceMeter.count({
          where: {
            tenantId, isActive: true,
            ...(propertyId ? { propertyId } : {}),
            thresholdWarning: { not: null },
          },
        }).then(async (total) => {
          const alerting = await tx.maintenanceMeter.findMany({
            where: {
              tenantId, isActive: true,
              ...(propertyId ? { propertyId } : {}),
              thresholdWarning: { not: null },
              currentReading: { not: null },
            },
            select: { currentReading: true, thresholdWarning: true },
          });
          const over = alerting.filter(
            (m) => m.currentReading !== null && m.thresholdWarning !== null && Number(m.currentReading) >= Number(m.thresholdWarning)
          ).length;
          return { total, alerting: over };
        }),
        tx.downtimeRecord.aggregate({
          where: { tenantId, deletedAt: null, ...scope, ...propFilter, startAt: { gte: thirtyDaysAgo } },
          _sum: { durationMinutes: true },
          _count: { _all: true },
        }),
        tx.maintenanceBreakdown.count({
          where: { tenantId, deletedAt: null, ...scope, ...propFilter, detectedAt: { gte: thirtyDaysAgo } },
        }),
        tx.workOrder.count({
          where: { tenantId, ...scope, ...propFilter, status: WorkOrderStatus.COMPLETED, actualEndAt: { gte: thirtyDaysAgo } },
        }),
      ]);

      // Average completion time (hours) for WOs completed in last 30 days
      const completedRows = await tx.workOrder.findMany({
        where: {
          tenantId, ...scope, ...propFilter,
          status: WorkOrderStatus.COMPLETED,
          actualEndAt: { gte: thirtyDaysAgo },
          actualStartAt: { not: null },
        },
        select: { actualStartAt: true, actualEndAt: true },
        take: 500,
      });
      const avgCompletionHours = completedRows.length
        ? completedRows.reduce((sum, w) => {
            const start = w.actualStartAt?.getTime();
            const end = w.actualEndAt?.getTime();
            return start && end ? sum + (end - start) / 3600000 : sum;
          }, 0) / completedRows.length
        : null;

      const openByStatus: Record<string, number> = {};
      for (const row of woByStatus) {
        openByStatus[row.status] = row._count._all;
      }

      const pmCompliance =
        generatedOccurrences + overdueOccurrences > 0
          ? Math.round((generatedOccurrences / (generatedOccurrences + overdueOccurrences)) * 100)
          : null;

      return {
        generatedAt: now.toISOString(),
        scope: propertyId ? { propertyId } : { tenantId },
        workOrders: {
          openByStatus,
          totalOpen: woByStatus.reduce((s, r) => s + r._count._all, 0),
          overdue: overdueCount,
          pendingVerification,
          completedLast30d: completedWos30d,
          avgCompletionHours: avgCompletionHours !== null ? Math.round(avgCompletionHours * 10) / 10 : null,
        },
        preventiveMaintenance: {
          dueOccurrences,
          overdueOccurrences,
          generatedLast30d: generatedOccurrences,
          compliancePercent: pmCompliance,
        },
        operations: {
          pendingDispatches,
          pendingMaterialApprovals: pendingMaterials,
          pendingSafetyPermits: pendingPermits,
          breakdownsLast30d: breakdowns30d,
          downtimeMinutesLast30d: downtimeAgg._sum.durationMinutes ?? 0,
          downtimeEventsLast30d: downtimeAgg._count._all,
        },
        meters: {
          tracked: meterAlerts.total,
          alerting: meterAlerts.alerting,
        },
      };
    });
  }
}
