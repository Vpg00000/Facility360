import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateCreditDebitNoteInput,
  createCreditDebitNoteSchema,
  CreateErpInvoiceInput,
  createErpInvoiceSchema,
  CreateExpenseInput,
  createExpenseSchema,
  CreateQuotationInput,
  createQuotationSchema,
  CreateTaxRuleInput,
  createTaxRuleSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { FinanceService } from "./finance.service";

const createCostCentreSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(140),
  propertyId: z.string().uuid().optional(),
  budgetInr: z.number().min(0).default(0),
});

type CreateCostCentreInput = z.infer<typeof createCostCentreSchema>;

@ApiTags("Business Operations ERP - GST Billing, Immutable Invoices & Double-Entry Ledger")
@ApiBearerAuth()
@Controller("finance")
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("tax-rules")
  async listTaxRules(@CurrentUser() user: ServerAuthContext) {
    const data = await this.financeService.listTaxRules(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Post("tax-rules")
  async createTaxRule(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createTaxRuleSchema)) body: CreateTaxRuleInput
  ) {
    const data = await this.financeService.createTaxRule(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("cost-centres")
  async listCostCentres(@CurrentUser() user: ServerAuthContext) {
    const data = await this.financeService.listCostCentres(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Post("cost-centres")
  async createCostCentre(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createCostCentreSchema)) body: CreateCostCentreInput
  ) {
    const data = await this.financeService.createCostCentre(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("quotations")
  async listQuotations(@CurrentUser() user: ServerAuthContext) {
    const data = await this.financeService.listQuotations(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_CREATE)
  @Post("quotations")
  async createQuotation(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createQuotationSchema)) body: CreateQuotationInput
  ) {
    const data = await this.financeService.createQuotation(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Post("quotations/:id/convert")
  async convertQuotation(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.financeService.convertQuotationToInvoice(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("invoices")
  async listInvoices(@CurrentUser() user: ServerAuthContext) {
    const data = await this.financeService.listInvoices(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_CREATE)
  @Post("invoices")
  async createInvoice(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createErpInvoiceSchema)) body: CreateErpInvoiceInput
  ) {
    const data = await this.financeService.createInvoice(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Post("invoices/:id/issue")
  async issueInvoice(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.financeService.issueDraftInvoice(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Post("invoices/:id/mark-paid")
  async markPaid(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.financeService.markInvoicePaid(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_CREATE)
  @Patch("invoices/:id")
  async updateInvoice(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.financeService.mutateInvoiceGuard(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Delete("invoices/:id")
  async deleteInvoice(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.financeService.mutateInvoiceGuard(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Post("notes")
  async createCreditDebitNote(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createCreditDebitNoteSchema)) body: CreateCreditDebitNoteInput
  ) {
    const data = await this.financeService.createCreditDebitNote(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("expenses")
  async listExpenses(@CurrentUser() user: ServerAuthContext) {
    const data = await this.financeService.listExpenses(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_CREATE)
  @Post("expenses")
  async createExpense(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createExpenseSchema)) body: CreateExpenseInput
  ) {
    const data = await this.financeService.createExpense(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("journal-entries")
  async listJournalEntries(@CurrentUser() user: ServerAuthContext) {
    const data = await this.financeService.listJournalEntries(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("profitability")
  async getProfitability(@CurrentUser() user: ServerAuthContext) {
    const data = await this.financeService.getProfitabilitySummary(user);
    return { success: true, data };
  }
}
