import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { roundInr } from "@facility360/billing";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

const DEFAULT_COA = [
  { code: "1001", name: "Cash in Hand", accountClass: "ASSET", category: "CASH", normalBalance: "DEBIT", isSystem: true },
  { code: "1010", name: "Bank Account - Operating", accountClass: "ASSET", category: "BANK", normalBalance: "DEBIT", isSystem: true },
  { code: "1200", name: "Accounts Receivable", accountClass: "ASSET", category: "RECEIVABLE", normalBalance: "DEBIT", isSystem: true },
  { code: "1300", name: "Inventory Asset", accountClass: "ASSET", category: "INVENTORY", normalBalance: "DEBIT", isSystem: true },
  { code: "1500", name: "Fixed Assets", accountClass: "ASSET", category: "FIXED_ASSET", normalBalance: "DEBIT", isSystem: true },
  { code: "2000", name: "Accounts Payable", accountClass: "LIABILITY", category: "PAYABLE", normalBalance: "CREDIT", isSystem: true },
  { code: "2100", name: "Customer Advances", accountClass: "LIABILITY", category: "ADVANCE", normalBalance: "CREDIT", isSystem: true },
  { code: "2200", name: "GST / Tax Payable", accountClass: "LIABILITY", category: "TAX_PAYABLE", normalBalance: "CREDIT", isSystem: true },
  { code: "3000", name: "Owner Equity / Capital", accountClass: "EQUITY", category: "EQUITY", normalBalance: "CREDIT", isSystem: true },
  { code: "4000", name: "Maintenance & Facility Income", accountClass: "INCOME", category: "OPERATING_INCOME", normalBalance: "CREDIT", isSystem: true },
  { code: "4100", name: "Rent & Lease Income", accountClass: "INCOME", category: "RENT_INCOME", normalBalance: "CREDIT", isSystem: true },
  { code: "5000", name: "Repairs & Maintenance Expense", accountClass: "EXPENSE", category: "MAINTENANCE_EXPENSE", normalBalance: "DEBIT", isSystem: true },
  { code: "5100", name: "Utilities & Power Expense", accountClass: "EXPENSE", category: "UTILITY_EXPENSE", normalBalance: "DEBIT", isSystem: true },
  { code: "5200", name: "Workforce & Contractor Expense", accountClass: "EXPENSE", category: "WORKFORCE_EXPENSE", normalBalance: "DEBIT", isSystem: true },
  { code: "5300", name: "Gateway & Bank Charges", accountClass: "EXPENSE", category: "FINANCE_CHARGE", normalBalance: "DEBIT", isSystem: true },
];

@Injectable()
export class AccountingService {
  constructor(private readonly prisma: PrismaService) {}

