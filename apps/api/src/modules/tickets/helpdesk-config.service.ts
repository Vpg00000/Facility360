import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  AutomationTrigger,
  ComplaintPriority,
  EscalationLevel,
  Prisma,
  SupportTeamType,
  TicketDomain,
  TicketPriority,
} from "@facility360/database";
import {
  AddSupportTeamMemberInput,
  CreateAutomationRuleInput,
  CreateServiceCatalogueItemInput,
  CreateSlaCalendarInput,
  CreateSlaEscalationInput,
  CreateSupportTeamInput,
  CreateTicketSubcategoryInput,
  UpdateAutomationRuleInput,
  UpdateServiceCatalogueItemInput,
  UpdateSupportTeamInput,
  UpdateSupportTeamMemberInput,
} from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class HelpdeskConfigService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  // ---------------------------------------------------------------------------
  // Subcategories
  // ---------------------------------------------------------------------------
  async listSubcategories(ctx: ServerAuthContext, categoryId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.ticketSubcategory.findMany({
        where: { tenantId, deletedAt: null, ...(categoryId ? { categoryId } : {}) },
        include: { category: { select: { id: true, name: true, code: true } } },
        orderBy: [{ name: "asc" }],
      })
    );
  }

  async createSubcategory(ctx: ServerAuthContext, input: CreateTicketSubcategoryInput) {
    const tenantId = requireTenantId(ctx);
    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      const cat = await tx.ticketCategory.findFirst({
        where: { id: input.categoryId, tenantId, deletedAt: null },
      });
      if (!cat) {
        throw new NotFoundException({ code: "TICKET_CATEGORY_NOT_FOUND", message: "Category not found" });
      }
      return tx.ticketSubcategory.create({
        data: {
          tenantId,
          categoryId: input.categoryId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          description: input.description,
          defaultPriority: (input.defaultPriority as TicketPriority | undefined) ?? undefined,
          defaultSlaPolicyId: input.defaultSlaPolicyId,
          requiredFields: input.requiredFields as Prisma.InputJsonValue | undefined,
          approvalRequired: input.approvalRequired ?? false,
          createdBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "TICKET_SUBCATEGORY_CREATED",
      entityType: "ticket_subcategories",
      entityId: created.id,
    });
    return created;
  }

  // ---------------------------------------------------------------------------
  // Service Catalogue
  // ---------------------------------------------------------------------------
  async listCatalogueItems(
    ctx: ServerAuthContext,
    filters?: { categoryId?: string; activeOnly?: boolean }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.serviceCatalogueItem.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(filters?.categoryId ? { categoryId: filters.categoryId } : {}),
          ...(filters?.activeOnly ? { isActive: true } : {}),
        },
        include: {
          category: { select: { id: true, name: true, code: true } },
          subcategory: { select: { id: true, name: true, code: true } },
          assignmentTeam: { select: { id: true, name: true, code: true } },
          defaultSlaPolicy: {
            select: { id: true, name: true, firstResponseTargetMinutes: true, resolutionTargetMinutes: true },
          },
        },
        orderBy: [{ name: "asc" }],
      })
    );
  }

  async createCatalogueItem(ctx: ServerAuthContext, input: CreateServiceCatalogueItemInput) {
    const tenantId = requireTenantId(ctx);
    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      const cat = await tx.ticketCategory.findFirst({
        where: { id: input.categoryId, tenantId, deletedAt: null },
      });
      if (!cat) {
        throw new NotFoundException({ code: "TICKET_CATEGORY_NOT_FOUND", message: "Category not found" });
      }
      return tx.serviceCatalogueItem.create({
        data: {
          tenantId,
          categoryId: input.categoryId,
          subcategoryId: input.subcategoryId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          description: input.description,
          requestFormJson: input.requestFormJson as Prisma.InputJsonValue | undefined,
          applicablePropertyTypes: input.applicablePropertyTypes ?? [],
          applicableLocations: input.applicableLocations ?? [],
          requiredInfo: input.requiredInfo as Prisma.InputJsonValue | undefined,
          requiredDocuments: input.requiredDocuments ?? [],
          eligibilityRules: input.eligibilityRules as Prisma.InputJsonValue | undefined,
          defaultPriority: (input.defaultPriority as TicketPriority) ?? "NORMAL",
          defaultSlaPolicyId: input.defaultSlaPolicyId,
          assignmentTeamId: input.assignmentTeamId,
          approvalRequired: input.approvalRequired ?? false,
          estimatedWindowMinutes: input.estimatedWindowMinutes,
          createdBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "SERVICE_CATALOGUE_CREATED",
      entityType: "service_catalogue_items",
      entityId: created.id,
    });
    return created;
  }

  async updateCatalogueItem(
    ctx: ServerAuthContext,
    id: string,
    input: UpdateServiceCatalogueItemInput
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.serviceCatalogueItem.findFirst({
        where: { id, tenantId, deletedAt: null },
      });
      if (!existing) {
        throw new NotFoundException({ code: "CATALOGUE_ITEM_NOT_FOUND", message: "Catalogue item not found" });
      }
      return tx.serviceCatalogueItem.update({
        where: { id },
        data: {
          name: input.name?.trim(),
          description: input.description,
          defaultPriority: input.defaultPriority as TicketPriority | undefined,
          defaultSlaPolicyId: input.defaultSlaPolicyId,
          assignmentTeamId: input.assignmentTeamId,
          approvalRequired: input.approvalRequired,
          estimatedWindowMinutes: input.estimatedWindowMinutes,
          isActive: input.isActive,
        },
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Support Teams & Members
  // ---------------------------------------------------------------------------
  async createTeam(ctx: ServerAuthContext, input: CreateSupportTeamInput) {
    const tenantId = requireTenantId(ctx);
    const team = await this.prisma.withTenant(tenantId, (tx) =>
      tx.supportTeam.create({
        data: {
          tenantId,
          name: input.name.trim(),
          code: input.code.trim().toUpperCase(),
          type: input.type as SupportTeamType,
          description: input.description,
          queueName: (input.queueName ?? input.code).trim().toUpperCase(),
          assignmentMode: input.assignmentMode ?? "ROUND_ROBIN",
          availabilityJson: input.availabilityJson as Prisma.InputJsonValue | undefined,
          escalationPolicyId: input.escalationPolicyId,
          createdBy: ctx.userId,
        },
      })
    );

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "SUPPORT_TEAM_CREATED",
      entityType: "support_teams",
      entityId: team.id,
    });
    return team;
  }

  async updateTeam(ctx: ServerAuthContext, id: string, input: UpdateSupportTeamInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.supportTeam.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) {
        throw new NotFoundException({ code: "SUPPORT_TEAM_NOT_FOUND", message: "Support team not found" });
      }
      return tx.supportTeam.update({
        where: { id },
        data: {
          name: input.name?.trim(),
          description: input.description,
          assignmentMode: input.assignmentMode,
          escalationPolicyId: input.escalationPolicyId,
          isActive: input.isActive,
        },
      });
    });
  }

  async addTeamMember(ctx: ServerAuthContext, teamId: string, input: AddSupportTeamMemberInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const team = await tx.supportTeam.findFirst({ where: { id: teamId, tenantId, deletedAt: null } });
      if (!team) {
        throw new NotFoundException({ code: "SUPPORT_TEAM_NOT_FOUND", message: "Support team not found" });
      }
      return tx.supportTeamMember.upsert({
        where: { teamId_userId: { teamId, userId: input.userId } },
        create: {
          tenantId,
          teamId,
          userId: input.userId,
          role: input.role ?? "AGENT",
          skillTags: input.skillTags ?? [],
          maxConcurrentTickets: input.maxConcurrentTickets ?? 20,
          isActive: true,
        },
        update: {
          role: input.role ?? "AGENT",
          skillTags: input.skillTags ?? [],
          maxConcurrentTickets: input.maxConcurrentTickets ?? 20,
          isActive: true,
          leftAt: null,
        },
        include: {
          user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
      });
    });
  }

  async updateTeamMember(
    ctx: ServerAuthContext,
    teamId: string,
    memberId: string,
    input: UpdateSupportTeamMemberInput
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.supportTeamMember.findFirst({
        where: { id: memberId, teamId, tenantId },
      });
      if (!existing) {
        throw new NotFoundException({ code: "TEAM_MEMBER_NOT_FOUND", message: "Team member not found" });
      }
      return tx.supportTeamMember.update({
        where: { id: memberId },
        data: {
          role: input.role,
          skillTags: input.skillTags,
          maxConcurrentTickets: input.maxConcurrentTickets,
          isActive: input.isActive,
          leftAt: input.isActive === false ? new Date() : null,
        },
      });
    });
  }

  // ---------------------------------------------------------------------------
  // SLA Policies, Calendars & Escalations
  // ---------------------------------------------------------------------------
  async listSlaPolicies(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.slaPolicy.findMany({
        where: { tenantId, deletedAt: null },
        include: {
          calendar: { select: { id: true, name: true, timezone: true } },
          escalations: { orderBy: { level: "asc" } },
        },
        orderBy: [{ name: "asc" }],
      })
    );
  }

  async createSlaPolicy(
    ctx: ServerAuthContext,
    input: {
      name: string;
      code: string;
      description?: string;
      domain?: TicketDomain;
      applicableCategories?: string[];
      applicablePriorities?: TicketPriority[];
      applicablePropertyTypes?: string[];
      calendarId?: string;
      timezone?: string;
      firstResponseTargetMinutes?: number;
      resolutionTargetMinutes?: number;
      acknowledgementTargetMinutes?: number;
      assignmentTargetMinutes?: number;
      pauseRulesJson?: Record<string, unknown>;
      escalationRulesJson?: Record<string, unknown>;
      warningThresholdsJson?: Record<string, unknown>;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    const priorityMap: Record<string, ComplaintPriority> = {
      CRITICAL: "URGENT",
      URGENT: "URGENT",
      HIGH: "HIGH",
      NORMAL: "MEDIUM",
      LOW: "LOW",
    };
    const firstPriority = input.applicablePriorities?.[0] ?? "NORMAL";
    const complaintPriority = priorityMap[firstPriority] ?? "MEDIUM";

    const policy = await this.prisma.withTenant(tenantId, (tx) =>
      tx.slaPolicy.create({
        data: {
          tenantId,
          name: input.name.trim(),
          code: input.code.trim().toUpperCase(),
          targetType: "HELPDESK_TICKET",
          priority: complaintPriority,
          description: input.description,
          domain: (input.domain as TicketDomain) ?? "TENANT_HELPDESK",
          applicableCategories: input.applicableCategories ?? [],
          applicablePriorities: (input.applicablePriorities as TicketPriority[]) ?? ["NORMAL"],
          applicablePropertyTypes: input.applicablePropertyTypes ?? [],
          calendarId: input.calendarId,
          timezone: input.timezone ?? "Asia/Kolkata",
          firstResponseTargetMinutes: input.firstResponseTargetMinutes,
          resolutionTargetMinutes: input.resolutionTargetMinutes,
          acknowledgementTargetMinutes: input.acknowledgementTargetMinutes,
          assignmentTargetMinutes: input.assignmentTargetMinutes,
          pauseRulesJson: input.pauseRulesJson as Prisma.InputJsonValue | undefined,
          escalationRulesJson: input.escalationRulesJson as Prisma.InputJsonValue | undefined,
          warningThresholdsJson: input.warningThresholdsJson as Prisma.InputJsonValue | undefined,
          createdBy: ctx.userId,
        },
      })
    );

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "SLA_POLICY_CREATED",
      entityType: "sla_policies",
      entityId: policy.id,
    });
    return policy;
  }

  async listSlaCalendars(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.slaCalendar.findMany({
        where: { tenantId, deletedAt: null },
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      })
    );
  }

  async createSlaCalendar(ctx: ServerAuthContext, input: CreateSlaCalendarInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.slaCalendar.create({
        data: {
          tenantId,
          name: input.name.trim(),
          timezone: input.timezone ?? "Asia/Kolkata",
          workingDaysJson: input.workingDaysJson as Prisma.InputJsonValue,
          holidaysJson: (input.holidaysJson ?? []) as Prisma.InputJsonValue,
          exceptionsJson: input.exceptionsJson as Prisma.InputJsonValue | undefined,
          isDefault: input.isDefault ?? false,
          createdBy: ctx.userId,
        },
      })
    );
  }

  async addSlaEscalation(
    ctx: ServerAuthContext,
    policyId: string,
    input: CreateSlaEscalationInput
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const policy = await tx.slaPolicy.findFirst({
        where: { id: policyId, tenantId, deletedAt: null },
      });
      if (!policy) {
        throw new NotFoundException({ code: "SLA_POLICY_NOT_FOUND", message: "SLA policy not found" });
      }
      return tx.slaEscalation.upsert({
        where: { slaPolicyId_level: { slaPolicyId: policyId, level: input.level as EscalationLevel } },
        create: {
          tenantId,
          slaPolicyId: policyId,
          level: input.level as EscalationLevel,
          triggerCondition: input.triggerCondition,
          targetRole: input.targetRole ?? "MANAGER",
          targetTeamId: input.targetTeamId,
          targetUserId: input.targetUserId,
          notificationTemplate: input.notificationTemplate,
          isActive: true,
        },
        update: {
          triggerCondition: input.triggerCondition,
          targetRole: input.targetRole ?? "MANAGER",
          targetTeamId: input.targetTeamId,
          targetUserId: input.targetUserId,
          notificationTemplate: input.notificationTemplate,
          isActive: true,
        },
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Automation Rules & Execution Engine
  // ---------------------------------------------------------------------------
  async listAutomationRules(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.automationRule.findMany({
        where: { tenantId, deletedAt: null },
        orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
      })
    );
  }

  async createAutomationRule(ctx: ServerAuthContext, input: CreateAutomationRuleInput) {
    const tenantId = requireTenantId(ctx);
    const rule = await this.prisma.withTenant(tenantId, (tx) =>
      tx.automationRule.create({
        data: {
          tenantId,
          name: input.name.trim(),
          description: input.description,
          trigger: input.trigger as AutomationTrigger,
          conditionsJson: input.conditionsJson as Prisma.InputJsonValue,
          actionsJson: input.actionsJson as Prisma.InputJsonValue,
          priority: input.priority ?? 0,
          isActive: true,
          createdBy: ctx.userId,
        },
      })
    );
    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "AUTOMATION_RULE_CREATED",
      entityType: "automation_rules",
      entityId: rule.id,
    });
    return rule;
  }

  async updateAutomationRule(
    ctx: ServerAuthContext,
    id: string,
    input: UpdateAutomationRuleInput
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.automationRule.findFirst({ where: { id, tenantId, deletedAt: null } });
      if (!existing) {
        throw new NotFoundException({ code: "AUTOMATION_RULE_NOT_FOUND", message: "Automation rule not found" });
      }
      return tx.automationRule.update({
        where: { id },
        data: {
          name: input.name?.trim(),
          description: input.description,
          conditionsJson: input.conditionsJson as Prisma.InputJsonValue | undefined,
          actionsJson: input.actionsJson as Prisma.InputJsonValue | undefined,
          priority: input.priority,
          isActive: input.isActive,
        },
      });
    });
  }

  /**
   * Evaluates active automation rules for a given trigger inside an open tenant transaction.
   * Supports conditions: priority, type, domain, categoryId, status, tagsIncludes.
   * Supports actions: setPriority, assignTeamId, setStatus, addTag.
   */
  async evaluateAutomationRules(
    tx: Prisma.TransactionClient,
    tenantId: string,
    trigger: AutomationTrigger,
    ticket: {
      id: string;
      priority: TicketPriority;
      type: string;
      domain: string;
      categoryId: string | null;
      status: string;
      tags: string[];
    }
  ) {
    const rules = await tx.automationRule.findMany({
      where: { tenantId, trigger, isActive: true, deletedAt: null },
      orderBy: { priority: "asc" },
    });

    for (const rule of rules) {
      const cond = (rule.conditionsJson ?? {}) as Record<string, unknown>;
      if (cond.priority && cond.priority !== ticket.priority) continue;
      if (cond.type && cond.type !== ticket.type) continue;
      if (cond.domain && cond.domain !== ticket.domain) continue;
      if (cond.categoryId && cond.categoryId !== ticket.categoryId) continue;
      if (cond.status && cond.status !== ticket.status) continue;
      if (typeof cond.tagsIncludes === "string" && !ticket.tags.includes(cond.tagsIncludes)) continue;

      const actions = (rule.actionsJson ?? {}) as Record<string, unknown>;
      const updateData: Prisma.TicketUpdateInput = {};
      if (typeof actions.setPriority === "string") {
        updateData.priority = actions.setPriority as TicketPriority;
      }
      if (typeof actions.assignTeamId === "string") {
        updateData.assignedTeam = { connect: { id: actions.assignTeamId } };
      }
      if (typeof actions.addTag === "string" && !ticket.tags.includes(actions.addTag)) {
        updateData.tags = [...ticket.tags, actions.addTag];
      }

      try {
        if (Object.keys(updateData).length > 0) {
          await tx.ticket.update({ where: { id: ticket.id }, data: updateData });
        }
        await tx.automationExecution.create({
          data: {
            tenantId,
            ruleId: rule.id,
            ticketId: ticket.id,
            success: true,
            metadataJson: actions as Prisma.InputJsonValue,
          },
        });
        await tx.automationRule.update({
          where: { id: rule.id },
          data: { executionCount: { increment: 1 }, lastExecutedAt: new Date() },
        });
      } catch (err) {
        await tx.automationExecution.create({
          data: {
            tenantId,
            ruleId: rule.id,
            ticketId: ticket.id,
            success: false,
            errorMessage: err instanceof Error ? err.message : "Automation action failed",
          },
        });
      }
    }
  }
}
