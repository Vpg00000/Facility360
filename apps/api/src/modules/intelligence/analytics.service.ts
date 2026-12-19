import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PERMISSIONS } from "@facility360/permissions";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

const APPROVED_DATA_SOURCES: Record<string, { label: string; requiredPerm: string; allowedGroupFields: string[] }> = {
  WORK_ORDERS: { label: "Maintenance Work Orders", requiredPerm: PERMISSIONS.WORK_ORDER_READ, allowedGroupFields: ["status", "priority", "category"] },
  ASSETS: { label: "Enterprise Assets", requiredPerm: PERMISSIONS.ASSET_READ, allowedGroupFields: ["category", "lifecycleStatus"] },
  INVOICES: { label: "Customer & Society Invoices", requiredPerm: PERMISSIONS.FINANCE_VIEW, allowedGroupFields: ["status"] },
  EXPENSES: { label: "Posted Expenses", requiredPerm: PERMISSIONS.FINANCE_VIEW, allowedGroupFields: ["category", "paymentStatus"] },
  UTILITY_BILLS: { label: "Utility Bills", requiredPerm: PERMISSIONS.UTILITIES_VIEW, allowedGroupFields: ["verificationStatus", "paymentStatus"] },
  CONTRACTS: { label: "Contract Lifecycles", requiredPerm: PERMISSIONS.ORG_CONTRACTS_READ, allowedGroupFields: ["category", "status"] },
  DOCUMENTS: { label: "Enterprise Documents", requiredPerm: PERMISSIONS.DOCUMENTS_VIEW, allowedGroupFields: ["categoryCode", "status"] },
};

const METRIC_CATALOGUE = [
  { code: "MTTR_HOURS", name: "Mean Time To Repair (Hours)", source: "work_orders", formula: "AVG(completed_at - created_at) for completed work orders", permission: PERMISSIONS.WORK_ORDER_READ },
  { code: "INVOICED_ACCRUAL_INR", name: "Accrual Invoiced Revenue (INR)", source: "invoices", formula: "SUM(total_inr) where status != CANCELLED", permission: PERMISSIONS.FINANCE_VIEW },
  { code: "CASH_COLLECTED_INR", name: "Realized Cash Collections (INR)", source: "invoices", formula: "SUM(paid_inr) from verified payments", permission: PERMISSIONS.FINANCE_VIEW },
  { code: "POSTED_EXPENSES_INR", name: "Posted Operational Expenses (INR)", source: "expenses", formula: "SUM(total_inr) where status in (APPROVED, PAID)", permission: PERMISSIONS.FINANCE_VIEW },
  { code: "UTILITY_SPEND_INR", name: "Utility Expenditure (INR)", source: "utility_bills", formula: "SUM(total_amount_inr)", permission: PERMISSIONS.UTILITIES_VIEW },
];

