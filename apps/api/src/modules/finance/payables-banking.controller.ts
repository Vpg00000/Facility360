import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PayablesBankingService } from "./payables-banking.service";

@ApiTags("Finance - Accounts Payable, Budgets, Bank Accounts & Reconciliation")
@ApiBearerAuth()
@Controller("finance")
export class PayablesBankingController {
  constructor(private readonly pbService: PayablesBankingService) {}

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("dashboard")
  async getDashboard(@CurrentUser() user: ServerAuthContext) {
    const data = await this.pbService.getFinanceDashboard(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("vendor-bills")
  async listVendorBills(@CurrentUser() user: ServerAuthContext) {
    const data = await this.pbService.listVendorBills(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_CREATE)
  @Post("vendor-bills")
  async createVendorBill(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.pbService.createVendorBill(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Post("vendor-bills/:id/approve")
  async approveVendorBill(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body?: { allowDiscrepancyException?: boolean }
  ) {
    const data = await this.pbService.approveVendorBill(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_PAYMENT_VERIFY)
  @Post("vendor-bills/:id/payments")
  async createVendorPayment(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { paymentMethod: string; amountInr: number; referenceNote?: string; confirmImmediately?: boolean }
  ) {
    const data = await this.pbService.createAndConfirmVendorPayment(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("budgets/utilization")
  async getBudgetUtilization(@CurrentUser() user: ServerAuthContext) {
    const data = await this.pbService.getBudgetUtilization(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_BANK_MANAGE)
  @Get("bank-accounts")
  async listBankAccounts(@CurrentUser() user: ServerAuthContext) {
    const data = await this.pbService.listBankAccounts(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_BANK_MANAGE)
  @Post("bank-accounts")
  async createBankAccount(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.pbService.createBankAccount(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_BANK_MANAGE)
  @Post("bank-statements/import")
  async importBankStatement(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.pbService.importBankStatement(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_BANK_MANAGE)
  @Get("reconciliations")
  async listReconciliations(@CurrentUser() user: ServerAuthContext) {
    const data = await this.pbService.listReconciliations(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_BANK_MANAGE)
  @Post("bank-statement-lines/:lineId/match")
  async matchStatementLine(
    @CurrentUser() user: ServerAuthContext,
    @Param("lineId", ParseUUIDPipe) lineId: string,
    @Body() body: { matchedEntityType: "CUSTOMER_PAYMENT" | "VENDOR_PAYMENT"; matchedEntityId: string }
  ) {
    const data = await this.pbService.matchStatementLine(user, lineId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_BANK_MANAGE)
  @Post("reconciliations/:id/approve")
  async approveReconciliation(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.pbService.approveReconciliation(user, id);
    return { success: true, data };
  }
}
