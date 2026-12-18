import crypto from "crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  ApprovalStatus,
  EscalationLevel,
  MaintenancePriority,
  Prisma,
  SLAStatus,
  TicketPriority,
  TicketStatus,
  WorkOrderStatus,
  WorkOrderType,
} from "@facility360/database";
import {
  AssignTicketInput,
  CreateTicketApprovalInput,
  CreateTicketAttachmentInput,
  CreateTicketInput,
  CreateTicketMessageInput,
  CreateTicketRelationInput,
  CreateCsatResponseInput,
  TransitionTicketInput,
  UpdateTicketApprovalInput,
} from "@facility360/validation";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { HelpdeskConfigService } from "./helpdesk-config.service";

const TICKET_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  DRAFT: ["SUBMITTED", "CANCELLED"],
  SUBMITTED: ["OPEN", "TRIAGED", "ASSIGNED", "IN_PROGRESS", "PENDING_APPROVAL", "CANCELLED", "REJECTED"],
  OPEN: ["TRIAGED", "ASSIGNED", "IN_PROGRESS", "PENDING_APPROVAL", "ON_HOLD", "CANCELLED", "REJECTED"],
  TRIAGED: ["ASSIGNED", "IN_PROGRESS", "PENDING_APPROVAL", "ON_HOLD", "CANCELLED", "REJECTED"],
  PENDING_APPROVAL: ["APPROVED", "REJECTED", "ON_HOLD"],
  APPROVED: ["ASSIGNED", "IN_PROGRESS", "ON_HOLD", "CANCELLED"],
  ASSIGNED: ["IN_PROGRESS", "WAITING_FOR_REQUESTER", "WAITING_FOR_VENDOR", "WAITING_FOR_PARTS", "WAITING_FOR_EXTERNAL_TEAM", "ON_HOLD", "RESOLVED", "CANCELLED"],
  IN_PROGRESS: ["WAITING_FOR_REQUESTER", "WAITING_FOR_VENDOR", "WAITING_FOR_PARTS", "WAITING_FOR_EXTERNAL_TEAM", "ON_HOLD", "RESOLVED", "CANCELLED"],
  WAITING_FOR_REQUESTER: ["IN_PROGRESS", "CANCELLED"],
  WAITING_FOR_VENDOR: ["IN_PROGRESS", "ON_HOLD", "CANCELLED"],
  WAITING_FOR_PARTS: ["IN_PROGRESS", "ON_HOLD", "CANCELLED"],
  WAITING_FOR_EXTERNAL_TEAM: ["IN_PROGRESS", "ON_HOLD", "CANCELLED"],
  ON_HOLD: ["IN_PROGRESS", "ASSIGNED", "CANCELLED", "RESOLVED"],
  RESOLVED: ["PENDING_CONFIRMATION", "CLOSED", "REOPENED"],
  PENDING_CONFIRMATION: ["CLOSED", "REOPENED", "IN_PROGRESS"],
  CLOSED: ["REOPENED"],
  REOPENED: ["OPEN", "ASSIGNED", "IN_PROGRESS", "CANCELLED"],
  CANCELLED: [],
  REJECTED: [],
};

const PAUSE_STATUSES: TicketStatus[] = [
  "WAITING_FOR_REQUESTER",
  "WAITING_FOR_VENDOR",
  "WAITING_FOR_PARTS",
  "WAITING_FOR_EXTERNAL_TEAM",
  "ON_HOLD",
];

