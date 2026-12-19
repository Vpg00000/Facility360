import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";
import { CommunicationService } from "./communication.service";

const APPROVED_ACTIONS = new Set([
  "CREATE_NOTIFICATION",
  "CREATE_REMINDER",
  "CREATE_TASK",
  "ESCALATE_RECORD",
  "REQUEST_APPROVAL",
  "FINANCIAL_ADJUSTMENT",
  "CONTRACT_TERMINATION",
]);

const HIGH_IMPACT_ACTIONS = new Set(["FINANCIAL_ADJUSTMENT", "CONTRACT_TERMINATION"]);

const AUTOMATION_TEMPLATES = [
  {
    code: "TPL-WO-SLA",
    name: "Critical Work Order SLA Escalation",
    triggerEvent: "WORK_ORDER_SLA_AT_RISK",
    sourceModule: "MAINTENANCE",
    conditionsJson: { logic: "AND", rules: [{ field: "priority", op: "eq", value: "CRITICAL" }] },
    actionsJson: [{ type: "CREATE_NOTIFICATION", category: "MAINTENANCE", title: "Critical WO SLA At Risk" }],
  },
  {
    code: "TPL-CTR-EXP",
    name: "Contract Expiry 30-Day Reminder",
    triggerEvent: "CONTRACT_EXPIRING",
    sourceModule: "CONTRACTS",
    conditionsJson: { logic: "AND", rules: [{ field: "daysToExpiry", op: "lt", value: 31 }] },
    actionsJson: [{ type: "CREATE_NOTIFICATION", category: "CONTRACT", title: "Contract Expiring Soon" }],
  },
  {
    code: "TPL-UTL-ANOM",
    name: "Utility Abnormal Consumption Alert",
    triggerEvent: "UTILITY_ANOMALY",
    sourceModule: "UTILITIES",
    conditionsJson: { logic: "AND", rules: [{ field: "isAnomaly", op: "eq", value: true }] },
    actionsJson: [{ type: "ESCALATE_RECORD", category: "UTILITIES", title: "Inspect Utility Meter Anomaly" }],
  },
  {
    code: "TPL-FIN-OVD",
    name: "Overdue Invoice Reminder",
    triggerEvent: "INVOICE_OVERDUE",
    sourceModule: "FINANCE",
    conditionsJson: { logic: "AND", rules: [{ field: "amountDue", op: "gt", value: 0 }] },
    actionsJson: [{ type: "CREATE_NOTIFICATION", category: "FINANCE", title: "Invoice Payment Overdue" }],
  },
];

function evaluateConditionGroup(conditions: any, payload: Record<string, unknown>): { matched: boolean; trace: string[] } {
  if (!conditions || !Array.isArray(conditions.rules) || conditions.rules.length === 0) {
    return { matched: true, trace: ["No condition rules defined; matched=true"] };
  }
  const logic = String(conditions.logic ?? "AND").toUpperCase();
  const trace: string[] = [];
  const results: boolean[] = [];

  for (const rule of conditions.rules) {
    const actual = payload[rule.field];
    const target = rule.value;
    let ok = false;
    switch (rule.op) {
      case "eq":
        ok = actual === target;
        break;
      case "neq":
        ok = actual !== target;
        break;
      case "gt":
        ok = Number(actual) > Number(target);
        break;
      case "lt":
        ok = Number(actual) < Number(target);
        break;
      case "contains":
        ok = String(actual ?? "").toLowerCase().includes(String(target ?? "").toLowerCase());
        break;
      case "in":
        ok = Array.isArray(target) && target.includes(actual);
        break;
      default:
        ok = false;
    }
    trace.push(`${rule.field} (${String(actual)}) ${rule.op} ${String(target)} => ${ok}`);
    results.push(ok);
  }

  const matched = logic === "OR" ? results.some(Boolean) : results.every(Boolean);
  return { matched, trace };
}

