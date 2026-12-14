import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateMaintenanceBillInput,
  createMaintenanceBillSchema,
  PayMaintenanceBillInput,
  payMaintenanceBillSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { SocietyBillingService } from "./society-billing.service";

@ApiTags("Society Maintenance Billing")
@ApiBearerAuth()
@Controller("society-billing")
export class SocietyBillingController {
  constructor(private readonly billingService: SocietyBillingService) {}

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("bills")
  async listBills(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.billingService.listBills(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_CREATE)
  @Post("bills")
  async createBill(
    @Body(new ZodValidationPipe(createMaintenanceBillSchema))
    body: CreateMaintenanceBillInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.billingService.createBill(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Post("bills/:id/pay")
  async payBill(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(payMaintenanceBillSchema))
    body: PayMaintenanceBillInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.billingService.payBill(user, id, body);
    return { success: true, data };
  }
}
