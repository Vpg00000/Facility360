import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PaymentsReceivablesService } from "./payments-receivables.service";

@ApiTags("Finance - Payments, Receipts, Refunds & Accounts Receivable")
@ApiBearerAuth()
@Controller("finance")
export class PaymentsReceivablesController {
  constructor(private readonly prService: PaymentsReceivablesService) {}

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("payments")
  async listPayments(@CurrentUser() user: ServerAuthContext, @Query("status") status?: string) {
    const data = await this.prService.listPayments(user, status);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_PAYMENT_RECORD)
  @Post("payments/manual-declare")
  async declareManualPayment(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.prService.declareManualPayment(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_PAYMENT_VERIFY)
  @Post("payments/:id/verify-manual")
  async verifyManualPayment(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { approved: boolean; rejectionReason?: string }
  ) {
    const data = await this.prService.verifyManualPayment(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_PAYMENT_RECORD)
  @Post("payments/initiate-gateway")
  async initiateGatewayPayment(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { invoiceId: string; payerName: string }
  ) {
    const data = await this.prService.initiateGatewayPayment(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_PAYMENT_RECORD)
  @Post("payments/:id/verify-gateway")
  async verifyGatewayPayment(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { gatewayOrderId: string; gatewayPaymentId: string; gatewaySignature: string }
  ) {
    const data = await this.prService.verifyGatewayPayment(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_PAYMENT_VERIFY)
  @Post("payments/:id/allocate")
  async allocatePayment(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { invoiceId: string; amountInr: number }
  ) {
    const data = await this.prService.allocatePaymentToInvoice(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("receipts")
  async listReceipts(@CurrentUser() user: ServerAuthContext) {
    const data = await this.prService.listReceipts(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("refunds")
  async listRefunds(@CurrentUser() user: ServerAuthContext) {
    const data = await this.prService.listRefunds(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_REFUND)
  @Post("payments/:id/refunds")
  async requestRefund(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { requestedAmountInr: number; reason: string }
  ) {
    const data = await this.prService.requestRefund(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_REFUND)
  @Post("refunds/:id/complete")
  async completeRefund(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { gatewayRefundId?: string; approvedAmountInr?: number }
  ) {
    const data = await this.prService.completeRefund(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("receivables/ageing")
  async getReceivablesAgeing(@CurrentUser() user: ServerAuthContext) {
    const data = await this.prService.getReceivablesAgeing(user);
    return { success: true, data };
  }
}