export function sanitizeCsvCell(val: unknown): string {
  const s = String(val ?? "");
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  getMetricCatalogue() {
    return METRIC_CATALOGUE;
  }

  getApprovedDataSources() {
    return Object.entries(APPROVED_DATA_SOURCES).map(([key, cfg]) => ({
      dataSource: key,
      ...cfg,
    }));
  }

  async getExecutiveOverview(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    const hasFinance = ctx.permissions.includes(PERMISSIONS.FINANCE_VIEW);
    const hasWorkforce = ctx.permissions.includes(PERMISSIONS.WORKFORCE_READ);
    const propWhere = propertyId ? { tenantId, propertyId } : { tenantId };

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        properties,
        activeContracts,
        openWorkOrders,
        openTickets,
        activeAssets,
        expiringDocs,
        utilityAgg,
      ] = await Promise.all([
        tx.property.count({ where: { tenantId } }),
        tx.contractLifecycle.count({ where: { ...propWhere, status: "ACTIVE" } }),
        tx.workOrder.count({ where: { ...propWhere, status: { notIn: ["COMPLETED", "CLOSED", "CANCELLED"] } } }),
        tx.ticket.count({ where: { ...propWhere, status: { notIn: ["RESOLVED", "CLOSED"] } } }),
        tx.asset.count({ where: { ...propWhere, lifecycleStatus: "IN_SERVICE" } }),
        tx.documentRecord.count({
          where: { tenantId, expiryDate: { gte: new Date(), lte: new Date(Date.now() + 30 * 86400_000) } },
        }),
        tx.utilityBill.aggregate({ where: propWhere, _sum: { totalAmountInr: true } }),
      ]);

      let financial: Record<string, number> | null = null;
      if (hasFinance) {
        const [invAgg, expAgg] = await Promise.all([
          tx.invoice.aggregate({
            where: { ...propWhere, status: { not: "VOIDED" } },
            _sum: { totalInr: true, paidInr: true },
          }),
          tx.expense.aggregate({
            where: { ...propWhere, status: { in: ["APPROVED", "PAID"] } },
            _sum: { totalInr: true },
          }),
        ]);
        const invoicedAccrualInr = Number(invAgg._sum?.totalInr ?? 0);
        const cashCollectedInr = Number(invAgg._sum?.paidInr ?? 0);
        const postedExpensesInr = Number(expAgg._sum.totalInr ?? 0);
        financial = {
          invoicedAccrualInr,
          cashCollectedInr,
          outstandingReceivablesInr: Number((invoicedAccrualInr - cashCollectedInr).toFixed(2)),
          postedExpensesInr,
        };
      }

      let workforce: Record<string, number> | null = null;
      if (hasWorkforce) {
        const activeEmployees = await tx.employee.count({ where: { tenantId, status: "ACTIVE" } });
        workforce = { activeEmployees };
      }

      return {
        freshness: "LIVE_QUERY",
        generatedAt: new Date().toISOString(),
        operations: {
          properties,
          activeContracts,
          openWorkOrders,
          openTickets,
          activeAssets,
          expiringDocs30d: expiringDocs,
          utilityExpenditureInr: Number(utilityAgg._sum.totalAmountInr ?? 0),
        },
        financial,
        workforce,
      };
    });
  }

  async getMaintenanceAssetAnalytics(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    const propWhere = propertyId ? { tenantId, propertyId } : { tenantId };
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [completedWos, overdueWos, warrantyExpiring] = await Promise.all([
        tx.workOrder.findMany({
          where: { ...propWhere, status: { in: ["COMPLETED", "CLOSED"] }, actualEndAt: { not: null } },
          select: { createdAt: true, actualEndAt: true },
          take: 500,
        }),
        tx.workOrder.count({
          where: { ...propWhere, status: { notIn: ["COMPLETED", "CLOSED", "CANCELLED"] }, slaDueAt: { lt: new Date() } },
        }),
        tx.asset.count({
          where: { ...propWhere, warrantyEnd: { gte: new Date(), lte: new Date(Date.now() + 30 * 86400_000) } },
        }),
      ]);

      let mttrHours: number | null = null;
      if (completedWos.length > 0) {
        const totalHours = completedWos.reduce((acc, w) => {
          const diff = (w.actualEndAt!.getTime() - w.createdAt.getTime()) / 3_600_000;
          return acc + Math.max(0, diff);
        }, 0);
        mttrHours = Number((totalHours / completedWos.length).toFixed(2));
      }

      return {
        freshness: "LIVE_QUERY",
        completedWorkOrdersSampled: completedWos.length,
        mttrHours,
        mttrNote: completedWos.length === 0 ? "No completed work orders with completion timestamps" : null,
        overdueWorkOrders: overdueWos,
        warrantyExpiring30d: warrantyExpiring,
      };
    });
  }

  async listReports(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.reportDefinition.findMany({
        where: { tenantId, OR: [{ ownerId: ctx.userId }, { isShared: true }] },
        orderBy: { updatedAt: "desc" },
      }),
    );
  }

  async createReport(
    ctx: ServerAuthContext,
    dto: {
      name: string;
      description?: string;
      dataSource: string;
      fields: string[];
      groupByField?: string;
      aggregation?: string;
      chartType?: string;
      isShared?: boolean;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const dsKey = dto.dataSource.trim().toUpperCase();
    const dsCfg = APPROVED_DATA_SOURCES[dsKey];
    if (!dsCfg) {
      throw new BadRequestException(`Unsupported report dataSource "${dto.dataSource}"`);
    }
    if (!ctx.permissions.includes(dsCfg.requiredPerm)) {
      throw new ForbiddenException(`Missing permission ${dsCfg.requiredPerm} for data source ${dsKey}`);
    }
    if (dto.groupByField && !dsCfg.allowedGroupFields.includes(dto.groupByField)) {
      throw new BadRequestException(`Field "${dto.groupByField}" cannot be grouped on ${dsKey}`);
    }

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.reportDefinition.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          description: dto.description?.trim(),
          dataSource: dsKey,
          fieldsJson: dto.fields as any,
          groupByField: dto.groupByField,
          aggregation: (dto.aggregation ?? "COUNT").toUpperCase(),
          chartType: (dto.chartType ?? "TABLE").toUpperCase(),
          requiredPerm: dsCfg.requiredPerm,
          ownerId: ctx.userId,
          isShared: dto.isShared ?? false,
        },
      }),
    );
  }

  async runReport(ctx: ServerAuthContext, reportId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const report = await tx.reportDefinition.findFirst({ where: { id: reportId, tenantId } });
      if (!report) throw new NotFoundException("Report definition not found");
      if (!ctx.permissions.includes(report.requiredPerm)) {
        throw new ForbiddenException(`Permission ${report.requiredPerm} required to execute this report`);
      }

      const groupField = report.groupByField ?? "status";
      let groups: Array<{ group: string; count: number; totalInr?: number }> = [];

      if (report.dataSource === "WORK_ORDERS") {
        const rows = await tx.workOrder.findMany({ where: { tenantId }, take: 500 });
        groups = this.groupRows(rows, groupField);
      } else if (report.dataSource === "ASSETS") {
        const rows = await tx.asset.findMany({ where: { tenantId }, take: 500 });
        groups = this.groupRows(rows, groupField);
      } else if (report.dataSource === "INVOICES") {
        const rows = await tx.invoice.findMany({ where: { tenantId }, take: 500 });
        groups = this.groupRows(rows, groupField, "totalInr");
      } else if (report.dataSource === "EXPENSES") {
        const rows = await tx.expense.findMany({ where: { tenantId }, take: 500 });
        groups = this.groupRows(rows, groupField, "totalInr");
      } else if (report.dataSource === "UTILITY_BILLS") {
        const rows = await tx.utilityBill.findMany({ where: { tenantId }, take: 500 });
        groups = this.groupRows(rows, groupField, "totalAmountInr");
      } else if (report.dataSource === "CONTRACTS") {
        const rows = await tx.contractLifecycle.findMany({ where: { tenantId }, take: 500 });
        groups = this.groupRows(rows, groupField, "contractValueInr");
      } else if (report.dataSource === "DOCUMENTS") {
        const rows = await tx.documentRecord.findMany({ where: { tenantId }, take: 500 });
        groups = this.groupRows(rows, groupField);
      }

      const execution = await tx.reportExecution.create({
        data: {
          tenantId,
          reportId,
          executedById: ctx.userId,
          rowCount: groups.reduce((s, g) => s + g.count, 0),
          freshness: "LIVE_QUERY",
          status: "COMPLETED",
          summaryJson: groups as any,
        },
      });

      return { report, execution, groups };
    });
  }

  async createSchedule(
    ctx: ServerAuthContext,
    reportId: string,
    dto: { frequency: "DAILY" | "WEEKLY" | "MONTHLY"; channel?: string; fileFormat?: string; recipientIds?: string[] },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const report = await tx.reportDefinition.findFirst({ where: { id: reportId, tenantId } });
      if (!report) throw new NotFoundException("Report definition not found");
      if (!ctx.isPlatformUser && !ctx.permissions.includes(report.requiredPerm)) {
        throw new ForbiddenException(`Permission ${report.requiredPerm} required to schedule this report`);
      }
      return tx.reportSchedule.create({
        data: {
          tenantId,
          reportId,
          frequency: dto.frequency,
          channel: dto.channel ?? "IN_APP",
          fileFormat: dto.fileFormat ?? "JSON",
          recipientIds: dto.recipientIds && dto.recipientIds.length > 0 ? dto.recipientIds : [ctx.userId],
          nextExecutionAt: new Date(Date.now() + 86400_000),
          createdById: ctx.userId,
        },
      });
    });
  }

  async listSchedules(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const rows = await tx.reportSchedule.findMany({
        where: { tenantId },
        include: { report: { select: { name: true, dataSource: true, requiredPerm: true } } },
        orderBy: { createdAt: "desc" },
      });
      if (ctx.isPlatformUser) return rows;
      return rows.filter((row) => ctx.permissions.includes(row.report.requiredPerm));
    });
  }

  /**
   * Executes a scheduled report while revalidating each recipient's active membership
   * and permission at execution time (never delivering to revoked users).
   */
  async executeScheduleWithRevalidation(ctx: ServerAuthContext, scheduleId: string) {
    const tenantId = requireTenantId(ctx);
    const { schedule, report, deliveredRecipients, skippedRecipients } = await this.prisma.withTenant(tenantId, async (tx) => {
      const sched = await tx.reportSchedule.findFirst({
        where: { id: scheduleId, tenantId, isActive: true },
        include: { report: true },
      });
      if (!sched) throw new NotFoundException("Active report schedule not found");
      if (!ctx.isPlatformUser && !ctx.permissions.includes(sched.report.requiredPerm)) {
        throw new ForbiddenException(`Permission ${sched.report.requiredPerm} required to execute this schedule`);
      }

      const delivered: string[] = [];
      const skipped: string[] = [];

      const now = new Date();
      for (const uid of sched.recipientIds) {
        const member = await tx.organisationMember.findFirst({
          where: { tenantId, userId: uid, status: "ACTIVE" },
        });
        if (!member) {
          skipped.push(uid);
          continue;
        }
        const assignments = await tx.userRoleAssignment.findMany({
          where: {
            tenantId,
            userId: uid,
            isActive: true,
            revokedAt: null,
            AND: [
              { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
              { OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
            ],
            role: { isActive: true },
          },
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: { select: { code: true } } } },
              },
            },
          },
        });
        const perms = new Set(
          assignments.flatMap((a) => a.role.rolePermissions.map((rp) => rp.permission.code))
        );
        if (!perms.has(sched.report.requiredPerm)) {
          skipped.push(uid);
        } else {
          delivered.push(uid);
        }
      }

      await tx.reportSchedule.update({
        where: { id: scheduleId },
        data: { lastExecutedAt: new Date(), nextExecutionAt: new Date(Date.now() + 86400_000) },
      });

      return { schedule: sched, report: sched.report, deliveredRecipients: delivered, skippedRecipients: skipped };
    });

    const runResult = await this.runReport(ctx, report.id);
    return {
      scheduleId: schedule.id,
      reportId: report.id,
      deliveredRecipients,
      skippedRecipients,
      execution: runResult.execution,
    };
  }

  async listDashboards(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.dashboardConfig.findMany({ where: { tenantId }, orderBy: { updatedAt: "desc" } }),
    );
  }

  async saveDashboard(
    ctx: ServerAuthContext,
    dto: { name: string; roleCode?: string; widgets: Array<{ key: string; title: string; type: string }> },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.dashboardConfig.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          roleCode: dto.roleCode,
          widgetsJson: dto.widgets as any,
          ownerId: ctx.userId,
        },
      }),
    );
  }

  async getPlatformOperationsHealth(ctx: ServerAuthContext) {
    if (!ctx.isPlatformUser && !ctx.permissions.includes(PERMISSIONS.PLATFORM_HEALTH_READ)) {
      throw new ForbiddenException("Platform Super Admin health permission required");
    }
    return this.prisma.withPlatform(async (tx) => {
      const [totalOrgs, activeOrgs, queuedOutbox, failedOutbox, workflowExecs] = await Promise.all([
        tx.organisation.count(),
        tx.organisation.count({ where: { status: "ACTIVE" } }),
        tx.notificationOutboxEvent.count({ where: { deliveryStatus: "QUEUED" } }),
        tx.notificationOutboxEvent.count({ where: { deliveryStatus: "FAILED" } }),
        tx.workflowAutomationExecution.count(),
      ]);
      return { totalOrgs, activeOrgs, queuedOutbox, failedOutbox, workflowExecs };
    });
  }

  private groupRows(rows: any[], field: string, sumField?: string) {
    const map = new Map<string, { count: number; totalInr: number }>();
    for (const r of rows) {
      const key = String(r[field] ?? "UNKNOWN");
      const cur = map.get(key) ?? { count: 0, totalInr: 0 };
      cur.count += 1;
      if (sumField && r[sumField] !== undefined && r[sumField] !== null) {
        cur.totalInr += Number(r[sumField]);
      }
      map.set(key, cur);
    }
    return Array.from(map.entries()).map(([group, vals]) => ({
      group,
      count: vals.count,
      ...(sumField ? { totalInr: Number(vals.totalInr.toFixed(2)) } : {}),
    }));
  }
}
