import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  calculateGstLine,
  EffectiveTaxRule,
  resolveEffectiveTaxRate,
  roundInr,
} from "@facility360/billing";
import { Prisma } from "@facility360/database";
import {
  CreateCreditDebitNoteInput,
  CreateErpInvoiceInput,
  CreateExpenseInput,
  CreateQuotationInput,
  CreateTaxRuleInput,
} from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import {
  assertScopedPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { nextDocumentNumber } from "../../common/doc-number";
import { AuthorizationService } from "../auth/authorization.service";

type ErpLineInput = CreateErpInvoiceInput["lines"][number];

interface JournalLinePayload {
  accountCode: string;
  accountName: string;
  costCentreId?: string | null;
  debitInr: number;
  creditInr: number;
}

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly authorizationService?: AuthorizationService
  ) {}

  private docNumber(
    tx: Prisma.TransactionClient,
    tenantId: string,
    prefix: string
  ): Promise<string> {
    return nextDocumentNumber(tx, tenantId, prefix);
  }

  private async computeGstLines(
    tx: Prisma.TransactionClient,
    tenantId: string,
    lines: ErpLineInput[],
    supplierState: string,
    placeOfSupplyState: string,
    asOfDate: Date
  ) {
    const hsnCodes = [...new Set(lines.map((l) => l.hsnSacCode))];
    const dbRules = await tx.taxRule.findMany({
      where: { tenantId, isActive: true, hsnSacCode: { in: hsnCodes } },
    });

    const mappedRules: EffectiveTaxRule[] = dbRules.map((r) => ({
      hsnSacCode: r.hsnSacCode,
      ratePercent: Number(r.ratePercent),
      effectiveFrom: r.effectiveFrom,
      effectiveTo: r.effectiveTo,
    }));

    const computedLines = lines.map((line) => {
      let ratePercent: number;
      try {
        ratePercent = resolveEffectiveTaxRate(mappedRules, line.hsnSacCode, asOfDate);
      } catch (err) {
        throw new BadRequestException(
          err instanceof Error ? err.message : `Missing tax rule for ${line.hsnSacCode}`
        );
      }
      const calc = calculateGstLine({
        quantity: line.quantity,
        unitPriceInr: line.unitPriceInr,
        taxRatePercent: ratePercent,
        supplierState,
        placeOfSupplyState,
      });
      return {
        description: line.description,
        hsnSacCode: line.hsnSacCode,
        quantity: line.quantity,
        unitPriceInr: roundInr(line.unitPriceInr),
        ...calc,
      };
    });

    const subtotalInr = roundInr(computedLines.reduce((s, l) => s + l.taxableAmountInr, 0));
    const cgstTotalInr = roundInr(computedLines.reduce((s, l) => s + l.cgstInr, 0));
    const sgstTotalInr = roundInr(computedLines.reduce((s, l) => s + l.sgstInr, 0));
    const igstTotalInr = roundInr(computedLines.reduce((s, l) => s + l.igstInr, 0));
    const taxTotalInr = roundInr(cgstTotalInr + sgstTotalInr + igstTotalInr);
    const totalInr = roundInr(subtotalInr + taxTotalInr);

    return {
      computedLines,
      subtotalInr,
      cgstTotalInr,
      sgstTotalInr,
      igstTotalInr,
      taxTotalInr,
      totalInr,
    };
  }

  private async postBalancedJournalEntry(
    tx: Prisma.TransactionClient,
    tenantId: string,
    params: {
      referenceType: string;
      referenceId: string;
      narration: string;
      createdById: string;
      lines: JournalLinePayload[];
    }
  ) {
    const cleanLines = params.lines.filter((l) => l.debitInr > 0 || l.creditInr > 0);
    const totalDebit = roundInr(cleanLines.reduce((s, l) => s + l.debitInr, 0));
    const totalCredit = roundInr(cleanLines.reduce((s, l) => s + l.creditInr, 0));

    if (cleanLines.length < 2 || Math.abs(totalDebit - totalCredit) >= 0.01 || totalDebit <= 0) {
      throw new BadRequestException(
        `Double-entry ledger must balance: Debit ₹${totalDebit} != Credit ₹${totalCredit}`
      );
    }

    return tx.journalEntry.create({
      data: {
        tenantId,
        entryNumber: await this.docNumber(tx, tenantId, "JE"),
        referenceType: params.referenceType,
        referenceId: params.referenceId,
        narration: params.narration,
        totalDebitInr: totalDebit,
        totalCreditInr: totalCredit,
        createdById: params.createdById,
        lines: {
          create: cleanLines.map((l) => ({
            tenantId,
            accountCode: l.accountCode,
            accountName: l.accountName,
            costCentreId: l.costCentreId ?? null,
            debitInr: roundInr(l.debitInr),
            creditInr: roundInr(l.creditInr),
          })),
        },
      },
      include: { lines: true },
    });
  }

  async listTaxRules(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.taxRule.findMany({
        where: { tenantId },
        orderBy: [{ hsnSacCode: "asc" }, { effectiveFrom: "desc" }],
      })
    );
  }

  async createTaxRule(ctx: ServerAuthContext, dto: CreateTaxRuleInput) {
    const tenantId = requireTenantId(ctx);
    const effectiveFrom = new Date(dto.effectiveFrom);
    const effectiveTo = dto.effectiveTo ? new Date(dto.effectiveTo) : null;
    if (effectiveTo && effectiveTo <= effectiveFrom) {
      throw new BadRequestException("effectiveTo must be after effectiveFrom.");
    }

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.taxRule.create({
        data: {
          tenantId,
          hsnSacCode: dto.hsnSacCode,
          description: dto.description,
          ratePercent: roundInr(dto.ratePercent),
          effectiveFrom,
          effectiveTo,
        },
      })
    );
  }

  async listCostCentres(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.costCentre.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: { property: true },
        orderBy: { code: "asc" },
      })
    );
  }

  async createCostCentre(
    ctx: ServerAuthContext,
    dto: { code: string; name: string; propertyId?: string; budgetInr?: number }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, dto.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.costCentre.findFirst({
        where: { tenantId, code: dto.code },
      });
      if (existing) {
        throw new ConflictException(`Cost centre code ${dto.code} already exists.`);
      }
      return tx.costCentre.create({
        data: {
          tenantId,
          propertyId: dto.propertyId,
          code: dto.code,
          name: dto.name,
          budgetInr: roundInr(dto.budgetInr ?? 0),
        },
        include: { property: true },
      });
    });
  }

  async listQuotations(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.quotation.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: { client: true, property: true, items: true },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createQuotation(ctx: ServerAuthContext, dto: CreateQuotationInput) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, dto.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const calc = await this.computeGstLines(
        tx,
        tenantId,
        dto.lines,
        dto.supplierState,
        dto.placeOfSupplyState,
        new Date()
      );

      const quotation = await tx.quotation.create({
        data: {
          tenantId,
          quotationNumber: await this.docNumber(tx, tenantId, "QT"),
          clientId: dto.clientId,
          propertyId: dto.propertyId,
          customerName: dto.customerName,
          supplierState: dto.supplierState,
          placeOfSupplyState: dto.placeOfSupplyState,
          validUntil: new Date(dto.validUntil),
          subtotalInr: calc.subtotalInr,
          taxTotalInr: calc.taxTotalInr,
          totalInr: calc.totalInr,
          status: "SENT",
          createdById: ctx.userId,
          items: {
            create: calc.computedLines.map((l) => ({
              tenantId,
              description: l.description,
              hsnSacCode: l.hsnSacCode,
              quantity: l.quantity,
              unitPriceInr: l.unitPriceInr,
              taxRatePercent: l.taxRatePercent,
              taxableAmountInr: l.taxableAmountInr,
              cgstInr: l.cgstInr,
              sgstInr: l.sgstInr,
              igstInr: l.igstInr,
              lineTotalInr: l.lineTotalInr,
            })),
          },
        },
        include: { client: true, property: true, items: true },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: "QUOTATION_CREATED",
          entityType: "quotations",
          entityId: quotation.id,
          metadata: { quotationNumber: quotation.quotationNumber, totalInr: Number(quotation.totalInr) },
        },
      });

      return quotation;
    });
  }

  async convertQuotationToInvoice(ctx: ServerAuthContext, quotationId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const qt = await tx.quotation.findFirst({
        where: { id: quotationId, tenantId },
        include: { items: true },
      });
      if (!qt) {
        throw new NotFoundException("Quotation not found.");
      }
      assertScopedPropertyAccess(ctx, qt.propertyId);
      if (qt.status === "CONVERTED") {
        throw new ConflictException("Quotation has already been converted to an invoice.");
      }

      const cgstTotalInr = roundInr(qt.items.reduce((s, i) => s + Number(i.cgstInr), 0));
      const sgstTotalInr = roundInr(qt.items.reduce((s, i) => s + Number(i.sgstInr), 0));
      const igstTotalInr = roundInr(qt.items.reduce((s, i) => s + Number(i.igstInr), 0));
      const supplyType = igstTotalInr > 0 ? "INTER_STATE" : "INTRA_STATE";

      const invoice = await tx.invoice.create({
        data: {
          tenantId,
          invoiceNumber: await this.docNumber(tx, tenantId, "INV"),
          clientId: qt.clientId,
          propertyId: qt.propertyId,
          customerName: qt.customerName,
          supplierState: qt.supplierState,
          placeOfSupplyState: qt.placeOfSupplyState,
          invoiceChannel: "STANDARD",
          status: "ISSUED",
          isImmutable: true,
          issuedAt: new Date(),
          subtotalInr: qt.subtotalInr,
          cgstTotalInr,
          sgstTotalInr,
          igstTotalInr,
          taxTotalInr: qt.taxTotalInr,
          totalInr: qt.totalInr,
          createdById: ctx.userId,
          items: {
            create: qt.items.map((i) => ({
              tenantId,
              description: i.description,
              hsnSacCode: i.hsnSacCode,
              quantity: i.quantity,
              unitPriceInr: i.unitPriceInr,
              frozenTaxRate: i.taxRatePercent,
              supplyType,
              taxableAmountInr: i.taxableAmountInr,
              cgstInr: i.cgstInr,
              sgstInr: i.sgstInr,
              igstInr: i.igstInr,
              lineTotalInr: i.lineTotalInr,
            })),
          },
        },
        include: { client: true, property: true, items: true },
      });

      await tx.quotation.update({
        where: { id: qt.id },
        data: { status: "CONVERTED", convertedInvoiceId: invoice.id },
      });

      await this.postBalancedJournalEntry(tx, tenantId, {
        referenceType: "INVOICE",
        referenceId: invoice.id,
        narration: `Invoice ${invoice.invoiceNumber} converted from ${qt.quotationNumber}`,
        createdById: ctx.userId,
        lines: [
          {
            accountCode: "1200",
            accountName: "Accounts Receivable",
            debitInr: Number(invoice.totalInr),
            creditInr: 0,
          },
          {
            accountCode: "4000",
            accountName: "Facility Service Revenue",
            debitInr: 0,
            creditInr: Number(invoice.subtotalInr),
          },
          {
            accountCode: "2200",
            accountName: "GST Output Payable",
            debitInr: 0,
            creditInr: Number(invoice.taxTotalInr),
          },
        ],
      });

      return invoice;
    });
  }

  async listInvoices(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.invoice.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: { client: true, property: true, costCentre: true, items: true, notes: true },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createInvoice(ctx: ServerAuthContext, dto: CreateErpInvoiceInput) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, dto.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const calc = await this.computeGstLines(
        tx,
        tenantId,
        dto.lines,
        dto.supplierState,
        dto.placeOfSupplyState,
        new Date()
      );

      const prefix = dto.invoiceChannel === "POS" ? "POS" : "INV";
      const invoice = await tx.invoice.create({
        data: {
          tenantId,
          invoiceNumber: await this.docNumber(tx, tenantId, prefix),
          clientId: dto.clientId,
          propertyId: dto.propertyId,
          costCentreId: dto.costCentreId,
          customerName: dto.customerName,
          customerGstin: dto.customerGstin,
          supplierState: dto.supplierState,
          placeOfSupplyState: dto.placeOfSupplyState,
          invoiceChannel: dto.invoiceChannel,
          status: dto.issueNow ? "ISSUED" : "DRAFT",
          isImmutable: dto.issueNow,
          issuedAt: dto.issueNow ? new Date() : null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          subtotalInr: calc.subtotalInr,
          cgstTotalInr: calc.cgstTotalInr,
          sgstTotalInr: calc.sgstTotalInr,
          igstTotalInr: calc.igstTotalInr,
          taxTotalInr: calc.taxTotalInr,
          totalInr: calc.totalInr,
          createdById: ctx.userId,
          items: {
            create: calc.computedLines.map((l) => ({
              tenantId,
              description: l.description,
              hsnSacCode: l.hsnSacCode,
              quantity: l.quantity,
              unitPriceInr: l.unitPriceInr,
              frozenTaxRate: l.taxRatePercent,
              supplyType: l.supplyType,
              taxableAmountInr: l.taxableAmountInr,
              cgstInr: l.cgstInr,
              sgstInr: l.sgstInr,
              igstInr: l.igstInr,
              lineTotalInr: l.lineTotalInr,
            })),
          },
        },
        include: { client: true, property: true, costCentre: true, items: true },
      });

      if (dto.issueNow) {
        await this.postBalancedJournalEntry(tx, tenantId, {
          referenceType: "INVOICE",
          referenceId: invoice.id,
          narration: `${invoice.invoiceChannel} Invoice ${invoice.invoiceNumber} issued to ${invoice.customerName}`,
          createdById: ctx.userId,
          lines: [
            {
              accountCode: invoice.invoiceChannel === "POS" ? "1001" : "1200",
              accountName:
                invoice.invoiceChannel === "POS" ? "Cash & POS Clearing" : "Accounts Receivable",
              costCentreId: dto.costCentreId,
              debitInr: calc.totalInr,
              creditInr: 0,
            },
            {
              accountCode: "4000",
              accountName: "Facility Service Revenue",
              costCentreId: dto.costCentreId,
              debitInr: 0,
              creditInr: calc.subtotalInr,
            },
            {
              accountCode: "2200",
              accountName: "GST Output Payable",
              costCentreId: dto.costCentreId,
              debitInr: 0,
              creditInr: calc.taxTotalInr,
            },
          ],
        });
      }

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: dto.issueNow ? "ERP_INVOICE_ISSUED" : "ERP_INVOICE_DRAFTED",
          entityType: "invoices",
          entityId: invoice.id,
          metadata: {
            invoiceNumber: invoice.invoiceNumber,
            totalInr: Number(invoice.totalInr),
            isImmutable: invoice.isImmutable,
          },
        },
      });

      return invoice;
    });
  }

  async issueDraftInvoice(ctx: ServerAuthContext, invoiceId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id: invoiceId, tenantId },
      });
      if (!invoice) {
        throw new NotFoundException("Invoice not found.");
      }
      assertScopedPropertyAccess(ctx, invoice.propertyId);
      if (invoice.isImmutable || invoice.status !== "DRAFT") {
        throw new ConflictException("Invoice is already issued and locked for immutability.");
      }

      if (this.authorizationService) {
        await this.authorizationService.checkApprovalAuthority(ctx, {
          module: "FINANCE",
          action: "APPROVE",
          amountInr: Number(invoice.totalInr),
          creatorUserId: invoice.createdById,
          propertyId: invoice.propertyId,
        });
      }

      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: "ISSUED", isImmutable: true, issuedAt: new Date() },
        include: { client: true, property: true, items: true },
      });

      await this.postBalancedJournalEntry(tx, tenantId, {
        referenceType: "INVOICE",
        referenceId: updated.id,
        narration: `Invoice ${updated.invoiceNumber} issued`,
        createdById: ctx.userId,
        lines: [
          {
            accountCode: "1200",
            accountName: "Accounts Receivable",
            costCentreId: updated.costCentreId,
            debitInr: Number(updated.totalInr),
            creditInr: 0,
          },
          {
            accountCode: "4000",
            accountName: "Facility Service Revenue",
            costCentreId: updated.costCentreId,
            debitInr: 0,
            creditInr: Number(updated.subtotalInr),
          },
          {
            accountCode: "2200",
            accountName: "GST Output Payable",
            costCentreId: updated.costCentreId,
            debitInr: 0,
            creditInr: Number(updated.taxTotalInr),
          },
        ],
      });

      return updated;
    });
  }

  async mutateInvoiceGuard(ctx: ServerAuthContext, invoiceId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id: invoiceId, tenantId },
      });
      if (!invoice) {
        throw new NotFoundException("Invoice not found.");
      }
      assertScopedPropertyAccess(ctx, invoice.propertyId);
      if (invoice.isImmutable || invoice.status === "ISSUED" || invoice.status === "PAID") {
        throw new ConflictException(
          `Invoice ${invoice.invoiceNumber} is immutable after issuance. Issue a Credit or Debit Note instead.`
        );
      }
      return tx.invoice.update({
        where: { id: invoice.id },
        data: { status: "VOIDED" },
      });
    });
  }

  async markInvoicePaid(ctx: ServerAuthContext, invoiceId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM invoices WHERE id = ${invoiceId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const invoice = await tx.invoice.findFirst({
        where: { id: invoiceId, tenantId },
        include: { notes: true },
      });
      if (!invoice) {
        throw new NotFoundException("Invoice not found.");
      }
      assertScopedPropertyAccess(ctx, invoice.propertyId);
      if (invoice.status !== "ISSUED") {
        throw new ConflictException(`Only ISSUED invoices can be marked PAID (current: ${invoice.status}).`);
      }

      const creditNotes = (invoice.notes ?? [])
        .filter((n) => n.noteType === "CREDIT")
        .reduce((sum, n) => sum + Number(n.totalInr), 0);
      const debitNotes = (invoice.notes ?? [])
        .filter((n) => n.noteType === "DEBIT")
        .reduce((sum, n) => sum + Number(n.totalInr), 0);
      const netBalanceInr = roundInr(Number(invoice.totalInr) - creditNotes + debitNotes);
      if (netBalanceInr < 0) {
        throw new ConflictException("Credit/debit notes produce an invalid negative invoice balance.");
      }

      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: "PAID" },
        include: { client: true, property: true, items: true, notes: true },
      });

      if (netBalanceInr > 0) {
        await this.postBalancedJournalEntry(tx, tenantId, {
          referenceType: "INVOICE_SETTLEMENT",
          referenceId: updated.id,
          narration: `Payment settled for ${updated.invoiceNumber}`,
          createdById: ctx.userId,
          lines: [
            {
              accountCode: "1001",
              accountName: "Bank & Cash Settlement",
              costCentreId: updated.costCentreId,
              debitInr: netBalanceInr,
              creditInr: 0,
            },
            {
              accountCode: "1200",
              accountName: "Accounts Receivable",
              costCentreId: updated.costCentreId,
              debitInr: 0,
              creditInr: netBalanceInr,
            },
          ],
        });
      }

      return updated;
    });
  }

  async createCreditDebitNote(ctx: ServerAuthContext, dto: CreateCreditDebitNoteInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM invoices WHERE id = ${dto.invoiceId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const invoice = await tx.invoice.findFirst({
        where: { id: dto.invoiceId, tenantId },
      });
      if (!invoice) {
        throw new NotFoundException("Referenced invoice not found in tenant.");
      }
      assertScopedPropertyAccess(ctx, invoice.propertyId);
      if (invoice.status === "DRAFT" || invoice.status === "VOIDED") {
        throw new ConflictException(
          "Credit/Debit Notes can only be issued against ISSUED or PAID invoices."
        );
      }

      const amountInr = roundInr(dto.amountInr);
      const taxInr = roundInr(dto.taxInr);
      const totalInr = roundInr(amountInr + taxInr);
      if (amountInr <= 0 || taxInr < 0 || totalInr <= 0) {
        throw new ConflictException({
          code: "INVALID_NOTE_AMOUNT",
          message: "Note amount must be positive and tax cannot be negative.",
        });
      }

      if (dto.noteType === "CREDIT") {
        if (invoice.status === "PAID") {
          throw new ConflictException({
            code: "INVOICE_ALREADY_SETTLED",
            message: "Cannot issue a credit note against a fully settled (PAID) invoice.",
          });
        }
        const existingNotes = await tx.creditDebitNote.findMany({
          where: { tenantId, invoiceId: invoice.id },
          select: { noteType: true, totalInr: true },
        });
        const alreadyCredited = existingNotes
          .filter((n) => n.noteType === "CREDIT")
          .reduce((sum, n) => sum + Number(n.totalInr), 0);
        const alreadyDebited = existingNotes
          .filter((n) => n.noteType === "DEBIT")
          .reduce((sum, n) => sum + Number(n.totalInr), 0);
        const remainingBalance = roundInr(
          Number(invoice.totalInr) + alreadyDebited - alreadyCredited
        );
        if (totalInr > remainingBalance) {
          throw new ConflictException({
            code: "CREDIT_NOTE_EXCEEDS_INVOICE",
            message: "Credit notes cannot exceed the remaining invoice balance.",
          });
        }
      }

      const note = await tx.creditDebitNote.create({
        data: {
          tenantId,
          noteNumber: await this.docNumber(tx, tenantId, dto.noteType === "CREDIT" ? "CN" : "DN"),
          invoiceId: invoice.id,
          noteType: dto.noteType,
          reason: dto.reason,
          amountInr,
          taxInr,
          totalInr,
          createdById: ctx.userId,
        },
        include: { invoice: true },
      });

      const journalLines: JournalLinePayload[] =
        dto.noteType === "CREDIT"
          ? [
              {
                accountCode: "4001",
                accountName: "Revenue Adjustments & Credit Notes",
                costCentreId: invoice.costCentreId,
                debitInr: amountInr,
                creditInr: 0,
              },
              {
                accountCode: "2200",
                accountName: "GST Output Payable",
                costCentreId: invoice.costCentreId,
                debitInr: taxInr,
                creditInr: 0,
              },
              {
                accountCode: "1200",
                accountName: "Accounts Receivable",
                costCentreId: invoice.costCentreId,
                debitInr: 0,
                creditInr: totalInr,
              },
            ]
          : [
              {
                accountCode: "1200",
                accountName: "Accounts Receivable",
                costCentreId: invoice.costCentreId,
                debitInr: totalInr,
                creditInr: 0,
              },
              {
                accountCode: "4002",
                accountName: "Debit Note Recoveries",
                costCentreId: invoice.costCentreId,
                debitInr: 0,
                creditInr: amountInr,
              },
              {
                accountCode: "2200",
                accountName: "GST Output Payable",
                costCentreId: invoice.costCentreId,
                debitInr: 0,
                creditInr: taxInr,
              },
            ];

      await this.postBalancedJournalEntry(tx, tenantId, {
        referenceType: "CREDIT_DEBIT_NOTE",
        referenceId: note.id,
        narration: `${dto.noteType} Note ${note.noteNumber} for ${invoice.invoiceNumber}`,
        createdById: ctx.userId,
        lines: journalLines,
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          action: `ERP_${dto.noteType}_NOTE_ISSUED`,
          entityType: "credit_debit_notes",
          entityId: note.id,
          metadata: { noteNumber: note.noteNumber, invoiceId: invoice.id, totalInr },
        },
      });

      return note;
    });
  }

  async listExpenses(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.expense.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: { property: true, client: true, costCentre: true, vendor: true },
        orderBy: { expenseDate: "desc" },
      })
    );
  }

  async createExpense(ctx: ServerAuthContext, dto: CreateExpenseInput) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, dto.propertyId);

    const amountInr = roundInr(dto.amountInr);
    const taxInr = roundInr(dto.taxInr);
    const totalInr = roundInr(amountInr + taxInr);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const expense = await tx.expense.create({
        data: {
          tenantId,
          propertyId: dto.propertyId,
          clientId: dto.clientId,
          costCentreId: dto.costCentreId,
          vendorId: dto.vendorId,
          category: dto.category,
          description: dto.description,
          amountInr,
          taxInr,
          totalInr,
          expenseDate: new Date(dto.expenseDate),
          recordedById: ctx.userId,
        },
        include: { property: true, client: true, costCentre: true, vendor: true },
      });

      await this.postBalancedJournalEntry(tx, tenantId, {
        referenceType: "EXPENSE",
        referenceId: expense.id,
        narration: `Expense (${dto.category}): ${dto.description}`,
        createdById: ctx.userId,
        lines: [
          {
            accountCode: "5001",
            accountName: "Operating & Maintenance Expenses",
            costCentreId: dto.costCentreId,
            debitInr: amountInr,
            creditInr: 0,
          },
          {
            accountCode: "1400",
            accountName: "GST Input Tax Credit",
            costCentreId: dto.costCentreId,
            debitInr: taxInr,
            creditInr: 0,
          },
          {
            accountCode: "2001",
            accountName: "Vendor & Expense Payables",
            costCentreId: dto.costCentreId,
            debitInr: 0,
            creditInr: totalInr,
          },
        ],
      });

      return expense;
    });
  }

  async listJournalEntries(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const scopeFilter =
      ctx.allowedPropertyIds !== null
        ? {
            lines: {
              some: {
                costCentre: { propertyId: { in: ctx.allowedPropertyIds } },
              },
            },
          }
        : {};
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.journalEntry.findMany({
        where: { tenantId, ...scopeFilter },
        include: { lines: { include: { costCentre: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  async getProfitabilitySummary(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const journalScope =
      ctx.allowedPropertyIds !== null
        ? {
            lines: {
              some: {
                costCentre: { propertyId: { in: ctx.allowedPropertyIds } },
              },
            },
          }
        : {};
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [properties, invoices, notes, expenses, entries] = await Promise.all([
        tx.property.findMany({
          where: {
            tenantId,
            deletedAt: null,
            ...(ctx.allowedPropertyIds !== null ? { id: { in: ctx.allowedPropertyIds } } : {}),
          },
          select: { id: true, name: true, code: true },
        }),
        tx.invoice.findMany({
          where: { tenantId, status: { in: ["ISSUED", "PAID"] }, ...propertyScopeWhere(ctx) },
          select: { id: true, propertyId: true, clientId: true, subtotalInr: true, taxTotalInr: true, totalInr: true },
        }),
        tx.creditDebitNote.findMany({
          where: {
            tenantId,
            ...(ctx.allowedPropertyIds !== null ? { invoice: propertyScopeWhere(ctx) } : {}),
          },
          include: { invoice: { select: { propertyId: true, clientId: true } } },
        }),
        tx.expense.findMany({
          where: { tenantId, ...propertyScopeWhere(ctx) },
          select: { propertyId: true, clientId: true, amountInr: true, totalInr: true },
        }),
        tx.journalEntry.findMany({
          where: { tenantId, ...journalScope },
          select: { totalDebitInr: true, totalCreditInr: true },
        }),
      ]);

      const scopedClientIds =
        ctx.allowedPropertyIds !== null
          ? Array.from(
              new Set(
                [...invoices, ...expenses]
                  .map((r) => r.clientId)
                  .filter((id): id is string => Boolean(id))
              )
            )
          : null;
      const clients = await tx.client.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(scopedClientIds !== null ? { id: { in: scopedClientIds } } : {}),
        },
        select: { id: true, name: true },
      });

      const propStats = new Map<string, { id: string; name: string; revenueInr: number; expenseInr: number }>();
      for (const p of properties) {
        propStats.set(p.id, { id: p.id, name: `${p.name} (${p.code})`, revenueInr: 0, expenseInr: 0 });
      }

      const clientStats = new Map<string, { id: string; name: string; revenueInr: number; expenseInr: number }>();
      for (const c of clients) {
        clientStats.set(c.id, { id: c.id, name: c.name, revenueInr: 0, expenseInr: 0 });
      }

      let totalRevenueInr = 0;
      let totalExpenseInr = 0;

      for (const inv of invoices) {
        const amt = Number(inv.subtotalInr);
        totalRevenueInr = roundInr(totalRevenueInr + amt);
        if (inv.propertyId && propStats.has(inv.propertyId)) {
          propStats.get(inv.propertyId)!.revenueInr = roundInr(
            propStats.get(inv.propertyId)!.revenueInr + amt
          );
        }
        if (inv.clientId && clientStats.has(inv.clientId)) {
          clientStats.get(inv.clientId)!.revenueInr = roundInr(
            clientStats.get(inv.clientId)!.revenueInr + amt
          );
        }
      }

      for (const note of notes) {
        const delta = note.noteType === "CREDIT" ? -Number(note.amountInr) : Number(note.amountInr);
        totalRevenueInr = roundInr(totalRevenueInr + delta);
        if (note.invoice.propertyId && propStats.has(note.invoice.propertyId)) {
          propStats.get(note.invoice.propertyId)!.revenueInr = roundInr(
            propStats.get(note.invoice.propertyId)!.revenueInr + delta
          );
        }
        if (note.invoice.clientId && clientStats.has(note.invoice.clientId)) {
          clientStats.get(note.invoice.clientId)!.revenueInr = roundInr(
            clientStats.get(note.invoice.clientId)!.revenueInr + delta
          );
        }
      }

      for (const exp of expenses) {
        const amt = Number(exp.amountInr);
        totalExpenseInr = roundInr(totalExpenseInr + amt);
        if (exp.propertyId && propStats.has(exp.propertyId)) {
          propStats.get(exp.propertyId)!.expenseInr = roundInr(
            propStats.get(exp.propertyId)!.expenseInr + amt
          );
        }
        if (exp.clientId && clientStats.has(exp.clientId)) {
          clientStats.get(exp.clientId)!.expenseInr = roundInr(
            clientStats.get(exp.clientId)!.expenseInr + amt
          );
        }
      }

      const toRow = (item: { id: string; name: string; revenueInr: number; expenseInr: number }) => {
        const netProfitInr = roundInr(item.revenueInr - item.expenseInr);
        const marginPercent =
          item.revenueInr > 0 ? roundInr((netProfitInr / item.revenueInr) * 100) : 0;
        return { ...item, netProfitInr, marginPercent };
      };

      const totalDebitsInr = roundInr(entries.reduce((s, e) => s + Number(e.totalDebitInr), 0));
      const totalCreditsInr = roundInr(entries.reduce((s, e) => s + Number(e.totalCreditInr), 0));
      const unbalancedEntries = entries.filter(
        (e) => Math.abs(Number(e.totalDebitInr) - Number(e.totalCreditInr)) >= 0.01
      ).length;

      return {
        totals: {
          revenueInr: totalRevenueInr,
          expenseInr: totalExpenseInr,
          netProfitInr: roundInr(totalRevenueInr - totalExpenseInr),
          ledgerBalanced: Math.abs(totalDebitsInr - totalCreditsInr) < 0.01 && unbalancedEntries === 0,
          totalDebitsInr,
          totalCreditsInr,
          journalCount: entries.length,
        },
        byProperty: Array.from(propStats.values()).map(toRow),
        byClient: Array.from(clientStats.values()).map(toRow),
      };
    });
  }
}
