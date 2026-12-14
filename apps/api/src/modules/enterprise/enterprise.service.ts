import {
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AskAiInput,
  DpdpAnonymiseInput,
  RecordUtilityReadingInput,
  UpsertIntegrationInput,
} from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { EntitlementService } from "../saas/entitlement.service";

@Injectable()
export class EnterpriseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlementService: EntitlementService
  ) {}

  async listUtilityReadings(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) {
      assertPropertyAccess(ctx, propertyId);
    }

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.utilityMeterReading.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: { property: { select: { id: true, name: true, code: true } } },
        orderBy: { recordedAt: "desc" },
        take: 100,
      })
    );
  }

  async recordUtilityReading(ctx: ServerAuthContext, dto: RecordUtilityReadingInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, dto.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const property = await tx.property.findFirst({
        where: { id: dto.propertyId, tenantId, deletedAt: null },
      });
      if (!property) {
        throw new NotFoundException("Property not found in tenant.");
      }

      const previousReadings = await tx.utilityMeterReading.findMany({
        where: { tenantId, propertyId: dto.propertyId, meterCode: dto.meterCode },
        orderBy: { recordedAt: "desc" },
        take: 10,
      });

      let isAnomaly = false;
      let anomalyNote: string | null = null;
      if (previousReadings.length > 0) {
        const avg =
          previousReadings.reduce((sum, r) => sum + Number(r.readingValue), 0) /
          previousReadings.length;
        if (avg > 0 && dto.readingValue > avg * 1.5) {
          isAnomaly = true;
          anomalyNote = `Abnormal consumption spike: ${dto.readingValue} ${dto.unit} exceeds trailing baseline (${avg.toFixed(1)} ${dto.unit}) by >50%.`;
        }
      }

      const reading = await tx.utilityMeterReading.create({
        data: {
          tenantId,
          propertyId: dto.propertyId,
          meterCode: dto.meterCode,
          utilityType: dto.utilityType,
          readingValue: dto.readingValue,
          unit: dto.unit,
          source: dto.source,
          isAnomaly,
          anomalyNote,
          recordedById: ctx.userId,
          recordedAt: dto.recordedAt ? new Date(dto.recordedAt) : new Date(),
        },
        include: { property: { select: { id: true, name: true, code: true } } },
      });

      if (dto.source === "SMART_METER_IOT") {
        const conn = await tx.integrationConnection.findFirst({
          where: { tenantId, providerKey: "SMART_METER_MQTT", isEnabled: true },
        });
        if (conn) {
          await tx.integrationLog.create({
            data: {
              tenantId,
              connectionId: conn.id,
              direction: "INBOUND",
              status: isAnomaly ? "WARNING_ANOMALY" : "SUCCESS",
              summary: `Ingested ${dto.meterCode}: ${dto.readingValue} ${dto.unit}`,
            },
          });
          await tx.integrationConnection.update({
            where: { id: conn.id },
            data: { lastSyncedAt: new Date() },
          });
        }
      }

      return reading;
    });
  }

  async listIntegrations(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.integrationConnection.findMany({
        where: { tenantId },
        include: {
          logs: { orderBy: { createdAt: "desc" }, take: 5 },
        },
        orderBy: { providerKey: "asc" },
      })
    );
  }

  async upsertIntegration(ctx: ServerAuthContext, dto: UpsertIntegrationInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const connection = await tx.integrationConnection.upsert({
        where: {
          tenantId_providerKey: { tenantId, providerKey: dto.providerKey },
        },
        update: {
          displayName: dto.displayName,
          endpointUrl: dto.endpointUrl ?? null,
          apiKeyHint: dto.apiKeyHint ?? null,
          isEnabled: dto.isEnabled,
          status: dto.isEnabled ? "CONNECTED" : "DISABLED",
          configJson: (dto.configJson ?? {}) as Prisma.InputJsonValue,
          updatedById: ctx.userId,
        },
        create: {
          tenantId,
          providerKey: dto.providerKey,
          displayName: dto.displayName,
          endpointUrl: dto.endpointUrl ?? null,
          apiKeyHint: dto.apiKeyHint ?? null,
          isEnabled: dto.isEnabled,
          status: dto.isEnabled ? "CONNECTED" : "DISABLED",
          configJson: (dto.configJson ?? {}) as Prisma.InputJsonValue,
          updatedById: ctx.userId,
        },
      });

      await tx.integrationLog.create({
        data: {
          tenantId,
          connectionId: connection.id,
          direction: "CONFIG",
          status: "SUCCESS",
          summary: `Updated ${dto.providerKey} (${dto.isEnabled ? "ENABLED" : "DISABLED"})`,
        },
      });

      return connection;
    });
  }

  async askFacility360(ctx: ServerAuthContext, dto: AskAiInput) {
    const tenantId = requireTenantId(ctx);
    await this.entitlementService.assertEntitlement(tenantId, "mod_ai_assistant");

    if (dto.propertyId) {
      assertPropertyAccess(ctx, dto.propertyId);
    }

    const canViewFinance = ctx.permissions.includes(PERMISSIONS.FINANCE_VIEW);
    const canViewInventory = ctx.permissions.includes(PERMISSIONS.INVENTORY_READ);
    const propFilter = dto.propertyId ? { propertyId: dto.propertyId } : propertyScopeWhere(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        openComplaints,
        recentComplaints,
        overdueWorkOrders,
        upcomingPm,
        utilityAnomalies,
        lowStockBalances,
        invoiceAgg,
        expenseAgg,
      ] = await Promise.all([
        tx.complaint.count({
          where: { tenantId, ...propFilter, status: { in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] } },
        }),
        tx.complaint.findMany({
          where: { tenantId, ...propFilter },
          include: { category: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        tx.workOrder.findMany({
          where: {
            tenantId,
            ...propFilter,
            status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS"] },
            slaDueAt: { lt: new Date() },
          },
          select: { id: true, woNumber: true, title: true, priority: true },
          take: 5,
        }),
        tx.maintenanceSchedule.findMany({
          where: {
            tenantId,
            ...propFilter,
            isActive: true,
            nextDueAt: { lte: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) },
          },
          select: { id: true, title: true, nextDueAt: true },
          take: 5,
        }),
        tx.utilityMeterReading.findMany({
          where: { tenantId, ...propFilter, isAnomaly: true },
          select: { id: true, meterCode: true, utilityType: true, readingValue: true, unit: true, anomalyNote: true },
          orderBy: { recordedAt: "desc" },
          take: 5,
        }),
        canViewInventory
          ? tx.stockBalance.findMany({
              where: { tenantId },
              include: { item: true, store: true },
            })
          : Promise.resolve([]),
        canViewFinance
          ? tx.invoice.aggregate({
              where: { tenantId, ...propFilter, status: { in: ["ISSUED", "PAID"] } },
              _sum: { subtotalInr: true },
              _count: { id: true },
            })
          : Promise.resolve(null),
        canViewFinance
          ? tx.expense.aggregate({
              where: { tenantId, ...propFilter },
              _sum: { amountInr: true },
              _count: { id: true },
            })
          : Promise.resolve(null),
      ]);

      const categoryCounts = new Map<string, number>();
      for (const c of recentComplaints) {
        const name = c.category?.name ?? "GENERAL";
        categoryCounts.set(name, (categoryCounts.get(name) ?? 0) + 1);
      }
      const topComplaintCategories = Array.from(categoryCounts.entries())
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);

      const lowStock = lowStockBalances.filter(
        (b) => Number(b.quantity) <= b.item.reorderLevel
      );

      const recommendations: string[] = [];
      if (topComplaintCategories[0]) {
        recommendations.push(
          `Repeat Complaint Cluster: "${topComplaintCategories[0].category}" accounts for ${topComplaintCategories[0].count} ticket(s). Recommend preventive inspection audit (human supervisor approval required).`
        );
      }
      if (overdueWorkOrders.length > 0) {
        recommendations.push(
          `${overdueWorkOrders.length} SLA-overdue work order(s) require technician reassignment or escalation.`
        );
      }
      if (utilityAnomalies.length > 0) {
        recommendations.push(
          `${utilityAnomalies.length} smart-meter anomaly spike(s) detected (latest: ${utilityAnomalies[0].meterCode} at ${Number(utilityAnomalies[0].readingValue)} ${utilityAnomalies[0].unit}).`
        );
      }
      if (lowStock.length > 0) {
        recommendations.push(
          `${lowStock.length} inventory SKU(s) are at/below reorder threshold (e.g., ${lowStock[0].item.name}). Draft a Purchase Request for procurement approval.`
        );
      }
      if (recommendations.length === 0) {
        recommendations.push(
          "Operations within normal baseline parameters. Continue scheduled Preventive Maintenance cadence."
        );
      }

      const financialSummary = canViewFinance
        ? {
            recognisedRevenueInr: Number(invoiceAgg?._sum.subtotalInr ?? 0),
            recordedExpensesInr: Number(expenseAgg?._sum.amountInr ?? 0),
          }
        : null;

      const answerSummary =
        `Verified Snapshot — Open Complaints: ${openComplaints}, SLA-Overdue Work Orders: ${overdueWorkOrders.length}, ` +
        `Upcoming 14d PM Tasks: ${upcomingPm.length}, Utility Anomalies: ${utilityAnomalies.length}` +
        (financialSummary
          ? `, Recognised Revenue: ₹${financialSummary.recognisedRevenueInr.toLocaleString("en-IN")}, Expenses: ₹${financialSummary.recordedExpensesInr.toLocaleString("en-IN")}.`
          : " (Financial metrics redacted per RBAC policy).");

      const citations = {
        overdueWorkOrderNumbers: overdueWorkOrders.map((w) => w.woNumber),
        anomalyMeterCodes: utilityAnomalies.map((u) => u.meterCode),
        upcomingPmIds: upcomingPm.map((p) => p.id),
      };

      const log = await tx.aiInsightLog.create({
        data: {
          tenantId,
          userId: ctx.userId,
          question: dto.question,
          answerSummary,
          citationsJson: citations as unknown as Prisma.InputJsonValue,
          financeRedacted: !canViewFinance,
        },
      });

      return {
        insightId: log.id,
        question: dto.question,
        advisoryDisclaimer:
          "AI Operational Intelligence provides verified database summaries and advisory estimates only. Financial approvals, permissions, and record closures require authorised human action.",
        financeRedacted: !canViewFinance,
        verifiedRecords: {
          openComplaints,
          topComplaintCategories,
          overdueWorkOrders,
          upcomingPmSchedules: upcomingPm,
          utilityAnomalies,
          lowStockCount: canViewInventory ? lowStock.length : null,
          financialSummary,
        },
        estimatesAndRecommendations: recommendations,
        citations,
      };
    });
  }

  async listAiInsights(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.aiInsightLog.findMany({
        where: { tenantId, userId: ctx.userId },
        orderBy: { createdAt: "desc" },
        take: 20,
      })
    );
  }

  async listPrivacyRequests(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.dpdpPrivacyRequest.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  async exportMyPersonalData(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);

    const exportData = await this.prisma.withPlatform(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: ctx.userId },
        select: {
          id: true,
          email: true,
          phone: true,
          status: true,
          createdAt: true,
          profile: true,
          consentRecords: true,
        },
      });
      const occupancies = await tx.propertyOccupancy.findMany({
        where: { tenantId, userId: ctx.userId },
        include: { property: { select: { name: true, code: true } } },
      });

      return { exportedAt: new Date().toISOString(), user, occupancies };
    });

    await this.prisma.withTenant(tenantId, async (tx) => {
      await tx.dpdpPrivacyRequest.create({
        data: {
          tenantId,
          subjectUserId: ctx.userId,
          actorUserId: ctx.userId,
          requestType: "DATA_EXPORT",
          status: "COMPLETED",
          reason: "DPDP Right to Access personal data export",
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "DPDP_PERSONAL_DATA_EXPORTED",
          entityType: "dpdp_privacy_requests",
          entityId: ctx.userId,
          metadata: { tenantId },
        },
      });
    });

    return exportData;
  }

  async anonymiseUserSubject(
    ctx: ServerAuthContext,
    targetUserId: string,
    dto: DpdpAnonymiseInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const membership = await tx.organisationMember.findFirst({
        where: { tenantId, userId: targetUserId },
      });
      if (!membership) {
        throw new NotFoundException("User membership not found in this organisation.");
      }

      const anonymisedEmail = `anon_${targetUserId.slice(0, 8)}_${Date.now()}@anonymised.facility360.invalid`;
      const retentionNote =
        "Personal identifiers anonymised per DPDP request; statutory invoices, tax snapshots & audit trails retained.";

      await tx.user.update({
        where: { id: targetUserId },
        data: {
          email: anonymisedEmail,
          phone: null,
          status: "DEACTIVATED",
        },
      });

      await tx.userProfile.updateMany({
        where: { userId: targetUserId },
        data: { fullName: "Anonymised Data Principal", avatarKey: null },
      });

      await tx.userSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      const req = await tx.dpdpPrivacyRequest.create({
        data: {
          tenantId,
          subjectUserId: targetUserId,
          actorUserId: ctx.userId,
          requestType: "ANONYMISE",
          status: "COMPLETED",
          reason: dto.reason,
          retentionNote,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "DPDP_USER_ANONYMISED",
          entityType: "dpdp_privacy_requests",
          entityId: req.id,
          metadata: { targetUserId, retentionNote },
        },
      });

      return req;
    });
  }
}
