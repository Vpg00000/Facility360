import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequireAnyPermission, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { UtilitiesService } from "./utilities.service";

const UTILITIES_READ_PERMS = [
  PERMISSIONS.UTILITIES_VIEW,
  PERMISSIONS.UTILITIES_MANAGE,
  PERMISSIONS.PROPERTY_UPDATE,
  PERMISSIONS.ORG_PROFILE_READ,
  PERMISSIONS.FINANCE_INVOICE_CREATE,
] as const;

@ApiTags("Utilities & Energy Management")
@ApiBearerAuth()
@Controller("utilities")
export class UtilitiesController {
  constructor(private readonly utilities: UtilitiesService) {}

  @RequireAnyPermission(...UTILITIES_READ_PERMS)
  @Get("summary")
  async getSummary(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.utilities.getDashboardSummary(user, propertyId) };
  }

  @RequireAnyPermission(...UTILITIES_READ_PERMS)
  @Get("providers")
  async listProviders(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.utilities.listProviders(user) };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_UPDATE)
  @Post("providers")
  async createProvider(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.utilities.createProvider(user, body) };
  }

  @RequireAnyPermission(...UTILITIES_READ_PERMS)
  @Get("accounts")
  async listAccounts(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.utilities.listAccounts(user, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_UPDATE)
  @Post("accounts")
  async createAccount(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.utilities.createAccount(user, body) };
  }

  @RequireAnyPermission(...UTILITIES_READ_PERMS)
  @Get("meters")
  async listMeters(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.utilities.listMeters(user, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_UPDATE)
  @Post("meters")
  async createMeter(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.utilities.createMeter(user, body) };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_UPDATE)
  @Post("meters/:meterId/readings")
  async recordReading(
    @CurrentUser() user: ServerAuthContext,
    @Param("meterId") meterId: string,
    @Body() body: any,
  ) {
    return { success: true, data: await this.utilities.recordMeterReading(user, meterId, body) };
  }

  @RequireAnyPermission(...UTILITIES_READ_PERMS)
  @Get("tariffs")
  async listTariffs(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.utilities.listTariffs(user) };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_UPDATE)
  @Post("tariffs")
  async createTariff(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.utilities.createTariff(user, body) };
  }

  @RequireAnyPermission(...UTILITIES_READ_PERMS)
  @Get("bills")
  async listBills(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.utilities.listBills(user, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_UPDATE)
  @Post("bills")
  async createBill(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.utilities.createBill(user, body) };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Post("bills/:billId/approve-expense")
  async approveAndPostExpense(@CurrentUser() user: ServerAuthContext, @Param("billId") billId: string) {
    return { success: true, data: await this.utilities.approveAndPostExpense(user, billId) };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_INVOICE_APPROVE)
  @Post("bills/:billId/allocate")
  async allocateBill(@CurrentUser() user: ServerAuthContext, @Param("billId") billId: string, @Body() body: any) {
    return { success: true, data: await this.utilities.allocateBill(user, billId, body) };
  }
}
