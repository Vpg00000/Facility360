import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions, RequirePlatformUser } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PlatformGovernanceService } from "./platform-governance.service";

@ApiTags("Platform Super Admin Governance")
@ApiBearerAuth()
@RequirePlatformUser()
@Controller("platform/governance")
export class PlatformGovernanceController {
  constructor(private readonly gov: PlatformGovernanceService) {}

  @RequirePermissions(PERMISSIONS.PLATFORM_BILLING_READ)
  @Get("revenue")
  async getRevenueAnalytics() {
    return { success: true, data: await this.gov.getPlatformRevenueAnalytics() };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_BILLING_READ)
  @Get("dunning")
  async listDunning() {
    return { success: true, data: await this.gov.listFailedPaymentsAndDunning() };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_BILLING_MANAGE)
  @Post("dunning")
  async recordDunning(@Body() body: any) {
    return { success: true, data: await this.gov.recordDunningAttempt(body) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_BILLING_READ)
  @Get("coupons")
  async listCoupons() {
    return { success: true, data: await this.gov.listCoupons() };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_BILLING_MANAGE)
  @Post("coupons")
  async createCoupon(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.gov.createCoupon(user.userId, body) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_SUPPORT_MANAGE)
  @Get("support-access")
  async listSupportAccess(@Query("tenantId") tenantId?: string) {
    return { success: true, data: await this.gov.listSupportAccessRequests(tenantId) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_SUPPORT_MANAGE)
  @Post("support-access")
  async requestSupportAccess(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.gov.requestSupportAccess(user.userId, body) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_SUPPORT_MANAGE)
  @Post("support-access/:id/decide")
  async decideSupportAccess(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body() body: any,
  ) {
    return { success: true, data: await this.gov.decideSupportAccess(user.userId, id, body) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_SUPPORT_MANAGE)
  @Post("support-access/:id/revoke")
  async revokeSupportAccess(@Param("id") id: string) {
    return { success: true, data: await this.gov.revokeSupportAccess(id) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_CONFIG_MANAGE)
  @Get("feature-flags")
  async listFeatureFlags() {
    return { success: true, data: await this.gov.listFeatureFlags() };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_CONFIG_MANAGE)
  @Post("feature-flags")
  async upsertFeatureFlag(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.gov.upsertFeatureFlag(user.userId, body) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_HEALTH_READ)
  @Get("incidents")
  async listIncidents() {
    return { success: true, data: await this.gov.listIncidents() };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_HEALTH_READ)
  @Post("incidents")
  async createIncident(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.gov.createIncident(user.userId, body) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_HEALTH_READ)
  @Post("incidents/:id/status")
  async updateIncidentStatus(@Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.gov.updateIncidentStatus(id, body.status) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_HEALTH_READ)
  @Get("maintenance-windows")
  async listMaintenanceWindows() {
    return { success: true, data: await this.gov.listMaintenanceWindows() };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_HEALTH_READ)
  @Post("maintenance-windows")
  async createMaintenanceWindow(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.gov.createMaintenanceWindow(user.userId, body) };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_HEALTH_READ)
  @Get("backups")
  async listBackups() {
    return { success: true, data: await this.gov.listBackupRecords() };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_CONFIG_MANAGE)
  @Post("backups")
  async recordBackup(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.gov.recordBackupVerification(user.userId, body) };
  }
}
