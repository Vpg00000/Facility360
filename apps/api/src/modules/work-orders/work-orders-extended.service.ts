import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { MaterialRequestStatus, Prisma, WorkOrderStatus } from "@facility360/database";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { assertPropertyAccess, propertyScopeWhere, requireTenantId } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class WorkOrdersExtendedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async issueMaterial(ctx: ServerAuthContext, materialId: string, quantityIssued: number) {
    const tenantId = requireTenantId(ctx);
    if (!Number.isFinite(quantityIssued) || quantityIssued <= 0) {
      throw new BadRequestException({ code: "INVALID_QUANTITY", message: "quantityIssued must be positive" });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM work_order_materials WHERE id = ${materialId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;
      const mat = await tx.workOrderMaterial.findFirst({
        where: { id: materialId, tenantId },
        include: { workOrder: { select: { propertyId: true } } },
      });
      if (!mat) throw new NotFoundException({ code: "MATERIAL_NOT_FOUND", message: "Work order material not found" });
      assertPropertyAccess(ctx, mat.workOrder.propertyId);

      if (mat.status !== MaterialRequestStatus.APPROVED && mat.status !== MaterialRequestStatus.PARTIALLY_ISSUED) {
        throw new ConflictException({
          code: "MATERIAL_NOT_APPROVED",
          message: `Material must be APPROVED before issue (current: ${mat.status})`,
        });
      }

      const alreadyIssued = Number(mat.quantityIssued);
      const approved = Number(mat.quantityApproved);
      if (alreadyIssued + quantityIssued > approved) {
        throw new ConflictException({
          code: "EXCEEDS_APPROVED_QTY",
          message: `Cannot issue ${quantityIssued}; remaining approved quantity is ${approved - alreadyIssued}`,
        });
      }

      if (mat.itemId && mat.storeId) {
        await tx.$executeRaw`SELECT id FROM stock_balances WHERE tenant_id = ${tenantId}::uuid AND store_id = ${mat.storeId}::uuid AND item_id = ${mat.itemId}::uuid FOR UPDATE`;
        const bal = await tx.stockBalance.findFirst({
          where: { tenantId, storeId: mat.storeId, itemId: mat.itemId },
        });
        if (!bal || Number(bal.quantity) < quantityIssued) {
          throw new ConflictException({
            code: "INSUFFICIENT_STOCK",
            message: "Insufficient store stock to issue requested quantity",
          });
        }
        await tx.stockBalance.update({
          where: { id: bal.id },
          data: { quantity: Number(bal.quantity) - quantityIssued },
        });
        await tx.stockMovement.create({
          data: {
            tenantId,
            storeId: mat.storeId,
            itemId: mat.itemId,
            movementType: "ISSUE_OUT",
            quantity: quantityIssued,
            referenceNote: `Issued to WO ${mat.workOrderId} (${mat.id})`,
            performedById: ctx.userId,
          },
        });
      }

      const totalIssued = alreadyIssued + quantityIssued;
      const nextStatus =
        totalIssued >= approved ? MaterialRequestStatus.ISSUED : MaterialRequestStatus.PARTIALLY_ISSUED;

      const updated = await tx.workOrderMaterial.update({
        where: { id: materialId },
        data: { quantityIssued: totalIssued, status: nextStatus },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "WO_MATERIAL_ISSUED",
        entityType: "WorkOrderMaterial",
        entityId: materialId,
        metadata: { quantityIssued, totalIssued, status: nextStatus },
      });
      return updated;
    });
  }

  async returnMaterial(ctx: ServerAuthContext, materialId: string, quantityReturned: number) {
    const tenantId = requireTenantId(ctx);
    if (!Number.isFinite(quantityReturned) || quantityReturned <= 0) {
      throw new BadRequestException({ code: "INVALID_QUANTITY", message: "quantityReturned must be positive" });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM work_order_materials WHERE id = ${materialId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;
      const mat = await tx.workOrderMaterial.findFirst({
        where: { id: materialId, tenantId },
        include: { workOrder: { select: { propertyId: true } } },
      });
      if (!mat) throw new NotFoundException({ code: "MATERIAL_NOT_FOUND", message: "Work order material not found" });
      assertPropertyAccess(ctx, mat.workOrder.propertyId);

      const issued = Number(mat.quantityIssued);
      const alreadyReturned = Number(mat.quantityReturned);
      if (alreadyReturned + quantityReturned > issued) {
        throw new ConflictException({
          code: "EXCEEDS_ISSUED_QTY",
          message: `Cannot return ${quantityReturned}; issued balance is ${issued - alreadyReturned}`,
        });
      }

      if (mat.itemId && mat.storeId) {
        const bal = await tx.stockBalance.findFirst({
          where: { tenantId, storeId: mat.storeId, itemId: mat.itemId },
        });
        if (bal) {
          await tx.stockBalance.update({
            where: { id: bal.id },
            data: { quantity: Number(bal.quantity) + quantityReturned },
          });
          await tx.stockMovement.create({
            data: {
              tenantId,
              storeId: mat.storeId,
              itemId: mat.itemId,
              movementType: "ADJUSTMENT",
              quantity: quantityReturned,
              referenceNote: `Returned from WO ${mat.workOrderId} (${mat.id})`,
              performedById: ctx.userId,
            },
          });
        }
      }

      const updated = await tx.workOrderMaterial.update({
        where: { id: materialId },
        data: {
          quantityReturned: alreadyReturned + quantityReturned,
          status: MaterialRequestStatus.RETURNED,
        },
      });
      return updated;
    });
  }

  async getWorkSchedule(
    ctx: ServerAuthContext,
    propertyId?: string,
    fromDate?: string,
    toDate?: string
  ) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workOrder.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          status: { notIn: [WorkOrderStatus.CLOSED, WorkOrderStatus.CANCELLED] },
          ...(fromDate || toDate
            ? {
                plannedStartAt: {
                  ...(fromDate ? { gte: new Date(fromDate) } : {}),
                  ...(toDate ? { lte: new Date(toDate) } : {}),
                },
              }
            : {}),
        },
        select: {
          id: true,
          woNumber: true,
          title: true,
          priority: true,
          status: true,
          plannedStartAt: true,
          plannedEndAt: true,
          assignedToId: true,
          teamId: true,
          property: { select: { id: true, name: true } },
          assignedTo: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: [{ plannedStartAt: "asc" }, { createdAt: "desc" }],
        take: 200,
      })
    );
  }

  async getMaintenanceReports(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    const scope: Prisma.WorkOrderWhereInput = {
      tenantId,
      ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
    };

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [completedWos, openWos, breakdowns, downtimes, totalOccurrences, generatedOccurrences] =
        await Promise.all([
          tx.workOrder.findMany({
            where: {
              ...scope,
              status: { in: [WorkOrderStatus.COMPLETED, WorkOrderStatus.CLOSED] },
              actualStartAt: { not: null },
              actualEndAt: { not: null },
            },
            select: { actualStartAt: true, actualEndAt: true },
            take: 500,
          }),
          tx.workOrder.groupBy({
            by: ["priority"],
            where: { ...scope, status: { notIn: [WorkOrderStatus.COMPLETED, WorkOrderStatus.CLOSED, WorkOrderStatus.CANCELLED] } },
            _count: { id: true },
          }),
          tx.maintenanceBreakdown.findMany({
            where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
            select: { assetId: true, detectedAt: true },
            orderBy: { detectedAt: "asc" },
            take: 500,
          }),
          tx.downtimeRecord.aggregate({
            where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
            _sum: { durationMinutes: true },
          }),
          tx.maintenanceOccurrence.count({
            where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
          }),
          tx.maintenanceOccurrence.count({
            where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)), status: "GENERATED" },
          }),
        ]);

      const repairDurations = completedWos
        .map((w) => (w.actualEndAt!.getTime() - w.actualStartAt!.getTime()) / 3_600_000)
        .filter((h) => h >= 0);
      const mttrHours =
        repairDurations.length > 0
          ? Number((repairDurations.reduce((a, b) => a + b, 0) / repairDurations.length).toFixed(2))
          : null;

      let mtbfHours: number | null = null;
      if (breakdowns.length >= 2) {
        const spanHours =
          (breakdowns[breakdowns.length - 1].detectedAt.getTime() - breakdowns[0].detectedAt.getTime()) / 3_600_000;
        mtbfHours = Number((spanHours / (breakdowns.length - 1)).toFixed(2));
      }

      const pmCompliancePercent =
        totalOccurrences > 0 ? Number(((generatedOccurrences / totalOccurrences) * 100).toFixed(1)) : null;

      return {
        mttrHours,
        mtbfHours,
        pmCompliancePercent,
        totalDowntimeMinutes: downtimes._sum.durationMinutes ?? 0,
        backlogByPriority: openWos.map((g) => ({ priority: g.priority, count: g._count.id })),
        definitions: {
          mttrHours: "Average (actualEndAt - actualStartAt) in hours across completed work orders",
          mtbfHours: "Span between first and last breakdown divided by (breakdowns - 1); null when < 2 breakdowns",
          pmCompliancePercent: "Generated PM occurrences / total PM occurrences * 100",
        },
      };
    });
  }
}
