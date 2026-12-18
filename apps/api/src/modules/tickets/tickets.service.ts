import crypto from "crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EscalationLevel, TicketPriority, TicketStatus } from "@facility360/database";
import {
  AssignTicketInput,
  CreateTicketInput,
  CreateTicketMessageInput,
  TransitionTicketInput,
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

const TICKET_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  DRAFT: ["SUBMITTED", "CANCELLED"],
  SUBMITTED: ["OPEN", "TRIAGED", "ASSIGNED", "CANCELLED", "REJECTED"],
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

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async createTicket(ctx: ServerAuthContext, input: CreateTicketInput) {
    const tenantId = requireTenantId(ctx);
    if (!input.propertyId) {
      throw new BadRequestException({ code: "PROPERTY_REQUIRED", message: "A property is required for tenant helpdesk tickets" });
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

      if (input.categoryId) {
        const category = await tx.ticketCategory.findFirst({
          where: { id: input.categoryId, tenantId, isActive: true, domain: "TENANT_HELPDESK" },
        });
        if (!category) {
          throw new BadRequestException({ code: "TICKET_CATEGORY_NOT_FOUND", message: "Ticket category not found" });
        }
      }

      const created = await tx.ticket.create({
        data: {
          tenantId,
          domain: "TENANT_HELPDESK",
          propertyId: input.propertyId,
          unitId: input.unitId ?? null,
          categoryId: input.categoryId ?? null,
          subcategoryId: input.subcategoryId ?? null,
          catalogueItemId: input.catalogueItemId ?? null,
          ticketNumber,
          type: input.type,
          title: input.title,
          description: input.description,
          priority: input.priority,
          status: "SUBMITTED",
          channel: input.channel,
          sourceReference: input.sourceReference ?? null,
          requesterUserId: ctx.userId,
          createdBy: ctx.userId,
        },
      });

      await tx.ticketStatusHistory.create({
        data: {
          tenantId,
          ticketId: created.id,
          fromStatus: null,
          toStatus: "SUBMITTED",
          changedById: ctx.userId,
          reason: "Ticket submitted",
        },
      });

      return created;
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

  async listTickets(ctx: ServerAuthContext, filters: { propertyId?: string; status?: string }) {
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
          ...(filters.status ? { status: filters.status as never } : {}),
          ...(canManage ? {} : { requesterUserId: ctx.userId }),
        },
        include: {
          property: { select: { id: true, name: true } },
          unit: { select: { id: true, unitNumber: true } },
          assignedTeam: { select: { id: true, name: true, code: true } },
          assignedAgent: { select: { id: true, profile: { select: { fullName: true } } } },
          category: { select: { id: true, name: true, code: true } },
          subcategory: { select: { id: true, name: true, code: true } },
          _count: { select: { messages: true, attachments: true } },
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
          assignedTeam: true,
          assignedAgent: { include: { profile: true } },
          requesterUser: { include: { profile: true } },
          messages: {
            where: canManage ? { deletedAt: null } : { deletedAt: null, isInternal: false },
            include: { author: { include: { profile: true } }, attachments: true },
            orderBy: { createdAt: "asc" },
          },
          internalNotes: canManage
            ? { where: { deletedAt: null }, include: { author: { include: { profile: true } } }, orderBy: { createdAt: "asc" } }
            : false,
          statusHistory: { include: { changedBy: { include: { profile: true } } }, orderBy: { createdAt: "asc" } },
          attachments: { where: { isPublic: true, deletedAt: null } },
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
    if (!hasAnyPermission(ctx.permissions, [PERMISSIONS.COMPLAINT_ASSIGN, PERMISSIONS.COMPLAINT_APPROVE])) {
      throw new ForbiddenException({ code: "TICKET_ACTION_FORBIDDEN", message: "Only support staff can transition tickets" });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });

      const fromStatus = ticket.status;
      const allowed = TICKET_TRANSITIONS[fromStatus] ?? [];
      if (!allowed.includes(input.status)) {
        throw new BadRequestException({
          code: "INVALID_STATE_TRANSITION",
          message: `Cannot transition ticket from ${fromStatus} to ${input.status}`,
        });
      }

      const updated = await tx.ticket.update({
        where: { id: ticketId },
        data: {
          status: input.status,
          ...(input.status === "RESOLVED" ? { resolvedAt: new Date(), resolvedById: ctx.userId } : {}),
          ...(input.status === "CLOSED" ? { closedAt: new Date() } : {}),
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

      return updated;
    });
  }

  async assignTicket(ctx: ServerAuthContext, ticketId: string, input: AssignTicketInput) {
    const tenantId = requireTenantId(ctx);
    if (!hasAnyPermission(ctx.permissions, [PERMISSIONS.COMPLAINT_ASSIGN, PERMISSIONS.COMPLAINT_APPROVE])) {
      throw new ForbiddenException({ code: "TICKET_ACTION_FORBIDDEN", message: "Only support staff can assign tickets" });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ticket = await tx.ticket.findFirst({
        where: { id: ticketId, tenantId, domain: "TENANT_HELPDESK", deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!ticket) throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Ticket not found" });

      if (input.assignedTeamId) {
        const team = await tx.supportTeam.findFirst({
          where: { id: input.assignedTeamId, tenantId, isActive: true, deletedAt: null },
        });
        if (!team) throw new BadRequestException({ code: "SUPPORT_TEAM_NOT_FOUND", message: "Support team not found" });
      }

      if (input.assignedAgentId) {
        const agent = await tx.supportTeamMember.findFirst({
          where: { tenantId, userId: input.assignedAgentId, isActive: true, ...(input.assignedTeamId ? { teamId: input.assignedTeamId } : {}) },
        });
        if (!agent) throw new BadRequestException({ code: "ASSIGNED_AGENT_NOT_FOUND", message: "Assigned agent is not an active team member" });
      }

      const updated = await tx.ticket.update({
        where: { id: ticketId },
        data: {
          assignedTeamId: input.assignedTeamId ?? ticket.assignedTeamId,
          assignedAgentId: input.assignedAgentId ?? ticket.assignedAgentId,
          assignedAt: input.assignedAgentId ? new Date() : ticket.assignedAt,
          assignmentReason: input.reason ?? ticket.assignmentReason,
          status: "ASSIGNED",
        },
      });

      await tx.ticketAssignment.create({
        data: {
          tenantId,
          ticketId,
          assignedTeamId: input.assignedTeamId ?? null,
          assignedAgentId: input.assignedAgentId ?? null,
          assignmentMode: input.assignedTeamId ? "MANUAL_TEAM" : "MANUAL_AGENT",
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
          reason: input.reason ?? "Ticket assigned",
        },
      });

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
      throw new ForbiddenException({ code: "INTERNAL_NOTE_FORBIDDEN", message: "Only support staff can add internal notes" });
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

      return tx.ticketMessage.create({
        data: {
          tenantId,
          ticketId,
          authorId: ctx.userId,
          body: input.body,
          isInternal: false,
        },
      });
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
        include: { members: { where: { isActive: true }, select: { userId: true, role: true } } },
        orderBy: { name: "asc" },
      })
    );
  }

  async listKbArticles(ctx: ServerAuthContext, query?: string) {
    const tenantId = requireTenantId(ctx);
    const q = query?.trim();
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.knowledgeArticle.findMany({
        where: {
          tenantId,
          deletedAt: null,
          status: "PUBLISHED",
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
        orderBy: { publishedAt: "desc" },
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
    input: { overallRating: number; comments?: string }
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
      return tx.csatResponse.create({
        data: {
          tenantId,
          ticketId,
          userId: ctx.userId,
          overallRating: input.overallRating,
          comments: input.comments?.trim() ?? null,
        },
      });
    });
  }
}
