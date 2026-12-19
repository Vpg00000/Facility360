import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { roundInr } from "@facility360/billing";
import { createCipheriv, createHash, randomBytes } from "crypto";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertScopedPropertyAccess, requireTenantId } from "../../common/scope.helper";

function getBankKey(): Buffer {
  const secret = process.env.FIELD_ENCRYPTION_KEY || process.env.JWT_SECRET || "facility360-dev-bank-key";
  return createHash("sha256").update(secret).digest();
}

function encryptAccountNumber(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getBankKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function maskAccountNumber(plain: string): string {
  const trimmed = plain.trim();
  if (trimmed.length <= 4) return "****";
  return `${"*".repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

@Injectable()
export class PayablesBankingService {
  constructor(private readonly prisma: PrismaService) {}

  // ============================================================================
  // ACCOUNTS PAYABLE: VENDOR BILLS (3-WAY MATCH) & VENDOR PAYMENTS
  // ============================================================================

  async listVendorBills(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.vendorBill.findMany({
        where: { tenantId },
        include: { lines: true, payments: true },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createVendorBill(
    ctx: ServerAuthContext,
    body: {
      vendorId: string;
      vendorInvoiceNo: string;
      purchaseOrderId?: string;
      grnId?: string;
      propertyId?: string;
      costCentreId?: string;
      billDate: string;
      dueDate: string;
      lines: Array<{ itemId?: string; description: string; quantity: number; unitPriceInr: number; taxInr?: number }>;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    if (!body.lines?.length) throw new BadRequestException("At least one vendor bill line is required.");

    const subtotalInr = roundInr(body.lines.reduce((s, l) => s + l.quantity * l.unitPriceInr, 0));
    const taxInr = roundInr(body.lines.reduce((s, l) => s + (l.taxInr ?? 0), 0));
    const totalInr = roundInr(subtotalInr + taxInr);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.findFirst({ where: { id: body.vendorId, tenantId } });
      if (!vendor) throw new NotFoundException("Vendor not found in tenant.");

      let matchStatus = "UNMATCHED";
      if (body.purchaseOrderId) {
        const po = await tx.purchaseOrder.findFirst({
          where: { id: body.purchaseOrderId, tenantId, vendorId: body.vendorId },
          include: { goodsReceipts: true },
        });
        if (!po) throw new NotFoundException("Referenced purchase order not found for vendor.");
        const poTotal = Number(po.totalInr);
        const hasGrn = body.grnId ? po.goodsReceipts.some((g) => g.id === body.grnId) : po.goodsReceipts.length > 0;
        if (hasGrn && Math.abs(totalInr - poTotal) <= 1) {
          matchStatus = "MATCHED";
        } else {
          matchStatus = "DISCREPANCY";
        }
      }

      const billNumber = await nextDocumentNumber(tx, tenantId, "BILL");
      return tx.vendorBill.create({
        data: {
          tenantId,
          billNumber,
          vendorInvoiceNo: body.vendorInvoiceNo,
          vendorId: body.vendorId,
          purchaseOrderId: body.purchaseOrderId,
          grnId: body.grnId,
          propertyId: body.propertyId,
          costCentreId: body.costCentreId,
          billDate: new Date(body.billDate),
          dueDate: new Date(body.dueDate),
          subtotalInr,
          taxInr,
          totalInr,
          matchStatus,
          status: "SUBMITTED",
          lines: {
            create: body.lines.map((l) => ({
              tenantId,
              itemId: l.itemId,
              description: l.description,
              quantity: l.quantity,
              unitPriceInr: roundInr(l.unitPriceInr),
              taxInr: roundInr(l.taxInr ?? 0),
              lineTotalInr: roundInr(l.quantity * l.unitPriceInr + (l.taxInr ?? 0)),
            })),
          },
        },
        include: { lines: true },
      });
    });
  }

  async approveVendorBill(
    ctx: ServerAuthContext,
    billId: string,
    body?: { allowDiscrepancyException?: boolean }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const bill = await tx.vendorBill.findFirst({ where: { id: billId, tenantId } });
      if (!bill) throw new NotFoundException("Vendor bill not found.");
      if (bill.status !== "SUBMITTED") throw new ConflictException(`Vendor bill status is ${bill.status}.`);
      if (bill.matchStatus === "DISCREPANCY" && !body?.allowDiscrepancyException) {
        throw new BadRequestException("3-way match discrepancy detected; explicit exception approval is required.");
      }

      const updated = await tx.vendorBill.update({
        where: { id: bill.id },
        data: {
          status: "APPROVED",
          matchStatus: bill.matchStatus === "DISCREPANCY" ? "EXCEPTION_APPROVED" : bill.matchStatus,
          approvedById: ctx.userId,
          approvedAt: new Date(),
        },
      });

      // Balanced Journal: Expense/Inventory Dr -> Accounts Payable Cr
      const entryNumber = await nextDocumentNumber(tx, tenantId, "JE");
      const total = Number(bill.totalInr);
      await tx.journalEntry.create({
        data: {
          tenantId,
          entryNumber,
          entryDate: new Date(),
          referenceType: "VENDOR_BILL",
          referenceId: bill.id,
          narration: `Approved vendor bill ${bill.billNumber}`,
          status: "POSTED",
          approvedById: ctx.userId,
          approvedAt: new Date(),
          postedAt: new Date(),
          totalDebitInr: total,
          totalCreditInr: total,
          createdById: ctx.userId,
          lines: {
            create: [
              { tenantId, accountCode: "5000", accountName: "Repairs & Maintenance Expense", costCentreId: bill.costCentreId, debitInr: total, creditInr: 0 },
              { tenantId, accountCode: "2000", accountName: "Accounts Payable", costCentreId: bill.costCentreId, debitInr: 0, creditInr: total },
            ],
          },
        },
      });

      return updated;
    });
  }

  async createAndConfirmVendorPayment(
    ctx: ServerAuthContext,
    billId: string,
    body: { paymentMethod: string; amountInr: number; referenceNote?: string; confirmImmediately?: boolean }
  ) {
    const tenantId = requireTenantId(ctx);
    if (body.amountInr <= 0) throw new BadRequestException("Payment amount must be positive.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const bill = await tx.vendorBill.findFirst({ where: { id: billId, tenantId } });
      if (!bill) throw new NotFoundException("Vendor bill not found.");
      if (!["APPROVED", "PARTIALLY_PAID"].includes(bill.status)) {
        throw new BadRequestException("Vendor bill must be APPROVED before payment.");
      }

      const remaining = roundInr(Number(bill.totalInr) - Number(bill.paidInr));
      if (body.amountInr > remaining) {
        throw new BadRequestException(`Payment exceeds remaining payable balance (₹${remaining}).`);
      }

      const paymentNumber = await nextDocumentNumber(tx, tenantId, "VPAY");
      const status = body.confirmImmediately ? "CONFIRMED" : "REQUESTED";
      const vp = await tx.vendorPayment.create({
        data: {
          tenantId,
          paymentNumber,
          billId: bill.id,
          vendorId: bill.vendorId,
          paymentMethod: body.paymentMethod,
          referenceNote: body.referenceNote,
          amountInr: roundInr(body.amountInr),
          status,
          requestedById: ctx.userId,
          approvedById: body.confirmImmediately ? ctx.userId : null,
          confirmedAt: body.confirmImmediately ? new Date() : null,
        },
      });

      if (body.confirmImmediately) {
        const newPaid = roundInr(Number(bill.paidInr) + body.amountInr);
        await tx.vendorBill.update({
          where: { id: bill.id },
          data: {
            paidInr: newPaid,
            status: newPaid >= Number(bill.totalInr) ? "PAID" : "PARTIALLY_PAID",
          },
        });

        const entryNumber = await nextDocumentNumber(tx, tenantId, "JE");
        await tx.journalEntry.create({
          data: {
            tenantId,
            entryNumber,
            entryDate: new Date(),
            referenceType: "VENDOR_PAYMENT",
            referenceId: vp.id,
            narration: `Vendor payment ${vp.paymentNumber} for ${bill.billNumber}`,
            status: "POSTED",
            approvedById: ctx.userId,
            approvedAt: new Date(),
            postedAt: new Date(),
            totalDebitInr: roundInr(body.amountInr),
            totalCreditInr: roundInr(body.amountInr),
            createdById: ctx.userId,
            lines: {
              create: [
                { tenantId, accountCode: "2000", accountName: "Accounts Payable", debitInr: roundInr(body.amountInr), creditInr: 0 },
                { tenantId, accountCode: "1010", accountName: "Bank Account - Operating", debitInr: 0, creditInr: roundInr(body.amountInr) },
              ],
            },
          },
        });
      }

      return vp;
    });
  }

  // ============================================================================
  // BUDGETS & EXPENSE APPROVAL
  // ============================================================================

  async getBudgetUtilization(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [costCentres, expenses] = await Promise.all([
        tx.costCentre.findMany({ where: { tenantId, isActive: true } }),
        tx.expense.groupBy({
          by: ["costCentreId"],
          where: { tenantId, status: { in: ["APPROVED", "PAID"] } },
          _sum: { totalInr: true },
        }),
      ]);

      const expMap = new Map(expenses.map((e) => [e.costCentreId, Number(e._sum.totalInr ?? 0)]));
      return costCentres.map((cc) => {
        const budget = Number(cc.budgetInr);
        const actual = roundInr(expMap.get(cc.id) ?? 0);
        return {
          costCentreId: cc.id,
          code: cc.code,
          name: cc.name,
          budgetInr: budget,
          actualExpenseInr: actual,
          availableBudgetInr: roundInr(budget - actual),
          utilizationPct: budget > 0 ? Number(((actual / budget) * 100).toFixed(1)) : null,
        };
      });
    });
  }

  // ============================================================================
  // BANK ACCOUNTS, STATEMENTS & REAL RECONCILIATION
  // ============================================================================

  async listBankAccounts(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const rows = await tx.orgBankAccount.findMany({ where: { tenantId }, orderBy: { displayName: "asc" } });
      return rows.map((r) => ({
        id: r.id,
        displayName: r.displayName,
        bankName: r.bankName,
        branchName: r.branchName,
        accountType: r.accountType,
        accountNumberMasked: r.accountNumberMasked,
        ifscCode: r.ifscCode,
        openingBalanceInr: Number(r.openingBalanceInr),
        isActive: r.isActive,
      }));
    });
  }

  async createBankAccount(
    ctx: ServerAuthContext,
    body: {
      displayName: string;
      bankName: string;
      branchName?: string;
      accountType?: string;
      accountNumber: string;
      ifscCode?: string;
      chartAccountId?: string;
      openingBalanceInr?: number;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!body.accountNumber || body.accountNumber.trim().length < 6) {
      throw new BadRequestException("Valid bank account number is required.");
    }
    return this.prisma.withTenant(tenantId, async (tx) => {
      const created = await tx.orgBankAccount.create({
        data: {
          tenantId,
          displayName: body.displayName,
          bankName: body.bankName,
          branchName: body.branchName,
          accountType: body.accountType ?? "CURRENT",
          accountNumberMasked: maskAccountNumber(body.accountNumber),
          accountNumberEncrypted: encryptAccountNumber(body.accountNumber.trim()),
          ifscCode: body.ifscCode,
          chartAccountId: body.chartAccountId,
          openingBalanceInr: roundInr(body.openingBalanceInr ?? 0),
        },
      });
      return {
        id: created.id,
        displayName: created.displayName,
        bankName: created.bankName,
        accountNumberMasked: created.accountNumberMasked,
        openingBalanceInr: Number(created.openingBalanceInr),
      };
    });
  }

  async importBankStatement(
    ctx: ServerAuthContext,
    body: {
      bankAccountId: string;
      sourceFileName: string;
      periodFrom: string;
      periodTo: string;
      openingBalanceInr: number;
      closingBalanceInr: number;
      lines: Array<{
        txDate: string;
        description: string;
        reference?: string;
        debitInr?: number;
        creditInr?: number;
      }>;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    if (!body.lines?.length) throw new BadRequestException("Statement must contain at least one transaction line.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const account = await tx.orgBankAccount.findFirst({ where: { id: body.bankAccountId, tenantId } });
      if (!account) throw new NotFoundException("Bank account not found.");

      const statement = await tx.bankStatement.create({
        data: {
          tenantId,
          bankAccountId: body.bankAccountId,
          sourceFileName: body.sourceFileName,
          periodFrom: new Date(body.periodFrom),
          periodTo: new Date(body.periodTo),
          openingBalanceInr: roundInr(body.openingBalanceInr),
          closingBalanceInr: roundInr(body.closingBalanceInr),
          status: "IMPORTED",
          importedById: ctx.userId,
          lines: {
            create: body.lines.map((l) => ({
              tenantId,
              txDate: new Date(l.txDate),
              description: l.description,
              reference: l.reference,
              debitInr: roundInr(l.debitInr ?? 0),
              creditInr: roundInr(l.creditInr ?? 0),
              matchStatus: "UNMATCHED",
            })),
          },
        },
        include: { lines: true },
      });

      const bookCredits = await tx.customerPayment.aggregate({
        where: { tenantId, status: "CONFIRMED" },
        _sum: { amountInr: true },
      });
      const bookDebits = await tx.vendorPayment.aggregate({
        where: { tenantId, status: "CONFIRMED" },
        _sum: { amountInr: true },
      });
      const bookBalanceInr = roundInr(
        Number(account.openingBalanceInr) + Number(bookCredits._sum.amountInr ?? 0) - Number(bookDebits._sum.amountInr ?? 0)
      );
      const varianceInr = roundInr(Number(body.closingBalanceInr) - bookBalanceInr);

      const reconciliation = await tx.bankReconciliation.create({
        data: {
          tenantId,
          bankAccountId: body.bankAccountId,
          statementId: statement.id,
          statementBalanceInr: roundInr(body.closingBalanceInr),
          bookBalanceInr,
          varianceInr,
          status: "DRAFT",
        },
      });

      return { statement, reconciliation };
    });
  }

  async listReconciliations(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.bankReconciliation.findMany({
        where: { tenantId },
        include: {
          bankAccount: { select: { displayName: true, bankName: true, accountNumberMasked: true } },
          statement: { include: { lines: true } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async matchStatementLine(
    ctx: ServerAuthContext,
    lineId: string,
    body: { matchedEntityType: "CUSTOMER_PAYMENT" | "VENDOR_PAYMENT"; matchedEntityId: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const line = await tx.bankStatementLine.findFirst({ where: { id: lineId, tenantId } });
      if (!line) throw new NotFoundException("Bank statement line not found.");

      if (body.matchedEntityType === "CUSTOMER_PAYMENT") {
        const pay = await tx.customerPayment.findFirst({ where: { id: body.matchedEntityId, tenantId, status: "CONFIRMED" } });
        if (!pay) throw new NotFoundException("Confirmed customer payment not found in tenant.");
        await tx.customerPayment.update({
          where: { id: pay.id },
          data: { settlementStatus: "SETTLED" },
        });
      } else {
        const vp = await tx.vendorPayment.findFirst({ where: { id: body.matchedEntityId, tenantId, status: "CONFIRMED" } });
        if (!vp) throw new NotFoundException("Confirmed vendor payment not found in tenant.");
      }

      return tx.bankStatementLine.update({
        where: { id: line.id },
        data: {
          matchStatus: "MATCHED",
          matchedEntityType: body.matchedEntityType,
          matchedEntityId: body.matchedEntityId,
        },
      });
    });
  }

  async approveReconciliation(ctx: ServerAuthContext, reconciliationId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const rec = await tx.bankReconciliation.findFirst({ where: { id: reconciliationId, tenantId } });
      if (!rec) throw new NotFoundException("Bank reconciliation not found.");

      await tx.bankStatement.update({
        where: { id: rec.statementId },
        data: { status: "RECONCILED" },
      });

      return tx.bankReconciliation.update({
        where: { id: rec.id },
        data: { status: "APPROVED", approvedById: ctx.userId, approvedAt: new Date() },
      });
    });
  }

  // ============================================================================
  // REAL PERSISTED FINANCE DASHBOARD
  // ============================================================================

  async getFinanceDashboard(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [invoicedAgg, collectedAgg, pendingManual, pendingRefunds, billsAgg, expensesAgg, unmatchedBank] =
        await Promise.all([
          tx.invoice.aggregate({
            where: { tenantId, status: { in: ["ISSUED", "PAID"] } },
            _sum: { totalInr: true, paidInr: true },
          }),
          tx.customerPayment.aggregate({
            where: { tenantId, status: "CONFIRMED" },
            _sum: { amountInr: true },
          }),
          tx.customerPayment.count({ where: { tenantId, status: "PENDING" } }),
          tx.financeRefund.count({ where: { tenantId, status: { in: ["REQUESTED", "APPROVED", "PROCESSING"] } } }),
          tx.vendorBill.aggregate({
            where: { tenantId, status: { in: ["APPROVED", "PARTIALLY_PAID"] } },
            _sum: { totalInr: true, paidInr: true },
          }),
          tx.expense.aggregate({ where: { tenantId }, _sum: { totalInr: true } }),
          tx.bankStatementLine.count({ where: { tenantId, matchStatus: "UNMATCHED" } }),
        ]);

      const totalInvoicedInr = roundInr(Number(invoicedAgg._sum.totalInr ?? 0));
      const totalCollectedInr = roundInr(Number(collectedAgg._sum.amountInr ?? 0));
      const outstandingReceivablesInr = roundInr(
        Math.max(0, totalInvoicedInr - Number(invoicedAgg._sum.paidInr ?? 0))
      );
      const outstandingPayablesInr = roundInr(
        Math.max(0, Number(billsAgg._sum.totalInr ?? 0) - Number(billsAgg._sum.paidInr ?? 0))
      );

      return {
        totalInvoicedInr,
        totalCollectedInr,
        outstandingReceivablesInr,
        outstandingPayablesInr,
        totalExpensesInr: roundInr(Number(expensesAgg._sum.totalInr ?? 0)),
        pendingManualVerifications: pendingManual,
        pendingRefunds,
        unmatchedBankLines: unmatchedBank,
      };
    });
  }
}
