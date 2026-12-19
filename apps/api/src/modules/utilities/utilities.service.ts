import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertScopedPropertyAccess, propertyScopeWhere, requireTenantId } from "../../common/scope.helper";

export interface TariffSlab {
  upTo: number | null;
  rateInr: number;
}

function computeSlabVariableCharge(consumptionQty: number, slabs: TariffSlab[]): number {
  if (!Array.isArray(slabs) || slabs.length === 0) return 0;
  let remaining = Math.max(0, consumptionQty);
  let prevCap = 0;
  let total = 0;

  for (const slab of slabs) {
    if (remaining <= 0) break;
    const cap = slab.upTo === null || slab.upTo === undefined ? Infinity : Number(slab.upTo);
    const bandWidth = cap === Infinity ? remaining : Math.max(0, cap - prevCap);
    const unitsInSlab = Math.min(remaining, bandWidth);
    total += unitsInSlab * Number(slab.rateInr);
    remaining -= unitsInSlab;
    prevCap = cap;
  }
  return Number(total.toFixed(2));
}

@Injectable()
export class UtilitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async listProviders(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.utilityProvider.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    );
  }

  async createProvider(
    ctx: ServerAuthContext,
    dto: { name: string; category: string; vendorId?: string; supportContact?: string; escalationEmail?: string },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.utilityProvider.create({
        data: {
          tenantId,
          name: dto.name.trim(),
          category: dto.category.trim().toUpperCase(),
          vendorId: dto.vendorId,
          supportContact: dto.supportContact?.trim(),
          escalationEmail: dto.escalationEmail?.trim(),
          integrationStatus: "NOT_CONFIGURED",
        },
      }),
    );
  }

  async listAccounts(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertScopedPropertyAccess(ctx, propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.utilityAccount.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : {}) },
        include: { provider: { select: { name: true, category: true } } },
        orderBy: { createdAt: "desc" },
      }),
    );
  }

  async createAccount(
    ctx: ServerAuthContext,
    dto: {
      providerId: string;
      propertyId: string;
      accountName: string;
      consumerNumber: string;
      serviceNumber?: string;
      utilityCategory: string;
      billingAddress?: string;
      tariffId?: string;
      contractId?: string;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, dto.propertyId);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dup = await tx.utilityAccount.findFirst({
        where: { tenantId, consumerNumber: dto.consumerNumber.trim() },
      });
      if (dup) throw new ConflictException(`Utility consumer number ${dto.consumerNumber} already exists`);
      return tx.utilityAccount.create({
        data: {
          tenantId,
          providerId: dto.providerId,
          propertyId: dto.propertyId,
          accountName: dto.accountName.trim(),
          consumerNumber: dto.consumerNumber.trim(),
          serviceNumber: dto.serviceNumber?.trim(),
          utilityCategory: dto.utilityCategory.trim().toUpperCase(),
          billingAddress: dto.billingAddress?.trim(),
          tariffId: dto.tariffId,
          contractId: dto.contractId,
          connectedAt: new Date(),
        },
      });
    });
  }

  async listMeters(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertScopedPropertyAccess(ctx, propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.utilityMeter.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : {}) },
        orderBy: { meterCode: "asc" },
      }),
    );
  }

  async createMeter(
    ctx: ServerAuthContext,
    dto: {
      accountId?: string;
      propertyId: string;
      buildingId?: string;
      floorId?: string;
      spaceId?: string;
      assetId?: string;
      parentMeterId?: string;
      meterCode: string;
      serialNumber?: string;
      meterType?: string;
      utilityCategory: string;
      unitOfMeasure: string;
      multiplier?: number;
      rolloverLimit?: number;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, dto.propertyId);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dup = await tx.utilityMeter.findFirst({ where: { tenantId, meterCode: dto.meterCode.trim() } });
      if (dup) throw new ConflictException(`Meter code ${dto.meterCode} already exists`);
      return tx.utilityMeter.create({
        data: {
          tenantId,
          accountId: dto.accountId,
          propertyId: dto.propertyId,
          buildingId: dto.buildingId,
          floorId: dto.floorId,
          spaceId: dto.spaceId,
          assetId: dto.assetId,
          parentMeterId: dto.parentMeterId,
          meterCode: dto.meterCode.trim(),
          serialNumber: dto.serialNumber?.trim(),
          meterType: dto.meterType ?? "MAIN",
          utilityCategory: dto.utilityCategory.trim().toUpperCase(),
          unitOfMeasure: dto.unitOfMeasure.trim(),
          multiplier: dto.multiplier ?? 1,
          rolloverLimit: dto.rolloverLimit ?? null,
        },
      });
    });
  }

  async recordMeterReading(
    ctx: ServerAuthContext,
    meterId: string,
    dto: {
      readingValue: number;
      source?: string;
      isRollover?: boolean;
      isMeterReplacement?: boolean;
      anomalyNote?: string;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const meter = await tx.utilityMeter.findFirst({ where: { id: meterId, tenantId } });
      if (!meter) throw new NotFoundException("Utility meter not found");

      const prev = meter.lastReadingValue !== null ? Number(meter.lastReadingValue) : null;
      const nextVal = Number(dto.readingValue);
      if (nextVal < 0) throw new BadRequestException("Reading value cannot be negative");

      let consumption = 0;
      let isAnomaly = false;
      let note = dto.anomalyNote ?? null;

      if (prev !== null) {
        if (nextVal < prev) {
          if (dto.isRollover && meter.rolloverLimit !== null) {
            consumption = (Number(meter.rolloverLimit) - prev + nextVal) * Number(meter.multiplier);
            note = note ?? "Meter rollover adjusted";
          } else if (dto.isMeterReplacement) {
            consumption = nextVal * Number(meter.multiplier);
            note = note ?? "Meter replacement reset";
          } else {
            throw new BadRequestException(
              `Reading ${nextVal} is lower than previous reading ${prev}. Specify rollover or meter replacement.`,
            );
          }
        } else {
          consumption = (nextVal - prev) * Number(meter.multiplier);
          if (consumption === 0 && !dto.isMeterReplacement) {
            isAnomaly = true;
            note = note ?? "Zero consumption recorded";
          }
        }
      }

      await tx.utilityMeter.update({
        where: { id: meterId },
        data: { lastReadingValue: nextVal, lastReadingAt: new Date() },
      });

      const reading = await tx.utilityMeterReading.create({
        data: {
          tenantId,
          propertyId: meter.propertyId,
          meterCode: meter.meterCode,
          utilityType: meter.utilityCategory,
          readingValue: nextVal,
          unit: meter.unitOfMeasure,
          source: dto.source ?? "MANUAL",
          isAnomaly,
          anomalyNote: note,
          recordedById: ctx.userId,
        },
      });

      return { reading, previousReading: prev, consumptionQty: Number(consumption.toFixed(3)) };
    });
  }

  async listTariffs(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.utilityTariff.findMany({ where: { tenantId }, orderBy: { effectiveFrom: "desc" } }),
    );
  }

  async createTariff(
    ctx: ServerAuthContext,
    dto: {
      providerId?: string;
      name: string;
      utilityCategory: string;
      unitOfMeasure: string;
      fixedChargeInr?: number;
      demandChargeInr?: number;
      taxRatePercent?: number;
      slabs: TariffSlab[];
      effectiveFrom: string;
      effectiveTo?: string;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.utilityTariff.create({
        data: {
          tenantId,
          providerId: dto.providerId,
          name: dto.name.trim(),
          utilityCategory: dto.utilityCategory.trim().toUpperCase(),
          unitOfMeasure: dto.unitOfMeasure.trim(),
          fixedChargeInr: dto.fixedChargeInr ?? 0,
          demandChargeInr: dto.demandChargeInr ?? 0,
          taxRatePercent: dto.taxRatePercent ?? 0,
          slabsJson: dto.slabs as any,
          effectiveFrom: new Date(dto.effectiveFrom),
          effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
          status: "APPROVED",
        },
      }),
    );
  }

  async listBills(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertScopedPropertyAccess(ctx, propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.utilityBill.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        include: { account: { select: { accountName: true, consumerNumber: true } } },
        orderBy: { issueDate: "desc" },
        take: 100,
      }),
    );
  }

  async createBill(
    ctx: ServerAuthContext,
    dto: {
      billNumber?: string;
      accountId: string;
      meterId?: string;
      tariffId?: string;
      billingPeriodStart: string;
      billingPeriodEnd: string;
      issueDate: string;
      dueDate: string;
      previousReading?: number;
      currentReading?: number;
      consumptionQty: number;
      surchargesInr?: number;
      billSource?: "PROVIDER_ISSUED" | "INTERNAL_ESTIMATE" | "SUB_METER_ALLOCATION";
      documentId?: string;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const account = await tx.utilityAccount.findFirst({ where: { id: dto.accountId, tenantId } });
      if (!account) throw new NotFoundException("Utility account not found");

      const billNumber = dto.billNumber?.trim() || (await nextDocumentNumber(tx as any, tenantId, "UBILL"));
      const dup = await tx.utilityBill.findFirst({
        where: { tenantId, accountId: account.id, billNumber },
      });
      if (dup) throw new ConflictException(`Utility bill ${billNumber} already exists for this account`);

      let fixedChargeInr = 0;
      let variableChargeInr = 0;
      let taxInr = 0;

      const tariffId = dto.tariffId ?? account.tariffId;
      if (tariffId) {
        const tariff = await tx.utilityTariff.findFirst({ where: { id: tariffId, tenantId } });
        if (!tariff) throw new NotFoundException("Utility tariff not found");
        fixedChargeInr = Number(tariff.fixedChargeInr) + Number(tariff.demandChargeInr);
        variableChargeInr = computeSlabVariableCharge(
          Number(dto.consumptionQty),
          (tariff.slabsJson as unknown as TariffSlab[]) ?? [],
        );
        const subtotal = fixedChargeInr + variableChargeInr + Number(dto.surchargesInr ?? 0);
        taxInr = Number(((subtotal * Number(tariff.taxRatePercent)) / 100).toFixed(2));
      } else {
        variableChargeInr = Number(dto.consumptionQty);
      }

      const surchargesInr = Number(dto.surchargesInr ?? 0);
      const totalAmountInr = Number((fixedChargeInr + variableChargeInr + surchargesInr + taxInr).toFixed(2));

      return tx.utilityBill.create({
        data: {
          tenantId,
          billNumber,
          accountId: account.id,
          providerId: account.providerId,
          propertyId: account.propertyId,
          meterId: dto.meterId,
          tariffId,
          billingPeriodStart: new Date(dto.billingPeriodStart),
          billingPeriodEnd: new Date(dto.billingPeriodEnd),
          issueDate: new Date(dto.issueDate),
          dueDate: new Date(dto.dueDate),
          previousReading: dto.previousReading ?? null,
          currentReading: dto.currentReading ?? null,
          consumptionQty: dto.consumptionQty,
          fixedChargeInr,
          variableChargeInr,
          taxInr,
          surchargesInr,
          totalAmountInr,
          billSource: dto.billSource ?? "PROVIDER_ISSUED",
          verificationStatus: "RECEIVED",
          paymentStatus: "UNPAID",
          documentId: dto.documentId,
        },
      });
    });
  }

  /**
   * Approves a utility bill and creates exactly ONE authoritative Phase 14 Expense record.
   * Prevents duplicate expense posting if already posted.
   */
  async approveAndPostExpense(ctx: ServerAuthContext, billId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const bill = await tx.utilityBill.findFirst({
        where: { id: billId, tenantId },
        include: { account: true },
      });
      if (!bill) throw new NotFoundException("Utility bill not found");
      if (bill.expenseId) {
        throw new ConflictException(`Utility bill ${bill.billNumber} already posted to Phase 14 Expense ${bill.expenseId}`);
      }

      const provider = await tx.utilityProvider.findFirst({ where: { id: bill.providerId, tenantId } });
      const expenseNumber = await nextDocumentNumber(tx as any, tenantId, "EXP");
      const expense = await tx.expense.create({
        data: {
          tenantId,
          expenseNumber,
          propertyId: bill.propertyId,
          vendorId: provider?.vendorId ?? null,
          category: `UTILITY_${bill.account.utilityCategory}`,
          description: `Utility Bill ${bill.billNumber} (${bill.account.accountName})`,
          amountInr: Number(bill.fixedChargeInr) + Number(bill.variableChargeInr) + Number(bill.surchargesInr),
          taxInr: bill.taxInr,
          totalInr: bill.totalAmountInr,
          expenseDate: bill.issueDate,
          status: "APPROVED",
          paymentStatus: "UNPAID",
          submittedById: ctx.userId,
          approvedById: ctx.userId,
          approvedAt: new Date(),
          recordedById: ctx.userId,
        },
      });

      return tx.utilityBill.update({
        where: { id: billId },
        data: {
          verificationStatus: "EXPENSE_POSTED",
          expenseId: expense.id,
          approvedById: ctx.userId,
          approvedAt: new Date(),
        },
      });
    });
  }

  async allocateBill(
    ctx: ServerAuthContext,
    billId: string,
    dto: {
      allocationMethod: "DIRECT_METER" | "SUB_METER" | "AREA_BASED" | "UNIT_BASED" | "OCCUPANCY_BASED" | "FIXED";
      periodLabel: string;
      breakdown: Array<{ targetLabel: string; unitId?: string; sharePercent: number }>;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const totalPct = dto.breakdown.reduce((sum, b) => sum + Number(b.sharePercent), 0);
    if (Math.abs(totalPct - 100) > 0.05) {
      throw new BadRequestException(`Allocation shares must total 100% (received ${totalPct}%)`);
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const bill = await tx.utilityBill.findFirst({ where: { id: billId, tenantId } });
      if (!bill) throw new NotFoundException("Utility bill not found");

      const totalAmt = Number(bill.totalAmountInr);
      const computed = dto.breakdown.map((b) => ({
        ...b,
        allocatedAmountInr: Number(((totalAmt * Number(b.sharePercent)) / 100).toFixed(2)),
      }));

      return tx.utilityAllocation.create({
        data: {
          tenantId,
          billId,
          propertyId: bill.propertyId,
          allocationMethod: dto.allocationMethod,
          periodLabel: dto.periodLabel,
          totalAllocatedInr: totalAmt,
          breakdownJson: computed as any,
          status: "APPROVED",
          approvedById: ctx.userId,
        },
      });
    });
  }

  async getDashboardSummary(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const whereProp = propertyId ? { tenantId, propertyId } : { tenantId };
      const [accounts, meters, billsAwaitingApproval, unpaidBills, anomalies, totalSpendAgg] = await Promise.all([
        tx.utilityAccount.count({ where: { ...whereProp, status: "ACTIVE" } }),
        tx.utilityMeter.count({ where: { ...whereProp, status: "ACTIVE" } }),
        tx.utilityBill.count({ where: { ...whereProp, verificationStatus: "RECEIVED" } }),
        tx.utilityBill.count({ where: { ...whereProp, paymentStatus: { not: "PAID" } } }),
        tx.utilityMeterReading.count({ where: { ...whereProp, isAnomaly: true } }),
        tx.utilityBill.aggregate({ where: whereProp, _sum: { totalAmountInr: true, consumptionQty: true } }),
      ]);
      return {
        accounts,
        meters,
        billsAwaitingApproval,
        unpaidBills,
        anomalies,
        totalExpenditureInr: Number(totalSpendAgg._sum.totalAmountInr ?? 0),
        totalBilledConsumption: Number(totalSpendAgg._sum.consumptionQty ?? 0),
      };
    });
  }
}
