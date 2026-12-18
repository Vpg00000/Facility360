import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { SourcingRfqService } from "./sourcing-rfq.service";

@ApiTags("Procurement - Requisitions, RFQs, Quotation Comparison & PO Amendments")
@ApiBearerAuth()
@Controller("procurement")
export class SourcingRfqController {
  constructor(private readonly sourcingService: SourcingRfqService) {}

  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  @Get("requisitions")
  async listRequisitions(@CurrentUser() user: ServerAuthContext, @Query("status") status?: string) {
    const data = await this.sourcingService.listRequisitions(user, status);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_MANAGE)
  @Post("requisitions")
  async createRequisition(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.sourcingService.createRequisition(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_APPROVE)
  @Post("requisitions/:id/transition")
  async transitionRequisition(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { action: "SUBMIT" | "APPROVE" | "REJECT" | "RETURN_FOR_CORRECTION" | "CANCEL"; reason?: string }
  ) {
    const data = await this.sourcingService.transitionRequisition(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  @Get("rfqs")
  async listRfqs(@CurrentUser() user: ServerAuthContext) {
    const data = await this.sourcingService.listRfqs(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_MANAGE)
  @Post("rfqs")
  async createRfq(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.sourcingService.createRfq(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_MANAGE)
  @Post("rfqs/:id/quotations")
  async submitQuotation(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: any
  ) {
    const data = await this.sourcingService.submitQuotation(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  @Get("rfqs/:id/comparison")
  async compareQuotations(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.sourcingService.compareQuotations(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_AWARD)
  @Post("rfqs/:id/award")
  async awardRfq(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { vendorId: string; rationale: string; storeId?: string; createPo?: boolean }
  ) {
    const data = await this.sourcingService.awardRfqAndCreatePo(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_MANAGE)
  @Patch("purchase-orders/:id/amend")
  async amendPurchaseOrder(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { reason: string; expectedDeliveryAt?: string; paymentTerms?: string; freightInr?: number }
  ) {
    const data = await this.sourcingService.amendPurchaseOrder(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_MANAGE)
  @Post("purchase-orders/:id/dispatch")
  async dispatchPurchaseOrder(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.sourcingService.dispatchPurchaseOrder(user, id);
    return { success: true, data };
  }
}