  async listAccounts(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.chartAccount.findMany({
        where: { tenantId },
        orderBy: [{ code: "asc" }],
      })
    );
  }

  async seedDefaultAccounts(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      let created = 0;
      for (const acc of DEFAULT_COA) {
        const exists = await tx.chartAccount.findFirst({ where: { tenantId, code: acc.code } });
        if (!exists) {
          await tx.chartAccount.create({
            data: { tenantId, ...acc, createdById: ctx.userId },
          });
          created++;
        }
      }
      return { seededCount: created, totalDefaultAccounts: DEFAULT_COA.length };
    });
  }

  async createAccount(
    ctx: ServerAuthContext,
    body: {
      code: string;
      name: string;
      description?: string;
      accountClass: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";
      category: string;
      normalBalance: "DEBIT" | "CREDIT";
      parentId?: string;
      propertyId?: string;
      costCentreId?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dup = await tx.chartAccount.findFirst({ where: { tenantId, code: body.code } });
      if (dup) throw new ConflictException(`Account code ${body.code} already exists.`);
      return tx.chartAccount.create({
        data: {
          tenantId,
          code: body.code,
          name: body.name,
          description: body.description,
          accountClass: body.accountClass,
          category: body.category,
          normalBalance: body.normalBalance,
          parentId: body.parentId,
          propertyId: body.propertyId,
          costCentreId: body.costCentreId,
          createdById: ctx.userId,
        },
      });
    });
  }

  async listPeriods(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.financialPeriod.findMany({
        where: { tenantId },
        orderBy: [{ startDate: "desc" }],
      })
    );
  }

  async createPeriod(
    ctx: ServerAuthContext,
    body: { fiscalYear: string; periodCode: string; name: string; startDate: string; endDate: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate);
    if (endDate <= startDate) throw new BadRequestException("Period endDate must be after startDate.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const dup = await tx.financialPeriod.findFirst({ where: { tenantId, periodCode: body.periodCode } });
      if (dup) throw new ConflictException(`Period ${body.periodCode} already exists.`);
      return tx.financialPeriod.create({
        data: {
          tenantId,
          fiscalYear: body.fiscalYear,
          periodCode: body.periodCode,
          name: body.name,
          startDate,
          endDate,
          status: "OPEN",
        },
      });
    });
  }

  async transitionPeriod(
    ctx: ServerAuthContext,
    periodId: string,
    status: "OPEN" | "LOCKED" | "CLOSED"
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const period = await tx.financialPeriod.findFirst({ where: { id: periodId, tenantId } });
      if (!period) throw new NotFoundException("Financial period not found.");

      const updated = await tx.financialPeriod.update({
        where: { id: periodId },
        data: {
          status,
          lockedById: status !== "OPEN" ? ctx.userId : null,
          closedAt: status === "CLOSED" ? new Date() : period.closedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: `FINANCIAL_PERIOD_${status}`,
          entityType: "financial_periods",
          entityId: periodId,
          metadata: { periodCode: period.periodCode, previousStatus: period.status },
        },
      });
      return updated;
    });
  }

  async createManualJournal(
    ctx: ServerAuthContext,
    body: {
      entryDate?: string;
      narration: string;
      referenceType?: string;
      referenceId?: string;
      lines: Array<{ accountCode: string; accountName: string; costCentreId?: string; debitInr: number; creditInr: number }>;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!body.lines || body.lines.length < 2) {
      throw new BadRequestException("A double-entry journal requires at least two lines.");
    }

    // Integer paise check to avoid floating-point drift
    let totalDebitPaise = 0;
    let totalCreditPaise = 0;
    for (const line of body.lines) {
      if (line.debitInr < 0 || line.creditInr < 0) {
        throw new BadRequestException("Debit and credit amounts must be non-negative.");
      }
      if (line.debitInr > 0 && line.creditInr > 0) {
        throw new BadRequestException("A single journal line cannot have both debit and credit.");
      }
      totalDebitPaise += Math.round(Number(line.debitInr) * 100);
      totalCreditPaise += Math.round(Number(line.creditInr) * 100);
    }

    if (totalDebitPaise <= 0 || totalDebitPaise !== totalCreditPaise) {
      throw new BadRequestException("Double-entry invariant violated: total debits must equal total credits.");
    }

    const entryDate = body.entryDate ? new Date(body.entryDate) : new Date();

    return this.prisma.withTenant(tenantId, async (tx) => {
      const lockedPeriod = await tx.financialPeriod.findFirst({
        where: {
          tenantId,
          startDate: { lte: entryDate },
          endDate: { gte: entryDate },
          status: { in: ["LOCKED", "CLOSED"] },
        },
      });
      if (lockedPeriod) {
        throw new BadRequestException(`Cannot create journal in ${lockedPeriod.status} period ${lockedPeriod.periodCode}.`);
      }

      const entryNumber = await nextDocumentNumber(tx, tenantId, "JE");
      return tx.journalEntry.create({
        data: {
          tenantId,
          entryNumber,
          entryDate,
          referenceType: body.referenceType ?? "MANUAL_JOURNAL",
          referenceId: body.referenceId,
          narration: body.narration,
          status: "PENDING_APPROVAL",
          totalDebitInr: roundInr(totalDebitPaise / 100),
          totalCreditInr: roundInr(totalCreditPaise / 100),
          createdById: ctx.userId,
          lines: {
            create: body.lines.map((l) => ({
              tenantId,
              accountCode: l.accountCode,
              accountName: l.accountName,
              costCentreId: l.costCentreId,
              debitInr: roundInr(l.debitInr),
              creditInr: roundInr(l.creditInr),
            })),
          },
        },
        include: { lines: true },
      });
    });
  }

  async approveAndPostJournal(ctx: ServerAuthContext, journalId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const je = await tx.journalEntry.findFirst({ where: { id: journalId, tenantId }, include: { lines: true } });
      if (!je) throw new NotFoundException("Journal entry not found.");
      if (je.status !== "PENDING_APPROVAL" && je.status !== "DRAFT") {
        throw new BadRequestException(`Journal entry cannot be posted from status ${je.status}.`);
      }
      if (je.createdById === ctx.userId) {
        throw new ForbiddenException("Segregation of duties: creator cannot approve/post their own manual journal.");
      }

      const lockedPeriod = await tx.financialPeriod.findFirst({
        where: {
          tenantId,
          startDate: { lte: je.entryDate },
          endDate: { gte: je.entryDate },
          status: { in: ["LOCKED", "CLOSED"] },
        },
      });
      if (lockedPeriod) {
        throw new BadRequestException(`Cannot post into ${lockedPeriod.status} period ${lockedPeriod.periodCode}.`);
      }

      return tx.journalEntry.update({
        where: { id: journalId },
        data: { status: "POSTED", approvedById: ctx.userId, approvedAt: new Date(), postedAt: new Date() },
        include: { lines: true },
      });
    });
  }

  async reverseJournal(ctx: ServerAuthContext, journalId: string, reason: string) {
    const tenantId = requireTenantId(ctx);
    if (!reason?.trim()) throw new BadRequestException("Reversal reason is required.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const je = await tx.journalEntry.findFirst({ where: { id: journalId, tenantId }, include: { lines: true } });
      if (!je) throw new NotFoundException("Journal entry not found.");
      if (je.status !== "POSTED") {
        throw new BadRequestException("Only POSTED journal entries can be reversed.");
      }

      const reversalNumber = await nextDocumentNumber(tx, tenantId, "JE-REV");
      const reversal = await tx.journalEntry.create({
        data: {
          tenantId,
          entryNumber: reversalNumber,
          entryDate: new Date(),
          referenceType: "JOURNAL_REVERSAL",
          referenceId: je.id,
          narration: `Reversal of ${je.entryNumber}: ${reason}`,
          status: "POSTED",
          reversedEntryId: je.id,
          approvedById: ctx.userId,
          approvedAt: new Date(),
          postedAt: new Date(),
          totalDebitInr: je.totalCreditInr,
          totalCreditInr: je.totalDebitInr,
          createdById: ctx.userId,
          lines: {
            create: je.lines.map((l) => ({
              tenantId,
              accountCode: l.accountCode,
              accountName: l.accountName,
              costCentreId: l.costCentreId,
              debitInr: l.creditInr,
              creditInr: l.debitInr,
            })),
          },
        },
        include: { lines: true },
      });

      await tx.journalEntry.update({
        where: { id: je.id },
        data: { status: "REVERSED" },
      });

      return reversal;
    });
  }

  async getTrialBalanceAndStatements(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [accounts, lines] = await Promise.all([
        tx.chartAccount.findMany({ where: { tenantId } }),
        tx.journalEntryLine.findMany({
          where: { tenantId, journalEntry: { status: "POSTED" } },
          select: { accountCode: true, accountName: true, debitInr: true, creditInr: true },
        }),
      ]);

      const accountMap = new Map<
        string,
        { accountCode: string; accountName: string; accountClass: string; debitPaise: number; creditPaise: number }
      >();

      for (const acc of accounts) {
        accountMap.set(acc.code, {
          accountCode: acc.code,
          accountName: acc.name,
          accountClass: acc.accountClass,
          debitPaise: 0,
          creditPaise: 0,
        });
      }

      for (const line of lines) {
        const existing = accountMap.get(line.accountCode) ?? {
          accountCode: line.accountCode,
          accountName: line.accountName,
          accountClass: "UNCLASSIFIED",
          debitPaise: 0,
          creditPaise: 0,
        };
        existing.debitPaise += Math.round(Number(line.debitInr) * 100);
        existing.creditPaise += Math.round(Number(line.creditInr) * 100);
        accountMap.set(line.accountCode, existing);
      }

      const rows = [...accountMap.values()]
        .filter((r) => r.debitPaise > 0 || r.creditPaise > 0)
        .map((r) => ({
          accountCode: r.accountCode,
          accountName: r.accountName,
          accountClass: r.accountClass,
          debitInr: roundInr(r.debitPaise / 100),
          creditInr: roundInr(r.creditPaise / 100),
          netBalanceInr: roundInr((r.debitPaise - r.creditPaise) / 100),
        }))
        .sort((a, b) => a.accountCode.localeCompare(b.accountCode));

      const totalDebitInr = roundInr(rows.reduce((s, r) => s + r.debitInr, 0));
      const totalCreditInr = roundInr(rows.reduce((s, r) => s + r.creditInr, 0));

      return {
        isBalanced: Math.round(totalDebitInr * 100) === Math.round(totalCreditInr * 100),
        totalDebitInr,
        totalCreditInr,
        operationalNote: "Operational accounting summary; requires applicable statutory review.",
        accounts: rows,
      };
    });
  }
}