@Injectable()
export class AutomationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly comm: CommunicationService,
  ) {}

  getTemplates() {
    return AUTOMATION_TEMPLATES;
  }

  async listAutomations(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workflowAutomation.findMany({
        where: { tenantId },
        include: { _count: { select: { executions: true, approvals: true } } },
        orderBy: { updatedAt: "desc" },
      }),
    );
  }

  async createAutomation(
    ctx: ServerAuthContext,
    dto: {
      name: string;
      description?: string;
      triggerEvent: string;
      sourceModule: string;
      conditionsJson?: Record<string, unknown>;
      actionsJson: Array<{ type: string; [k: string]: unknown }>;
      requiresApproval?: boolean;
      maxDepth?: number;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    if (!Array.isArray(dto.actionsJson) || dto.actionsJson.length === 0) {
      throw new BadRequestException("At least one approved action is required");
    }
    let forceApproval = Boolean(dto.requiresApproval);
    for (const act of dto.actionsJson) {
      if (!APPROVED_ACTIONS.has(act.type)) {
        throw new BadRequestException(`Action type "${act.type}" is not in the approved automation action catalogue`);
      }
      if (HIGH_IMPACT_ACTIONS.has(act.type)) {
        forceApproval = true;
      }
    }

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workflowAutomation.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          description: dto.description?.trim(),
          triggerEvent: dto.triggerEvent.trim().toUpperCase(),
          sourceModule: dto.sourceModule.trim().toUpperCase(),
          conditionsJson: (dto.conditionsJson ?? { logic: "AND", rules: [] }) as any,
          actionsJson: dto.actionsJson as any,
          requiresApproval: forceApproval,
          maxDepth: Math.min(5, Math.max(1, dto.maxDepth ?? 3)),
          createdById: ctx.userId,
        },
      }),
    );
  }

  async toggleAutomation(ctx: ServerAuthContext, automationId: string, isActive: boolean) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const auto = await tx.workflowAutomation.findFirst({ where: { id: automationId, tenantId } });
      if (!auto) throw new NotFoundException("Automation not found");
      return tx.workflowAutomation.update({ where: { id: automationId }, data: { isActive } });
    });
  }

  async killSwitchAll(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const res = await this.prisma.withTenant(tenantId, (tx) =>
      tx.workflowAutomation.updateMany({ where: { tenantId, isActive: true }, data: { isActive: false } }),
    );
    return { pausedCount: res.count };
  }

  async executeAutomation(
    ctx: ServerAuthContext,
    automationId: string,
    dto: {
      idempotencyKey: string;
      sourceRecordId?: string;
      payload?: Record<string, unknown>;
      dryRun?: boolean;
      depth?: number;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const started = Date.now();
    const isDryRun = Boolean(dto.dryRun);
    const depth = dto.depth ?? 1;

    const auto = await this.prisma.withTenant(tenantId, (tx) =>
      tx.workflowAutomation.findFirst({ where: { id: automationId, tenantId } }),
    );
    if (!auto) throw new NotFoundException("Automation not found");
    if (!auto.isActive && !isDryRun) {
      throw new BadRequestException("Automation is paused/disabled");
    }
    if (depth > auto.maxDepth) {
      throw new BadRequestException(`Automation loop guard: execution depth ${depth} exceeds maxDepth ${auto.maxDepth}`);
    }

    const { matched, trace } = evaluateConditionGroup(auto.conditionsJson, dto.payload ?? {});
    if (isDryRun) {
      return {
        isDryRun: true,
        matched,
        trace,
        plannedActions: matched ? auto.actionsJson : [],
        requiresApproval: auto.requiresApproval,
      };
    }

    // Idempotency check
    const existing = await this.prisma.withTenant(tenantId, (tx) =>
      tx.workflowAutomationExecution.findFirst({
        where: { automationId, idempotencyKey: dto.idempotencyKey },
      }),
    );
    if (existing) {
      return { duplicate: true, execution: existing };
    }

    if (!matched) {
      const skipped = await this.prisma.withTenant(tenantId, (tx) =>
        tx.workflowAutomationExecution.create({
          data: {
            tenantId,
            automationId,
            idempotencyKey: dto.idempotencyKey,
            sourceRecordId: dto.sourceRecordId,
            depth,
            status: "SKIPPED",
            traceJson: trace as any,
            durationMs: Date.now() - started,
          },
        }),
      );
      return { duplicate: false, execution: skipped };
    }

    // Human approval gate for high-impact or approval-required automations
    const actions = (auto.actionsJson as Array<{ type: string; [k: string]: unknown }>) ?? [];
    if (auto.requiresApproval || actions.some((a) => HIGH_IMPACT_ACTIONS.has(a.type))) {
      const exec = await this.prisma.withTenant(tenantId, async (tx) => {
        const createdExec = await tx.workflowAutomationExecution.create({
          data: {
            tenantId,
            automationId,
            idempotencyKey: dto.idempotencyKey,
            sourceRecordId: dto.sourceRecordId,
            depth,
            status: "WAITING_APPROVAL",
            traceJson: trace as any,
            durationMs: Date.now() - started,
          },
        });
        await tx.workflowAutomationApproval.create({
          data: {
            tenantId,
            automationId,
            executionId: createdExec.id,
            actionType: actions[0]?.type ?? "APPROVAL_REQUIRED",
            payloadJson: { sourceRecordId: dto.sourceRecordId, payload: dto.payload ?? {}, actions } as any,
            status: "PENDING",
          },
        });
        return createdExec;
      });
      return { duplicate: false, execution: exec };
    }

    // Execute approved side-effects
    for (const act of actions) {
      if (act.type === "CREATE_NOTIFICATION" || act.type === "ESCALATE_RECORD") {
        await this.comm.enqueueOutboxNotification(ctx, {
          channel: "IN_APP",
          category: String(act.category ?? auto.sourceModule),
          priority: act.type === "ESCALATE_RECORD" ? "HIGH" : "NORMAL",
          title: String(act.title ?? auto.name),
          body: `Automation "${auto.name}" triggered on ${auto.sourceModule}`,
          sourceModule: auto.sourceModule,
          sourceRecordId: dto.sourceRecordId,
          dedupeKey: `auto:${automationId}:${dto.idempotencyKey}:${act.type}`,
        });
      }
    }

    const completed = await this.prisma.withTenant(tenantId, async (tx) => {
      const exec = await tx.workflowAutomationExecution.create({
        data: {
          tenantId,
          automationId,
          idempotencyKey: dto.idempotencyKey,
          sourceRecordId: dto.sourceRecordId,
          depth,
          status: "COMPLETED",
          traceJson: trace as any,
          durationMs: Date.now() - started,
        },
      });
      await tx.workflowAutomation.update({
        where: { id: automationId },
        data: { executionCount: { increment: 1 }, lastExecutedAt: new Date(), lastResult: "COMPLETED" },
      });
      return exec;
    });

    return { duplicate: false, execution: completed };
  }

  async listExecutions(ctx: ServerAuthContext, automationId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workflowAutomationExecution.findMany({
        where: { tenantId, ...(automationId ? { automationId } : {}) },
        orderBy: { executedAt: "desc" },
        take: 100,
      }),
    );
  }

  async listApprovals(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workflowAutomationApproval.findMany({
        where: { tenantId },
        include: { automation: { select: { name: true, createdById: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    );
  }

  async decideApproval(
    ctx: ServerAuthContext,
    approvalId: string,
    dto: { decision: "APPROVED" | "REJECTED"; comment?: string },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const appr = await tx.workflowAutomationApproval.findFirst({
        where: { id: approvalId, tenantId },
        include: { automation: true },
      });
      if (!appr) throw new NotFoundException("Automation approval not found");
      if (appr.status !== "PENDING") {
        throw new BadRequestException(`Approval is already ${appr.status}`);
      }
      if (dto.decision === "APPROVED" && HIGH_IMPACT_ACTIONS.has(appr.actionType) && appr.automation.createdById === ctx.userId) {
        throw new ForbiddenException("Separation of duties: automation creator cannot self-approve high-impact actions");
      }

      const updated = await tx.workflowAutomationApproval.update({
        where: { id: approvalId },
        data: { status: dto.decision, decidedById: ctx.userId, decidedAt: new Date(), comment: dto.comment?.trim() },
      });

      await tx.workflowAutomationExecution.update({
        where: { id: appr.executionId },
        data: { status: dto.decision === "APPROVED" ? "COMPLETED" : "CANCELLED" },
      });
      return updated;
    });
  }
}
