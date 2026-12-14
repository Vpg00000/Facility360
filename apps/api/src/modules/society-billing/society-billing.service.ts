import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { BillStatus } from "@facility360/database";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
import {
  CreateMaintenanceBillInput,
  PayMaintenanceBillInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

interface DelegatedFlags {
  canViewDues?: boolean;
  canPayMaintenance?: boolean;
}

@Injectable()
export class SocietyBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async createBill(ctx: ServerAuthContext, input: CreateMaintenanceBillInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const totalInr = Number((input.amountInr + input.taxInr + input.lateFeeInr).toFixed(2));
    const billNumber = `BILL-${input.billingMonth.replace("-", "")}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

    const bill = await this.prisma.withTenant(tenantId, async (tx) => {
      const unit = await tx.unit.findFirst({
        where: { id: input.unitId, tenantId, floor: { building: { propertyId: input.propertyId } } },
      });
      if (!unit) {
        throw new NotFoundException({ code: "UNIT_NOT_FOUND", message: "Unit not found in property" });
      }

      const existing = await tx.maintenanceBill.findUnique({
        where: {
          tenantId_unitId_billingMonth: {
            tenantId,
            unitId: input.unitId,
            billingMonth: input.billingMonth,
          },
        },
      });
      if (existing) {
        throw new ConflictException({
          code: "BILL_ALREADY_EXISTS",
          message: `Maintenance bill already issued for ${input.billingMonth}`,
        });
      }

      return tx.maintenanceBill.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId,
          billNumber,
          billingMonth: input.billingMonth,
          amountInr: input.amountInr,
          taxInr: input.taxInr,
          lateFeeInr: input.lateFeeInr,
          totalInr,
          dueDate: new Date(input.dueDate),
          status: BillStatus.ISSUED,
          isImmutable: true,
        },
        include: { unit: { select: { unitNumber: true } } },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "MAINTENANCE_BILL_ISSUED",
      entityType: "MaintenanceBill",
      entityId: bill.id,
      metadata: { billNumber: bill.billNumber, totalInr },
    });

    return bill;
  }

  async listBills(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const isFinanceStaff = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.FINANCE_INVOICE_CREATE,
      PERMISSIONS.FINANCE_INVOICE_APPROVE,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) => {
      let unitFilter: { unitId?: { in: string[] } } = {};

      if (!isFinanceStaff) {
        const occupancies = await tx.propertyOccupancy.findMany({
          where: { tenantId, userId: ctx.userId, isActive: true },
        });
        const permittedUnitIds = occupancies
          .filter((occ) => {
            if (occ.occupancyRole === "OWNER" || occ.occupancyRole === "TENANT") return true;
            const flags = (occ.delegatedPermissions ?? {}) as DelegatedFlags;
            return flags.canViewDues === true;
          })
          .map((o) => o.unitId);

        if (permittedUnitIds.length === 0) {
          throw new ForbiddenException({
            code: "FINANCIAL_ACCESS_DENIED",
            message: "You do not have permission to view unit maintenance dues",
          });
        }
        unitFilter = { unitId: { in: permittedUnitIds } };
      }

      return tx.maintenanceBill.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...unitFilter,
        },
        include: {
          property: { select: { id: true, name: true } },
          unit: { select: { id: true, unitNumber: true } },
          receipts: { orderBy: { paidAt: "desc" } },
        },
        orderBy: [{ billingMonth: "desc" }, { createdAt: "desc" }],
      });
    });
  }

  async payBill(
    ctx: ServerAuthContext,
    billId: string,
    input: PayMaintenanceBillInput
  ) {
    const tenantId = requireTenantId(ctx);
    const isFinanceStaff = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.FINANCE_INVOICE_CREATE,
      PERMISSIONS.FINANCE_INVOICE_APPROVE,
    ]);

    const result = await this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM maintenance_bills WHERE id = ${billId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const bill = await tx.maintenanceBill.findFirst({
        where: { id: billId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!bill) {
        throw new NotFoundException({ code: "BILL_NOT_FOUND", message: "Maintenance bill not found" });
      }

      if (!isFinanceStaff) {
        const occ = await tx.propertyOccupancy.findFirst({
          where: { tenantId, unitId: bill.unitId, userId: ctx.userId, isActive: true },
        });
        const flags = (occ?.delegatedPermissions ?? {}) as DelegatedFlags;
        const allowed =
          occ &&
          (occ.occupancyRole === "OWNER" ||
            occ.occupancyRole === "TENANT" ||
            flags.canPayMaintenance === true);
        if (!allowed) {
          throw new ForbiddenException({
            code: "PAYMENT_ACCESS_DENIED",
            message: "You are not authorised to pay maintenance dues for this unit",
          });
        }
      }

      const remaining = Number(bill.totalInr) - Number(bill.paidInr);
      if (remaining <= 0) {
        throw new BadRequestException({ code: "BILL_ALREADY_PAID", message: "Bill is already fully paid" });
      }
      if (input.amountInr > remaining + 0.01) {
        throw new BadRequestException({
          code: "OVERPAYMENT_NOT_ALLOWED",
          message: `Payment amount exceeds remaining balance (${remaining.toFixed(2)})`,
        });
      }

      const receiptNumber = `RCPT-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto
        .randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;

      const receipt = await tx.maintenanceReceipt.create({
        data: {
          tenantId,
          billId: bill.id,
          receiptNumber,
          amountPaidInr: input.amountInr,
          paymentMethod: input.paymentMethod,
          referenceNo: input.referenceNo ?? null,
          recordedById: ctx.userId,
        },
      });

      const nextPaid = Number((Number(bill.paidInr) + input.amountInr).toFixed(2));
      const nextStatus =
        nextPaid >= Number(bill.totalInr) - 0.01
          ? BillStatus.PAID
          : BillStatus.PARTIALLY_PAID;

      const updatedBill = await tx.maintenanceBill.update({
        where: { id: bill.id },
        data: { paidInr: nextPaid, status: nextStatus },
      });

      return { bill: updatedBill, receipt };
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "MAINTENANCE_PAYMENT_RECORDED",
      entityType: "MaintenanceReceipt",
      entityId: result.receipt.id,
      metadata: {
        billId,
        receiptNumber: result.receipt.receiptNumber,
        amountInr: input.amountInr,
      },
    });

    return result;
  }
}
