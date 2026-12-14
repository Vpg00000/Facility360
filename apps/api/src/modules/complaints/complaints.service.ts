import crypto from "crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ComplaintPriority, ComplaintStatus } from "@facility360/database";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
import {
  CreateComplaintInput,
  UpdateComplaintStatusInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

const SLA_HOURS_BY_PRIORITY: Record<ComplaintPriority, number> = {
  URGENT: 4,
  HIGH: 12,
  MEDIUM: 24,
  LOW: 72,
};

const ALLOWED_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  OPEN: ["ACKNOWLEDGED", "IN_PROGRESS", "RESOLVED"],
  ACKNOWLEDGED: ["IN_PROGRESS", "RESOLVED"],
  IN_PROGRESS: ["PENDING_VERIFICATION", "RESOLVED"],
  PENDING_VERIFICATION: ["IN_PROGRESS", "RESOLVED"],
  RESOLVED: ["CLOSED", "REOPENED"],
  REOPENED: ["IN_PROGRESS", "RESOLVED"],
  CLOSED: ["REOPENED"],
};

@Injectable()
export class ComplaintsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async createComplaint(ctx: ServerAuthContext, input: CreateComplaintInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const priority = input.priority as ComplaintPriority;
    const slaHours = SLA_HOURS_BY_PRIORITY[priority] ?? 24;
    const ticketNumber = `CMP-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;

    const complaint = await this.prisma.withTenant(tenantId, async (tx) => {
      const prop = await tx.property.findFirst({
        where: { id: input.propertyId, tenantId, deletedAt: null },
      });
      if (!prop) {
        throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Property not found" });
      }

      return tx.complaint.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId ?? null,
          categoryId: input.categoryId ?? null,
          reportedById: ctx.userId,
          ticketNumber,
          title: input.title,
          description: input.description,
          priority,
          status: ComplaintStatus.OPEN,
          slaDueAt: new Date(Date.now() + slaHours * 60 * 60 * 1000),
        },
        include: {
          property: { select: { id: true, name: true } },
          unit: { select: { id: true, unitNumber: true } },
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "COMPLAINT_CREATED",
      entityType: "Complaint",
      entityId: complaint.id,
      metadata: { ticketNumber: complaint.ticketNumber, priority },
    });

    return complaint;
  }

  async listComplaints(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const canTriage = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.COMPLAINT_ASSIGN,
      PERMISSIONS.COMPLAINT_APPROVE,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.complaint.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(canTriage ? {} : { reportedById: ctx.userId }),
        },
        include: {
          property: { select: { id: true, name: true } },
          unit: { select: { id: true, unitNumber: true } },
          category: { select: { id: true, name: true } },
          reportedBy: { select: { id: true, profile: { select: { fullName: true } } } },
          assignedTo: { select: { id: true, profile: { select: { fullName: true } } } },
          comments: { orderBy: { createdAt: "asc" } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async transitionStatus(
    ctx: ServerAuthContext,
    id: string,
    input: UpdateComplaintStatusInput
  ) {
    const tenantId = requireTenantId(ctx);
    const nextStatus = input.status as ComplaintStatus;

    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const complaint = await tx.complaint.findFirst({
        where: { id, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!complaint) {
        throw new NotFoundException({ code: "COMPLAINT_NOT_FOUND", message: "Complaint not found" });
      }

      const canTriage = hasAnyPermission(ctx.permissions, [
        PERMISSIONS.COMPLAINT_ASSIGN,
        PERMISSIONS.COMPLAINT_APPROVE,
      ]);

      // Reporters can confirm closure or reopen; only staff/managers can move operational states
      if (!canTriage) {
        if (
          complaint.reportedById !== ctx.userId ||
          (nextStatus !== ComplaintStatus.CLOSED && nextStatus !== ComplaintStatus.REOPENED)
        ) {
          throw new ForbiddenException({
            code: "COMPLAINT_ACTION_FORBIDDEN",
            message: "Only property staff may transition operational complaint states",
          });
        }
      }

      const allowed = ALLOWED_TRANSITIONS[complaint.status] ?? [];
      if (!allowed.includes(nextStatus)) {
        throw new BadRequestException({
          code: "INVALID_STATE_TRANSITION",
          message: `Cannot transition complaint from ${complaint.status} to ${nextStatus}`,
        });
      }

      return tx.complaint.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(input.assignedToId ? { assignedToId: input.assignedToId } : {}),
          ...(input.resolutionNotes ? { resolutionNotes: input.resolutionNotes } : {}),
          ...(input.rating !== undefined ? { rating: input.rating } : {}),
          ...(input.feedback ? { feedback: input.feedback } : {}),
          ...(nextStatus === ComplaintStatus.RESOLVED ? { resolvedAt: new Date() } : {}),
          ...(nextStatus === ComplaintStatus.CLOSED ? { closedAt: new Date() } : {}),
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: `COMPLAINT_${nextStatus}`,
      entityType: "Complaint",
      entityId: updated.id,
      metadata: { ticketNumber: updated.ticketNumber },
    });

    return updated;
  }

  async addComment(ctx: ServerAuthContext, id: string, body: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const complaint = await tx.complaint.findFirst({
        where: { id, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!complaint) {
        throw new NotFoundException({ code: "COMPLAINT_NOT_FOUND", message: "Complaint not found" });
      }
      return tx.complaintComment.create({
        data: {
          tenantId,
          complaintId: id,
          authorId: ctx.userId,
          body,
        },
      });
    });
  }
}
