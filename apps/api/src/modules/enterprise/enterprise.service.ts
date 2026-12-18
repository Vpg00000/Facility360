import argon2 from "argon2";
import {
  BadRequestException,
  ForbiddenException,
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
import { RealtimePublisher } from "../../common/realtime.publisher";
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
    private readonly entitlementService: EntitlementService,
    private readonly realtime: RealtimePublisher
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

  private async probeEndpoint(endpointUrl: string | null | undefined): Promise<{ ok: boolean; detail: string }> {
    if (!endpointUrl) {
      return { ok: false, detail: "No endpointUrl configured" };
    }
    try {
      const parsed = new URL(endpointUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return { ok: false, detail: `Unsupported protocol ${parsed.protocol}` };
      }
      const res = await fetch(parsed.toString(), {
        method: "HEAD",
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok || res.status === 405 || res.status === 401 || res.status === 403) {
        return { ok: true, detail: `HTTP ${res.status}` };
      }
      return { ok: false, detail: `HTTP ${res.status}` };
    } catch (err) {
      return { ok: false, detail: err instanceof Error ? err.message : "Probe failed" };
    }
  }

  async upsertIntegration(ctx: ServerAuthContext, dto: UpsertIntegrationInput) {
    const tenantId = requireTenantId(ctx);
    const probe = dto.isEnabled ? await this.probeEndpoint(dto.endpointUrl) : null;
    const derivedStatus = !dto.isEnabled
      ? "DISABLED"
      : probe?.ok
        ? "CONNECTED"
        : dto.endpointUrl
          ? "PENDING_VERIFICATION"
          : "UNCONFIGURED";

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
          status: derivedStatus,
          lastSyncedAt: probe?.ok ? new Date() : undefined,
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
          status: derivedStatus,
          lastSyncedAt: probe?.ok ? new Date() : null,
          configJson: (dto.configJson ?? {}) as Prisma.InputJsonValue,
          updatedById: ctx.userId,
        },
      });

      await tx.integrationLog.create({
        data: {
          tenantId,
          connectionId: connection.id,
          direction: "CONFIG",
          status: !dto.isEnabled || probe?.ok ? "SUCCESS" : "WARNING",
          summary: `Updated ${dto.providerKey} (${derivedStatus}${probe ? `: ${probe.detail}` : ""})`,
        },
      });

      return connection;
    });
  }

  async testIntegrationConnection(ctx: ServerAuthContext, providerKey: string) {
    const tenantId = requireTenantId(ctx);
    const connection = await this.prisma.withTenant(tenantId, (tx) =>
      tx.integrationConnection.findUnique({
        where: { tenantId_providerKey: { tenantId, providerKey } },
      })
    );
    if (!connection) {
      throw new NotFoundException(`Integration ${providerKey} not found.`);
    }

    const probe = await this.probeEndpoint(connection.endpointUrl);
    const nextStatus = probe.ok ? "CONNECTED" : "ERROR";

    return this.prisma.withTenant(tenantId, async (tx) => {
      const updated = await tx.integrationConnection.update({
        where: { id: connection.id },
        data: {
          status: nextStatus,
          ...(probe.ok ? { lastSyncedAt: new Date() } : {}),
          updatedById: ctx.userId,
        },
      });
      await tx.integrationLog.create({
        data: {
          tenantId,
          connectionId: connection.id,
          direction: "OUTBOUND",
          status: probe.ok ? "SUCCESS" : "ERROR",
          summary: `Connection probe ${nextStatus}: ${probe.detail}`,
        },
      });
      return { connection: updated, probe };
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
    const isUnitScoped = ctx.allowedUnitIds !== null;
    const canTriageComplaints =
      !isUnitScoped &&
      (ctx.permissions.includes(PERMISSIONS.COMPLAINT_ASSIGN) ||
        ctx.permissions.includes(PERMISSIONS.COMPLAINT_APPROVE));
    const canViewWorkOrders =
      !isUnitScoped && ctx.permissions.includes(PERMISSIONS.WORK_ORDER_READ);
    const propFilter = dto.propertyId ? { propertyId: dto.propertyId } : propertyScopeWhere(ctx);
    const complaintScopeFilter: Prisma.ComplaintWhereInput = canTriageComplaints
      ? {}
      : {
          OR: [
            { reportedById: ctx.userId },
            ...(ctx.allowedUnitIds && ctx.allowedUnitIds.length > 0
              ? [{ unitId: { in: ctx.allowedUnitIds } }]
              : []),
          ],
        };
    const stockStoreFilter: Prisma.StockBalanceWhereInput = dto.propertyId
      ? { store: { propertyId: dto.propertyId } }
      : ctx.allowedPropertyIds !== null
        ? {
            store: {
              OR: [
                { propertyId: { in: ctx.allowedPropertyIds } },
                { propertyId: null },
              ],
            },
          }
        : {};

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
          where: {
            tenantId,
            ...propFilter,
            ...complaintScopeFilter,
            status: { in: ["OPEN", "ACKNOWLEDGED", "IN_PROGRESS"] },
          },
        }),
        tx.complaint.findMany({
          where: { tenantId, ...propFilter, ...complaintScopeFilter },
          include: { category: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        canViewWorkOrders || !isUnitScoped
          ? tx.workOrder.findMany({
              where: {
                tenantId,
                ...propFilter,
                status: { in: ["SUBMITTED", "READY_FOR_DISPATCH", "ASSIGNED", "ACCEPTED", "IN_PROGRESS"] },
                slaDueAt: { lt: new Date() },
              },
              select: { id: true, woNumber: true, title: true, priority: true },
              take: 5,
            })
          : Promise.resolve([]),
        !isUnitScoped
          ? tx.maintenanceSchedule.findMany({
              where: {
                tenantId,
                ...propFilter,
                isActive: true,
                nextDueAt: { lte: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) },
              },
              select: { id: true, title: true, nextDueAt: true },
              take: 5,
            })
          : Promise.resolve([]),
        !isUnitScoped
          ? tx.utilityMeterReading.findMany({
              where: { tenantId, ...propFilter, isAnomaly: true },
              select: { id: true, meterCode: true, utilityType: true, readingValue: true, unit: true, anomalyNote: true },
              orderBy: { recordedAt: "desc" },
              take: 5,
            })
          : Promise.resolve([]),
        canViewInventory && !isUnitScoped
          ? tx.stockBalance.findMany({
              where: { tenantId, ...stockStoreFilter },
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

  /**
   * Submit an organisation-scoped privacy erasure request. This only creates a
   * PENDING request — nothing is erased until a different authorised approver
   * approves and a separate execute call runs. Organisation-scoped erasure
   * removes the subject's membership, occupancy links and employee flag
   * inside THIS tenant only; the global account and other tenants are
   * untouched. Global anonymisation is a platform-level operation.
   */
  async requestTenantAnonymise(
    ctx: ServerAuthContext,
    targetUserId: string,
    dto: DpdpAnonymiseInput
  ) {
    const tenantId = requireTenantId(ctx);
    // Self-service erasure requests are allowed — they only create a PENDING
    // request. Approval requires a *different* admin (enforced below), so a
    // user cannot unilaterally erase themselves.

    return this.prisma.withTenant(tenantId, async (tx) => {
      const membership = await tx.organisationMember.findFirst({
        where: { tenantId, userId: targetUserId, status: "ACTIVE" },
      });
      if (!membership) {
        throw new NotFoundException("Active user membership not found in this organisation.");
      }

      // Prevent duplicate open requests for the same subject.
      const open = await tx.dpdpPrivacyRequest.findFirst({
        where: {
          tenantId,
          subjectUserId: targetUserId,
          requestType: "ANONYMISE",
          scope: "TENANT",
          status: { in: ["PENDING", "APPROVED"] },
        },
      });
      if (open) {
        throw new BadRequestException({
          code: "PRIVACY_REQUEST_EXISTS",
          message: "An open erasure request already exists for this member.",
        });
      }

      const req = await tx.dpdpPrivacyRequest.create({
        data: {
          tenantId,
          subjectUserId: targetUserId,
          actorUserId: ctx.userId,
          requestType: "ANONYMISE",
          scope: "TENANT",
          status: "PENDING",
          reason: dto.reason,
          retentionNote:
            "Organisation-scoped erasure removes membership, occupancy links and employee flag for this tenant only. Global identity, other tenants, statutory invoices, tax snapshots and audit trails are retained.",
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "DPDP_ERASURE_REQUESTED",
          entityType: "dpdp_privacy_requests",
          entityId: req.id,
          metadata: { targetUserId, scope: "TENANT" },
        },
      });

      return req;
    });
  }

  /**
   * Approve a pending erasure request. Separation of duties: the requester
   * cannot approve their own request. Returns an impact summary the UI must
   * display before the separate execute step.
   */
  async approvePrivacyRequest(ctx: ServerAuthContext, requestId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const req = await tx.dpdpPrivacyRequest.findFirst({
        where: { id: requestId, tenantId },
      });
      if (!req) throw new NotFoundException("Privacy request not found.");
      if (req.status !== "PENDING") {
        throw new BadRequestException({
          code: "INVALID_STATE",
          message: `Request is ${req.status}; only PENDING requests can be approved.`,
        });
      }
      if (req.actorUserId === ctx.userId) {
        throw new ForbiddenException({
          code: "SELF_APPROVAL_BLOCKED",
          message: "The requester cannot approve their own privacy request.",
        });
      }

      const [membership, occupancyCount, employee] = await Promise.all([
        tx.organisationMember.findFirst({
          where: { tenantId, userId: req.subjectUserId },
          select: { status: true, memberType: true },
        }),
        tx.propertyOccupancy.count({
          where: { tenantId, userId: req.subjectUserId, isActive: true },
        }),
        tx.employee.findFirst({
          where: { tenantId, userId: req.subjectUserId },
          select: { status: true, department: true },
        }),
      ]);

      const updated = await tx.dpdpPrivacyRequest.update({
        where: { id: req.id },
        data: {
          status: "APPROVED",
          approvedById: ctx.userId,
          decidedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "DPDP_ERASURE_APPROVED",
          entityType: "dpdp_privacy_requests",
          entityId: req.id,
          metadata: { targetUserId: req.subjectUserId, scope: req.scope },
        },
      });

      return {
        request: updated,
        impact: {
          scope: req.scope,
          subjectUserId: req.subjectUserId,
          membershipStatus: membership?.status ?? null,
          memberType: membership?.memberType ?? null,
          activeOccupancies: occupancyCount,
          employeeDepartment: employee?.department ?? null,
          globalAccountAffected: req.scope === "PLATFORM",
          retained:
            "Statutory invoices, tax snapshots, financial records, audit trails and other tenants' data are never modified by tenant-scoped erasure.",
        },
      };
    });
  }

  async rejectPrivacyRequest(
    ctx: ServerAuthContext,
    requestId: string,
    reason?: string
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const req = await tx.dpdpPrivacyRequest.findFirst({
        where: { id: requestId, tenantId },
      });
      if (!req) throw new NotFoundException("Privacy request not found.");
      if (req.status !== "PENDING") {
        throw new BadRequestException({
          code: "INVALID_STATE",
          message: `Request is ${req.status}; only PENDING requests can be rejected.`,
        });
      }
      if (req.actorUserId === ctx.userId) {
        throw new ForbiddenException({
          code: "SELF_APPROVAL_BLOCKED",
          message: "The requester cannot decide their own privacy request.",
        });
      }
      const updated = await tx.dpdpPrivacyRequest.update({
        where: { id: req.id },
        data: {
          status: "REJECTED",
          approvedById: ctx.userId,
          decidedAt: new Date(),
          reason: reason ?? req.reason,
        },
      });
      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "DPDP_ERASURE_REJECTED",
          entityType: "dpdp_privacy_requests",
          entityId: req.id,
          metadata: { targetUserId: req.subjectUserId, reason: reason ?? null },
        },
      });
      return updated;
    });
  }

  /**
   * Execute an APPROVED tenant-scoped erasure. Idempotent: the executedAt
   * claim is a conditional update, so duplicate/concurrent calls cannot
   * repeat the destructive work.
   */
  async executePrivacyRequest(ctx: ServerAuthContext, requestId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const req = await tx.dpdpPrivacyRequest.findFirst({
        where: { id: requestId, tenantId },
      });
      if (!req) throw new NotFoundException("Privacy request not found.");
      if (req.scope !== "TENANT") {
        throw new BadRequestException({
          code: "PLATFORM_SCOPE",
          message: "Platform-scoped requests are executed via the platform endpoint.",
        });
      }
      if (req.status === "EXECUTED" || req.executedAt) {
        return { request: req, alreadyExecuted: true };
      }
      if (req.status !== "APPROVED") {
        throw new BadRequestException({
          code: "NOT_APPROVED",
          message: "Only APPROVED requests can be executed.",
        });
      }

      // Atomic claim — concurrent executions collapse to one winner.
      const claim = await tx.dpdpPrivacyRequest.updateMany({
        where: { id: req.id, status: "APPROVED", executedAt: null },
        data: { executedAt: new Date(), status: "EXECUTED" },
      });
      if (claim.count === 0) {
        const fresh = await tx.dpdpPrivacyRequest.findUnique({ where: { id: req.id } });
        return { request: fresh, alreadyExecuted: true };
      }

      const now = new Date();
      await tx.organisationMember.updateMany({
        where: { tenantId, userId: req.subjectUserId, status: "ACTIVE" },
        data: { status: "DEACTIVATED" },
      });
      await tx.propertyOccupancy.updateMany({
        where: { tenantId, userId: req.subjectUserId, isActive: true },
        data: { isActive: false, moveOutDate: now },
      });
      await tx.employee.updateMany({
        where: { tenantId, userId: req.subjectUserId, status: "ACTIVE" },
        data: { status: "INACTIVE" },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "DPDP_TENANT_ERASURE_EXECUTED",
          entityType: "dpdp_privacy_requests",
          entityId: req.id,
          metadata: { targetUserId: req.subjectUserId, scope: "TENANT" },
        },
      });

      const fresh = await tx.dpdpPrivacyRequest.findUnique({ where: { id: req.id } });
      return { request: fresh, alreadyExecuted: false };
    });
  }

  /**
   * Platform-level global anonymisation. Requires a platform admin, the
   * PLATFORM_PRIVACY_MANAGE permission (controller) and step-up password
   * re-verification. This is the ONLY path that rewrites global identity;
   * it revokes all sessions and emits a realtime revocation for every device.
   */
  async anonymiseUserGlobal(
    ctx: ServerAuthContext,
    targetUserId: string,
    dto: DpdpAnonymiseInput
  ) {
    if (!ctx.isPlatformUser) {
      throw new ForbiddenException({
        code: "PLATFORM_ONLY",
        message: "Global anonymisation is a platform-level operation.",
      });
    }
    if (targetUserId === ctx.userId) {
      throw new BadRequestException({
        code: "SELF_ANONYMISE_BLOCKED",
        message: "Administrators cannot anonymise their own account.",
      });
    }

    const result = await this.prisma.withPlatform(async (tx) => {
      const target = await tx.user.findUnique({ where: { id: targetUserId } });
      if (!target || target.deletedAt) {
        throw new NotFoundException("User not found.");
      }
      if (target.status === "DEACTIVATED" && target.email.includes("@anonymised.")) {
        return { alreadyAnonymised: true as const };
      }

      // Step-up: require the actor's current password.
      if (!dto.password) {
        throw new BadRequestException({
          code: "STEP_UP_REQUIRED",
          message: "Re-enter your password to authorise global anonymisation.",
        });
      }
      const actor = await tx.user.findUnique({ where: { id: ctx.userId } });
      const ok = actor ? await argon2.verify(actor.passwordHash, dto.password) : false;
      if (!ok) {
        throw new ForbiddenException({
          code: "STEP_UP_FAILED",
          message: "Password verification failed.",
        });
      }

      const anonymisedEmail = `anon_${targetUserId.slice(0, 8)}_${Date.now()}@anonymised.facility360.invalid`;
      const retentionNote =
        "Personal identifiers anonymised per DPDP request; statutory invoices, tax snapshots & audit trails retained.";

      await tx.user.update({
        where: { id: targetUserId },
        data: {
          email: anonymisedEmail,
          emailNormalized: anonymisedEmail,
          phone: null,
          phoneNormalized: null,
          displayName: "Anonymised Data Principal",
          status: "DEACTIVATED",
          deactivatedAt: new Date(),
          mfaEnabled: false,
          mfaSecretEnc: null,
          mfaPendingSecretEnc: null,
          mfaPendingAt: null,
        },
      });

      await tx.userProfile.updateMany({
        where: { userId: targetUserId },
        data: { fullName: "Anonymised Data Principal", avatarKey: null },
      });

      await tx.mfaRecoveryCode.deleteMany({ where: { userId: targetUserId } });
      await tx.userSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          tenantId: null,
          actorId: ctx.userId,
          action: "DPDP_GLOBAL_ANONYMISED",
          entityType: "User",
          entityId: targetUserId,
          metadata: { reason: dto.reason, retentionNote },
        },
      });

      return { alreadyAnonymised: false as const };
    });

    if (!result.alreadyAnonymised) {
      // Realtime denylist for every outstanding access token of this user.
      this.realtime.revokeSession(targetUserId, null, 24 * 60 * 60);
    }
    return { anonymised: true, alreadyAnonymised: result.alreadyAnonymised };
  }
}