const DEFAULT_SLA_MINUTES: Record<TicketPriority, { response: number; resolution: number }> = {
  CRITICAL: { response: 15, resolution: 240 },
  URGENT: { response: 30, resolution: 360 },
  HIGH: { response: 60, resolution: 720 },
  NORMAL: { response: 120, resolution: 1440 },
  LOW: { response: 240, resolution: 4320 },
};

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly helpdeskConfig: HelpdeskConfigService
  ) {}

  private async pickTeamAgent(
    tx: Prisma.TransactionClient,
    tenantId: string,
    teamId: string,
    assignmentMode: string
  ): Promise<string | null> {
    const members = await tx.supportTeamMember.findMany({
      where: { tenantId, teamId, isActive: true },
      orderBy: { joinedAt: "asc" },
    });
    if (!members.length) return null;

    const openCounts = await tx.ticket.groupBy({
      by: ["assignedAgentId"],
      where: {
        tenantId,
        assignedAgentId: { in: members.map((m) => m.userId) },
        status: { notIn: ["RESOLVED", "CLOSED", "CANCELLED", "REJECTED"] },
        deletedAt: null,
      },
      _count: { _all: true },
    });
    const countMap = new Map<string, number>();
    for (const row of openCounts) {
      if (row.assignedAgentId) countMap.set(row.assignedAgentId, row._count._all);
    }

    const eligible = members.filter((m) => (countMap.get(m.userId) ?? 0) < m.maxConcurrentTickets);
    if (!eligible.length) return null;

    if (assignmentMode === "LEAST_LOADED") {
      eligible.sort((a, b) => (countMap.get(a.userId) ?? 0) - (countMap.get(b.userId) ?? 0));
      return eligible[0].userId;
    }

    if (assignmentMode === "ROUND_ROBIN") {
      const lastAssignment = await tx.ticketAssignment.findFirst({
        where: { tenantId, assignedTeamId: teamId, assignedAgentId: { not: null } },
        orderBy: { createdAt: "desc" },
      });
      if (lastAssignment?.assignedAgentId) {
        const idx = eligible.findIndex((m) => m.userId === lastAssignment.assignedAgentId);
        if (idx >= 0) {
          return eligible[(idx + 1) % eligible.length].userId;
        }
      }
    }

    return eligible[0].userId;
  }

  async createTicket(ctx: ServerAuthContext, input: CreateTicketInput) {
    const tenantId = requireTenantId(ctx);
    if (!input.propertyId) {
      throw new BadRequestException({
        code: "PROPERTY_REQUIRED",
        message: "A property is required for tenant helpdesk tickets",
      });
    }
    assertPropertyAccess(ctx, input.propertyId);

    const ticketNumber = `TKT-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

    const ticket = await this.prisma.withTenant(tenantId, async (tx) => {
      const property = await tx.property.findFirst({
        where: { id: input.propertyId, tenantId, deletedAt: null },
      });
      if (!property) {
        throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Property not found" });
      }

      let resolvedCategoryId = input.categoryId ?? null;
      let resolvedSubcategoryId = input.subcategoryId ?? null;
      let resolvedPriority: TicketPriority = (input.priority as TicketPriority) ?? "NORMAL";
      let resolvedSlaPolicyId: string | null = null;
      let resolvedTeamId: string | null = null;
      let approvalRequired = false;

      if (input.catalogueItemId) {
        const item = await tx.serviceCatalogueItem.findFirst({
          where: { id: input.catalogueItemId, tenantId, isActive: true, deletedAt: null },
        });
        if (!item) {
          throw new BadRequestException({
            code: "CATALOGUE_ITEM_NOT_FOUND",
            message: "Service catalogue item not found",
          });
        }
        resolvedCategoryId = resolvedCategoryId ?? item.categoryId;
        resolvedSubcategoryId = resolvedSubcategoryId ?? item.subcategoryId;
        resolvedPriority =
          input.priority && input.priority !== "NORMAL" ? input.priority : item.defaultPriority;
        resolvedSlaPolicyId = item.defaultSlaPolicyId;
        resolvedTeamId = item.assignmentTeamId;
        approvalRequired = item.approvalRequired;
      }

      if (resolvedSubcategoryId) {
        const sub = await tx.ticketSubcategory.findFirst({
          where: { id: resolvedSubcategoryId, tenantId, isActive: true, deletedAt: null },
        });
        if (!sub) {
          throw new BadRequestException({
            code: "TICKET_SUBCATEGORY_NOT_FOUND",
            message: "Ticket subcategory not found",
          });
        }
        resolvedCategoryId = resolvedCategoryId ?? sub.categoryId;
        resolvedSlaPolicyId = resolvedSlaPolicyId ?? sub.defaultSlaPolicyId;
        approvalRequired = approvalRequired || sub.approvalRequired;
        if (!input.priority && sub.defaultPriority) {
          resolvedPriority = sub.defaultPriority;
        }
      }

      if (resolvedCategoryId) {
        const category = await tx.ticketCategory.findFirst({
          where: { id: resolvedCategoryId, tenantId, isActive: true, domain: "TENANT_HELPDESK" },
        });
        if (!category) {
          throw new BadRequestException({
            code: "TICKET_CATEGORY_NOT_FOUND",
            message: "Ticket category not found",
          });
        }
        resolvedSlaPolicyId = resolvedSlaPolicyId ?? category.defaultSlaPolicyId;
        approvalRequired = approvalRequired || category.approvalRequired;
      }

      // Resolve SLA policy if not set from catalogue/category
      if (!resolvedSlaPolicyId) {
        const fallbackPolicy = await tx.slaPolicy.findFirst({
          where: {
            tenantId,
            domain: "TENANT_HELPDESK",
            isActive: true,
            deletedAt: null,
            applicablePriorities: { has: resolvedPriority },
          },
          orderBy: { version: "desc" },
        });
        resolvedSlaPolicyId = fallbackPolicy?.id ?? null;
      }

      const policy = resolvedSlaPolicyId
        ? await tx.slaPolicy.findUnique({ where: { id: resolvedSlaPolicyId } })
        : null;

      const now = new Date();
      const defaults = DEFAULT_SLA_MINUTES[resolvedPriority] ?? DEFAULT_SLA_MINUTES.NORMAL;
      const firstRespMin = policy?.firstResponseTargetMinutes ?? defaults.response;
      const resolutionMin = policy?.resolutionTargetMinutes ?? defaults.resolution;
      const ackMin = policy?.acknowledgementTargetMinutes ?? Math.min(firstRespMin, 60);
      const assignMin = policy?.assignmentTargetMinutes ?? Math.min(firstRespMin * 2, 120);

      const firstResponseTarget = new Date(now.getTime() + firstRespMin * 60_000);
      const resolutionTarget = new Date(now.getTime() + resolutionMin * 60_000);
      const acknowledgementTarget = new Date(now.getTime() + ackMin * 60_000);
      const assignmentTarget = new Date(now.getTime() + assignMin * 60_000);

      let autoAgentId: string | null = null;
      if (resolvedTeamId) {
        const team = await tx.supportTeam.findFirst({
          where: { id: resolvedTeamId, tenantId, isActive: true },
        });
        if (team && team.assignmentMode !== "MANUAL") {
          autoAgentId = await this.pickTeamAgent(tx, tenantId, team.id, team.assignmentMode);
        }
      }

      const initialStatus: TicketStatus = approvalRequired
        ? "PENDING_APPROVAL"
        : autoAgentId
          ? "ASSIGNED"
          : "SUBMITTED";

      const created = await tx.ticket.create({
        data: {
          tenantId,
          domain: "TENANT_HELPDESK",
          propertyId: input.propertyId,
          siteId: input.siteId ?? null,
          buildingId: input.buildingId ?? null,
          floorId: input.floorId ?? null,
          unitId: input.unitId ?? null,
          departmentId: input.departmentId ?? null,
          businessUnitId: input.businessUnitId ?? null,
          categoryId: resolvedCategoryId,
          subcategoryId: resolvedSubcategoryId,
          catalogueItemId: input.catalogueItemId ?? null,
          ticketNumber,
          type: input.type,
          title: input.title,
          description: input.description,
          priority: resolvedPriority,
          severity: input.severity ?? "MINOR",
          impact: input.impact ?? "UNIT",
          urgency: input.urgency ?? "NORMAL",
          status: initialStatus,
          channel: input.channel,
          sourceReference: input.sourceReference ?? null,
          customFieldsJson: (input.customFieldsJson as Prisma.InputJsonValue | undefined) ?? undefined,
          tags: input.tags ?? [],
          assetId: (input as { assetId?: string }).assetId ?? null,
          vendorId: (input as { vendorId?: string }).vendorId ?? null,
          requesterUserId: ctx.userId,
          createdOnBehalfOfUserId: input.createdOnBehalfOfUserId ?? null,
          assignedTeamId: resolvedTeamId,
          assignedAgentId: autoAgentId,
          assignedAt: autoAgentId ? now : null,
          slaPolicyId: resolvedSlaPolicyId,
          firstResponseTarget,
          resolutionTarget,
          acknowledgementTarget,
          assignmentTarget,
          slaStatus: "ON_TRACK",
          approvalStatus: approvalRequired ? "PENDING" : null,
          approvalRequestedAt: approvalRequired ? now : null,
          createdBy: ctx.userId,
        },
      });

      if (resolvedSlaPolicyId) {
        await tx.slaTracking.create({
          data: {
            tenantId,
            ticketId: created.id,
            slaPolicyId: resolvedSlaPolicyId,
            firstResponseTarget,
            resolutionTarget,
            acknowledgementTarget,
            assignmentTarget,
            status: "ON_TRACK",
          },
        });
      }

      if (autoAgentId && resolvedTeamId) {
        await tx.ticketAssignment.create({
          data: {
            tenantId,
            ticketId: created.id,
            assignedTeamId: resolvedTeamId,
            assignedAgentId: autoAgentId,
            assignedById: ctx.userId,
            assignmentMode: "AUTO_ROUTE",
            reason: "Auto-routed on ticket creation",
          },
        });
      }

      await tx.ticketStatusHistory.create({
        data: {
          tenantId,
          ticketId: created.id,
          fromStatus: null,
          toStatus: initialStatus,
          changedById: ctx.userId,
          reason: approvalRequired ? "Ticket submitted (approval required)" : "Ticket submitted",
        },
      });

      await this.helpdeskConfig.evaluateAutomationRules(tx, tenantId, "TICKET_CREATED", created);

      return (await tx.ticket.findUnique({ where: { id: created.id } })) ?? created;
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "TICKET_CREATED",
      entityType: "Ticket",
      entityId: ticket.id,
      metadata: { ticketNumber: ticket.ticketNumber, type: ticket.type },
    });

    return ticket;
  }

  async listTickets(
    ctx: ServerAuthContext,
    filters: { propertyId?: string; status?: string; priority?: string; assignedTeamId?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    if (filters.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    const canManage = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.COMPLAINT_ASSIGN,
      PERMISSIONS.COMPLAINT_APPROVE,
    ]);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ticket.findMany({
        where: {
          tenantId,
          domain: "TENANT_HELPDESK",
          deletedAt: null,
          ...(filters.propertyId ? { propertyId: filters.propertyId } : propertyScopeWhere(ctx)),
          ...(filters.status ? { status: filters.status as TicketStatus } : {}),
          ...(filters.priority ? { priority: filters.priority as TicketPriority } : {}),
          ...(filters.assignedTeamId ? { assignedTeamId: filters.assignedTeamId } : {}),
          ...(canManage ? {} : { requesterUserId: ctx.userId }),
        },
        include: {
          property: { select: { id: true, name: true } },
          unit: { select: { id: true, unitNumber: true } },
          assignedTeam: { select: { id: true, name: true, code: true } },
          assignedAgent: { select: { id: true, profile: { select: { fullName: true } } } },
          category: { select: { id: true, name: true, code: true } },
          subcategory: { select: { id: true, name: true, code: true } },
          slaPolicy: { select: { id: true, name: true, code: true } },
          _count: { select: { messages: true, attachments: true, approvals: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
    );
  }

  async getTicket(ctx: ServerAuthContext, ticketId: string) {
    const tenantId = requireTenantId(ctx);
    const canManage = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.COMPLAINT_ASSIGN,
      PERMISSIONS.COMPLAINT_APPROVE,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: {
          id: ticketId,
          tenantId,
          domain: "TENANT_HELPDESK",
          deletedAt: null,
          ...propertyScopeWhere(ctx),
        },
        include: {
          property: true,
          unit: true,
          category: true,
          subcategory: true,
          catalogueItem: true,
          assignedTeam: true,
          assignedAgent: { include: { profile: true } },
          requesterUser: { include: { profile: true } },
          slaPolicy: true,
          slaTrackings: true,
          workOrder: { select: { id: true, woNumber: true, status: true } },
          messages: {
            where: canManage ? { deletedAt: null } : { deletedAt: null, isInternal: false },
            include: { author: { include: { profile: true } }, attachments: true },
            orderBy: { createdAt: "asc" },
          },
          internalNotes: canManage
            ? {
                where: { deletedAt: null },
                include: { author: { include: { profile: true } } },
                orderBy: { createdAt: "asc" },
              }
            : false,
          statusHistory: { include: { changedBy: { include: { profile: true } } }, orderBy: { createdAt: "asc" } },
          approvals: {
            include: {
              approver: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
            },
            orderBy: { requestedAt: "desc" },
          },
          relations: {
            include: {
              targetTicket: { select: { id: true, ticketNumber: true, title: true, status: true } },
            },
          },
          escalations: { orderBy: { triggeredAt: "desc" } },
          attachments: { where: canManage ? { deletedAt: null } : { isPublic: true, deletedAt: null } },
          csat: true,
        },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });
      if (!canManage && ticket.requesterUserId !== ctx.userId) {
        throw new ForbiddenException({ code: "TICKET_ACCESS_DENIED", message: "You cannot view this ticket" });
      }
      return ticket;
    });
  }

  async transitionTicket(ctx: ServerAuthContext, ticketId: string, input: TransitionTicketInput) {
    const tenantId = requireTenantId(ctx);
    const canManage = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.COMPLAINT_ASSIGN,
      PERMISSIONS.COMPLAINT_APPROVE,
    ]);
    const requesterAllowed = input.status === "CLOSED" || input.status === "REOPENED";
    if (!canManage && !requesterAllowed) {
      throw new ForbiddenException({
        code: "TICKET_ACTION_FORBIDDEN",
        message: "Only support staff can transition tickets",
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });
      if (!canManage && ticket.requesterUserId !== ctx.userId) {
        throw new ForbiddenException({ code: "TICKET_ACCESS_DENIED", message: "You cannot update this ticket" });
      }

      const fromStatus = ticket.status;
      const allowed = TICKET_TRANSITIONS[fromStatus] ?? [];
      if (!allowed.includes(input.status)) {
        throw new BadRequestException({
          code: "INVALID_STATE_TRANSITION",
          message: `Cannot transition ticket from ${fromStatus} to ${input.status}`,
        });
      }

      const now = new Date();
      const shouldPause = PAUSE_STATUSES.includes(input.status);
      const wasPaused = PAUSE_STATUSES.includes(fromStatus) && ticket.slaPausedAt !== null;
      const reasonText = (input as { reason?: string; resolutionCategory?: string; resolutionSummary?: string; resolutionCode?: string; closureReason?: string });

      let slaStatusUpdate: SLAStatus | undefined;
      let nextResolutionTarget = ticket.resolutionTarget;
      let nextFirstResponseTarget = ticket.firstResponseTarget;

      if (shouldPause && !ticket.slaPausedAt) {
        slaStatusUpdate = "PAUSED";
        await tx.slaTracking.updateMany({
          where: { ticketId, tenantId },
          data: { status: "PAUSED", pausedAt: now, pauseReason: input.reason ?? input.status },
        });
      } else if (!shouldPause && wasPaused && ticket.slaPausedAt) {
        const pausedMins = Math.max(0, Math.round((now.getTime() - ticket.slaPausedAt.getTime()) / 60_000));
        if (nextResolutionTarget) {
          nextResolutionTarget = new Date(nextResolutionTarget.getTime() + pausedMins * 60_000);
        }
        if (nextFirstResponseTarget && !ticket.firstResponseAt) {
          nextFirstResponseTarget = new Date(nextFirstResponseTarget.getTime() + pausedMins * 60_000);
        }
        slaStatusUpdate = "ON_TRACK";
        await tx.slaTracking.updateMany({
          where: { ticketId, tenantId },
          data: {
            status: "ON_TRACK",
            pausedAt: null,
            pauseReason: null,
            totalPausedMinutes: { increment: pausedMins },
            resolutionTarget: nextResolutionTarget,
            firstResponseTarget: nextFirstResponseTarget,
          },
        });
      }

      if (input.status === "RESOLVED" || input.status === "CLOSED") {
        await tx.slaTracking.updateMany({
          where: { ticketId, tenantId },
          data: { resolvedAt: now },
        });
      }

      const updated = await tx.ticket.update({
        where: { id: ticketId },
        data: {
          status: input.status,
          firstResponseAt: ticket.firstResponseAt ?? (canManage ? now : null),
          acknowledgedAt: ticket.acknowledgedAt ?? (canManage ? now : null),
          slaPausedAt: shouldPause ? ticket.slaPausedAt ?? now : null,
          slaPauseReason: shouldPause ? input.reason ?? input.status : null,
          slaStatus: slaStatusUpdate ?? ticket.slaStatus,
          resolutionTarget: nextResolutionTarget,
          firstResponseTarget: nextFirstResponseTarget,
          ...(input.status === "RESOLVED"
            ? {
                resolvedAt: now,
                resolvedById: ctx.userId,
                resolutionCategory: reasonText.resolutionCategory ?? ticket.resolutionCategory,
                resolutionSummary: reasonText.resolutionSummary ?? ticket.resolutionSummary,
                resolutionCode: reasonText.resolutionCode ?? ticket.resolutionCode,
              }
            : {}),
          ...(input.status === "CLOSED" ? { closedAt: now, closureReason: reasonText.closureReason } : {}),
          ...(input.status === "REOPENED" ? { resolvedAt: null, closedAt: null } : {}),
        },
      });

      await tx.ticketStatusHistory.create({
        data: {
          tenantId,
          ticketId,
          fromStatus,
          toStatus: input.status,
          changedById: ctx.userId,
          reason: input.reason ?? null,
        },
      });

      await this.helpdeskConfig.evaluateAutomationRules(tx, tenantId, "STATUS_CHANGED", updated);

      return updated;
    });
  }

  async assignTicket(ctx: ServerAuthContext, ticketId: string, input: AssignTicketInput) {
    const tenantId = requireTenantId(ctx);
    if (!hasAnyPermission(ctx.permissions, [PERMISSIONS.COMPLAINT_ASSIGN, PERMISSIONS.COMPLAINT_APPROVE])) {
      throw new ForbiddenException({
        code: "TICKET_ACTION_FORBIDDEN",
        message: "Only support staff can assign tickets",
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });

      let resolvedAgentId = input.assignedAgentId ?? null;
      let assignmentMode = input.assignedTeamId ? "MANUAL_TEAM" : "MANUAL_AGENT";

      if (input.assignedTeamId) {
        const team = await tx.supportTeam.findFirst({
          where: { id: input.assignedTeamId, tenantId, isActive: true, deletedAt: null },
        });
        if (!team) {
          throw new BadRequestException({ code: "SUPPORT_TEAM_NOT_FOUND", message: "Support team not found" });
        }
        if (!resolvedAgentId && team.assignmentMode !== "MANUAL") {
          resolvedAgentId = await this.pickTeamAgent(tx, tenantId, team.id, team.assignmentMode);
          assignmentMode = team.assignmentMode;
        }
      }

      if (resolvedAgentId) {
        const agent = await tx.supportTeamMember.findFirst({
          where: {
            tenantId,
            userId: resolvedAgentId,
            isActive: true,
            ...(input.assignedTeamId ? { teamId: input.assignedTeamId } : {}),
          },
        });
        if (!agent) {
          throw new BadRequestException({
            code: "ASSIGNED_AGENT_NOT_FOUND",
            message: "Assigned agent is not an active team member",
          });
        }
      }

      const now = new Date();
      const updated = await tx.ticket.update({
        where: { id: ticketId },
        data: {
          assignedTeamId: input.assignedTeamId ?? ticket.assignedTeamId,
          assignedAgentId: resolvedAgentId ?? ticket.assignedAgentId,
          assignedAt: resolvedAgentId ? now : ticket.assignedAt,
          assignmentReason: input.reason ?? ticket.assignmentReason,
          status: "ASSIGNED",
        },
      });

      await tx.ticketAssignment.create({
        data: {
          tenantId,
          ticketId,
          assignedTeamId: input.assignedTeamId ?? null,
          assignedAgentId: resolvedAgentId,
          previousAgentId: ticket.assignedAgentId,
          previousTeamId: ticket.assignedTeamId,
          assignmentMode,
          reason: input.reason ?? null,
          assignedById: ctx.userId,
        },
      });

      await tx.ticketStatusHistory.create({
        data: {
          tenantId,
          ticketId,
          fromStatus: ticket.status,
          toStatus: "ASSIGNED",
          changedById: ctx.userId,
          reason: input.reason ?? `Assigned via ${assignmentMode}`,
        },
      });

      await this.helpdeskConfig.evaluateAutomationRules(tx, tenantId, "ASSIGNMENT_CHANGED", updated);

      return updated;
    });
  }

  async addMessage(ctx: ServerAuthContext, ticketId: string, input: CreateTicketMessageInput) {
    const tenantId = requireTenantId(ctx);
    const canManage = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.COMPLAINT_ASSIGN,
      PERMISSIONS.COMPLAINT_APPROVE,
    ]);
    if (input.isInternal && !canManage) {
      throw new ForbiddenException({
        code: "INTERNAL_NOTE_FORBIDDEN",
        message: "Only support staff can add internal notes",
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });
      if (!canManage && ticket.requesterUserId !== ctx.userId) {
        throw new ForbiddenException({ code: "TICKET_ACCESS_DENIED", message: "You cannot message this ticket" });
      }

      if (input.isInternal) {
        return tx.ticketInternalNote.create({
          data: {
            tenantId,
            ticketId,
            authorId: ctx.userId,
            body: input.body,
            visibility: "TEAM",
          },
        });
      }

      const msg = await tx.ticketMessage.create({
        data: {
          tenantId,
          ticketId,
          authorId: ctx.userId,
          body: input.body,
          isInternal: false,
        },
      });

      if (canManage && !ticket.firstResponseAt) {
        await tx.ticket.update({
          where: { id: ticketId },
          data: { firstResponseAt: new Date() },
        });
        await tx.slaTracking.updateMany({
          where: { ticketId, tenantId },
          data: { firstResponseAt: new Date() },
        });
      }

      return msg;
    });
  }

  async addAttachment(ctx: ServerAuthContext, ticketId: string, input: CreateTicketAttachmentInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });
      return tx.ticketAttachment.create({
        data: {
          tenantId,
          ticketId,
          messageId: input.messageId,
          internalNoteId: input.internalNoteId,
          fileName: input.fileName,
          fileSize: input.fileSize,
          mimeType: input.mimeType,
          storageKey: input.storageKey,
          fileHash: input.fileHash,
          uploadedById: ctx.userId,
          isPublic: input.isPublic ?? true,
        },
      });
    });
  }

  async requestApproval(ctx: ServerAuthContext, ticketId: string, input: CreateTicketApprovalInput) {
    const tenantId = requireTenantId(ctx);
    if (!hasAnyPermission(ctx.permissions, [PERMISSIONS.COMPLAINT_ASSIGN, PERMISSIONS.COMPLAINT_APPROVE])) {
      throw new ForbiddenException({ code: "APPROVAL_FORBIDDEN", message: "Only support staff can request approvals" });
    }
    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });

      const approval = await tx.ticketApproval.create({
        data: {
          tenantId,
          ticketId,
          requestedById: ctx.userId,
          approverId: input.approverId,
          approvalType: input.approvalType,
          status: "PENDING",
          estimatedCostInr: input.estimatedCostInr,
          approvalLimitInr: input.approvalLimitInr,
          reason: input.reason,
          expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined,
        },
      });

      await tx.ticket.update({
        where: { id: ticketId },
        data: {
          status: "PENDING_APPROVAL",
          approvalStatus: "PENDING",
          approvalRequestedAt: new Date(),
        },
      });

      return approval;
    });
  }

  async respondApproval(
    ctx: ServerAuthContext,
    ticketId: string,
    approvalId: string,
    input: UpdateTicketApprovalInput
  ) {
    const tenantId = requireTenantId(ctx);
    if (!hasAnyPermission(ctx.permissions, [PERMISSIONS.COMPLAINT_APPROVE])) {
      throw new ForbiddenException({ code: "APPROVAL_FORBIDDEN", message: "Missing approval permission" });
    }
    return this.prisma.withTenant(tenantId, async (tx) => {
      const approval = await tx.ticketApproval.findFirst({
        where: { id: approvalId, ticketId, tenantId },
      });
      if (!approval) throw new NotFoundException({ code: "APPROVAL_NOT_FOUND", message: "Approval not found" });
      if (approval.status !== "PENDING") {
        throw new BadRequestException({ code: "APPROVAL_ALREADY_DECIDED", message: "Approval already decided" });
      }

      const nextApprovalStatus: ApprovalStatus = input.status as ApprovalStatus;
      const updated = await tx.ticketApproval.update({
        where: { id: approvalId },
        data: {
          status: nextApprovalStatus,
          rejectionReason: input.rejectionReason,
          respondedAt: new Date(),
        },
      });

      await tx.ticket.update({
        where: { id: ticketId },
        data: {
          approvalStatus: nextApprovalStatus,
          approvedById: ctx.userId,
          approvedAt: new Date(),
          status: nextApprovalStatus === "APPROVED" ? "APPROVED" : "REJECTED",
        },
      });

      return updated;
    });
  }

  async addRelation(ctx: ServerAuthContext, ticketId: string, input: CreateTicketRelationInput) {
    const tenantId = requireTenantId(ctx);
    if (ticketId === input.targetTicketId) {
      throw new BadRequestException({ code: "SELF_RELATION_INVALID", message: "Cannot relate a ticket to itself" });
    }
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [src, dst] = await Promise.all([
        tx.ticket.findFirst({ where: { id: ticketId, tenantId, deletedAt: null } }),
        tx.ticket.findFirst({ where: { id: input.targetTicketId, tenantId, deletedAt: null } }),
      ]);
      if (!src || !dst) {
        throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Source or target ticket not found" });
      }

      const rel = await tx.ticketRelation.create({
        data: {
          tenantId,
          sourceTicketId: ticketId,
          targetTicketId: input.targetTicketId,
          relationType: input.relationType,
          createdById: ctx.userId,
        },
      });

      if (input.relationType === "DUPLICATE") {
        await tx.ticket.update({
          where: { id: ticketId },
          data: { duplicateOfId: input.targetTicketId },
        });
      } else if (input.relationType === "PARENT_CHILD") {
        await tx.ticket.update({
          where: { id: ticketId },
          data: { parentTicketId: input.targetTicketId },
        });
      }

      return rel;
    });
  }

  async convertToWorkOrder(
    ctx: ServerAuthContext,
    ticketId: string,
    input: { assetId?: string; type?: string; priority?: string; assignedToId?: string; notes?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!hasAnyPermission(ctx.permissions, [PERMISSIONS.COMPLAINT_ASSIGN, PERMISSIONS.WORK_ORDER_MANAGE])) {
      throw new ForbiddenException({ code: "WORKORDER_FORBIDDEN", message: "Cannot convert ticket to work order" });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });
      if (!ticket.propertyId) {
        throw new BadRequestException({ code: "PROPERTY_REQUIRED", message: "Ticket must belong to a property" });
      }
      if (ticket.workOrderId) {
        return tx.workOrder.findUnique({ where: { id: ticket.workOrderId } });
      }

      const priorityMap: Record<TicketPriority, MaintenancePriority> = {
        CRITICAL: "URGENT",
        URGENT: "URGENT",
        HIGH: "HIGH",
        NORMAL: "NORMAL",
        LOW: "LOW",
      };

      const woNumber = `WO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
        .randomBytes(2)
        .toString("hex")
        .toUpperCase()}`;

      const wo = await tx.workOrder.create({
        data: {
          tenantId,
          propertyId: ticket.propertyId,
          assetId: input.assetId ?? ticket.assetId ?? null,
          woNumber,
          title: ticket.title,
          description: input.notes ? `${ticket.description}\n\nNotes: ${input.notes}` : ticket.description,
          type: (input.type as WorkOrderType) ?? "CORRECTIVE",
          priority: (input.priority as MaintenancePriority) ?? priorityMap[ticket.priority],
          status: WorkOrderStatus.SUBMITTED,
          assignedToId: input.assignedToId ?? null,
        },
      });

      await tx.ticket.update({
        where: { id: ticketId },
        data: { workOrderId: wo.id },
      });

      return wo;
    });
  }

  async listCategories(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ticketCategory.findMany({
        where: { tenantId, deletedAt: null, isActive: true, domain: "TENANT_HELPDESK" },
        include: { subcategories: { where: { isActive: true } } },
        orderBy: { name: "asc" },
      })
    );
  }

  async createCategory(
    ctx: ServerAuthContext,
    input: { code: string; name: string; description?: string; defaultPriority?: TicketPriority }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ticketCategory.create({
        data: {
          tenantId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          description: input.description?.trim() ?? null,
          domain: "TENANT_HELPDESK",
          defaultPriority: input.defaultPriority ?? TicketPriority.NORMAL,
          createdBy: ctx.userId,
        },
      })
    );
  }

  async listTeams(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.supportTeam.findMany({
        where: { tenantId, deletedAt: null, isActive: true },
        include: {
          members: {
            where: { isActive: true },
            include: {
              user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
            },
          },
          _count: { select: { tickets: true } },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async listKbArticles(ctx: ServerAuthContext, query?: string) {
    const tenantId = requireTenantId(ctx);
    const q = query?.trim();
    const canManage = hasAnyPermission(ctx.permissions, [PERMISSIONS.COMPLAINT_APPROVE]);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.knowledgeArticle.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(canManage ? {} : { status: "PUBLISHED" }),
          ...(q
            ? {
                OR: [
                  { title: { contains: q, mode: "insensitive" } },
                  { summary: { contains: q, mode: "insensitive" } },
                  { body: { contains: q, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: { category: { select: { id: true, name: true, code: true } } },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        take: 50,
      })
    );
  }

  async createKbArticle(
    ctx: ServerAuthContext,
    input: { categoryId: string; title: string; slug: string; summary?: string; body: string; publish?: boolean }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.knowledgeArticle.create({
        data: {
          tenantId,
          categoryId: input.categoryId,
          title: input.title.trim(),
          slug: input.slug.trim().toLowerCase(),
          summary: input.summary?.trim() ?? null,
          body: input.body,
          tags: [],
          status: input.publish ? "PUBLISHED" : "DRAFT",
          publishedAt: input.publish ? new Date() : null,
          authorId: ctx.userId,
        },
      })
    );
  }

  async escalateTicket(ctx: ServerAuthContext, ticketId: string, reason: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
        include: { escalations: { orderBy: { triggeredAt: "desc" }, take: 1 } },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });

      const levels: EscalationLevel[] = ["LEVEL_1", "LEVEL_2", "LEVEL_3", "LEVEL_4", "LEVEL_5"];
      const prevIdx = ticket.escalations[0] ? levels.indexOf(ticket.escalations[0].level) : -1;
      const nextLevel = levels[Math.min(prevIdx + 1, levels.length - 1)];

      const escalation = await tx.ticketEscalation.create({
        data: {
          tenantId,
          ticketId,
          level: nextLevel,
          triggeredBy: `MANUAL:${ctx.userId}`,
          triggeredAt: new Date(),
          notes: reason,
        },
      });
      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "TICKET_ESCALATED",
        entityType: "Ticket",
        entityId: ticketId,
        metadata: { level: nextLevel, reason },
      });
      return escalation;
    });
  }

  async submitCsat(
    ctx: ServerAuthContext,
    ticketId: string,
    input: Partial<CreateCsatResponseInput> & { overallRating: number; comments?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!Number.isInteger(input.overallRating) || input.overallRating < 1 || input.overallRating > 5) {
      throw new BadRequestException({ code: "INVALID_CSAT_RATING", message: "CSAT rating must be between 1 and 5" });
    }
    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });
      if (ticket.requesterUserId !== ctx.userId) {
        throw new ForbiddenException({ code: "CSAT_FORBIDDEN", message: "Only the ticket requester can submit CSAT" });
      }
      if (!["RESOLVED", "PENDING_CONFIRMATION", "CLOSED"].includes(ticket.status)) {
        throw new BadRequestException({ code: "TICKET_NOT_RESOLVED", message: "CSAT can only be submitted after resolution" });
      }

      const now = new Date();
      await tx.ticket.update({
        where: { id: ticketId },
        data: {
          csatRating: input.overallRating,
          csatFeedback: input.comments?.trim() ?? null,
          csatSubmittedAt: now,
        },
      });

      return tx.csatResponse.upsert({
        where: { ticketId },
        create: {
          tenantId,
          surveyId: input.surveyId ?? null,
          ticketId,
          userId: ctx.userId,
          overallRating: input.overallRating,
          responseQuality: input.responseQuality ?? null,
          resolutionQuality: input.resolutionQuality ?? null,
          communication: input.communication ?? null,
          timeliness: input.timeliness ?? null,
          comments: input.comments?.trim() ?? null,
          isAnonymous: input.isAnonymous ?? false,
        },
        update: {
          overallRating: input.overallRating,
          responseQuality: input.responseQuality ?? null,
          resolutionQuality: input.resolutionQuality ?? null,
          communication: input.communication ?? null,
          timeliness: input.timeliness ?? null,
          comments: input.comments?.trim() ?? null,
        },
      });
    });
  }

  async getAnalytics(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const baseWhere: Prisma.TicketWhereInput = {
      tenantId,
      domain: "TENANT_HELPDESK",
      deletedAt: null,
      ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
    };

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [statusGroups, slaGroups, priorityGroups, csatAgg, recentResolved] = await Promise.all([
        tx.ticket.groupBy({ by: ["status"], where: baseWhere, _count: { _all: true } }),
        tx.ticket.groupBy({ by: ["slaStatus"], where: baseWhere, _count: { _all: true } }),
        tx.ticket.groupBy({ by: ["priority"], where: baseWhere, _count: { _all: true } }),
        tx.ticket.aggregate({
          where: { ...baseWhere, csatRating: { not: null } },
          _avg: { csatRating: true },
          _count: { csatRating: true },
        }),
        tx.ticket.findMany({
          where: { ...baseWhere, resolvedAt: { not: null } },
          select: { createdAt: true, resolvedAt: true },
          orderBy: { resolvedAt: "desc" },
          take: 500,
        }),
      ]);

      let totalTickets = 0;
      let openCount = 0;
      let resolvedCount = 0;
      for (const g of statusGroups) {
        totalTickets += g._count._all;
        if (["RESOLVED", "CLOSED"].includes(g.status)) resolvedCount += g._count._all;
        else if (!["CANCELLED", "REJECTED"].includes(g.status)) openCount += g._count._all;
      }

      let breachedCount = 0;
      let atRiskCount = 0;
      for (const g of slaGroups) {
        if (g.slaStatus === "BREACHED") breachedCount = g._count._all;
        if (g.slaStatus === "AT_RISK") atRiskCount = g._count._all;
      }

      const byPriority: Record<string, number> = {};
      for (const g of priorityGroups) {
        byPriority[g.priority] = g._count._all;
      }

      const avgResolutionMinutes = recentResolved.length
        ? Math.round(
            recentResolved.reduce(
              (acc, t) => acc + (t.resolvedAt!.getTime() - t.createdAt.getTime()) / 60_000,
              0
            ) / recentResolved.length
          )
        : 0;

      return {
        totalTickets,
        openCount,
        resolvedCount,
        breachedCount,
        atRiskCount,
        avgResolutionMinutes,
        avgCsat: csatAgg._avg.csatRating ? Number(csatAgg._avg.csatRating.toFixed(2)) : 0,
        csatCount: csatAgg._count.csatRating,
        byPriority,
      };
    });
  }
}
