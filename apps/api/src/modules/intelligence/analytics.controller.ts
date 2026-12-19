import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { AnalyticsService } from "./analytics.service";

@ApiTags("Business Intelligence, Reporting & Dashboards")
@ApiBearerAuth()
@Controller("analytics")
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get("metrics")
  getMetricCatalogue() {
    return { success: true, data: this.analytics.getMetricCatalogue() };
  }

  @Get("data-sources")
  getDataSources() {
    return { success: true, data: this.analytics.getApprovedDataSources() };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("overview")
  async getExecutiveOverview(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.analytics.getExecutiveOverview(user, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("maintenance-assets")
  async getMaintenanceAssets(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.analytics.getMaintenanceAssetAnalytics(user, propertyId) };
  }

  @Get("platform-health")
  async getPlatformHealth(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.analytics.getPlatformOperationsHealth(user) };
  }

  @Get("reports")
  async listReports(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.analytics.listReports(user) };
  }

  @Post("reports")
  async createReport(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.analytics.createReport(user, body) };
  }

  @Post("reports/:id/run")
  async runReport(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.analytics.runReport(user, id) };
  }

  @Get("report-schedules")
  async listSchedules(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.analytics.listSchedules(user) };
  }

  @Post("reports/:id/schedule")
  async createSchedule(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.analytics.createSchedule(user, id, body) };
  }

  @Post("report-schedules/:scheduleId/execute")
  async executeSchedule(@CurrentUser() user: ServerAuthContext, @Param("scheduleId") scheduleId: string) {
    return { success: true, data: await this.analytics.executeScheduleWithRevalidation(user, scheduleId) };
  }

  @Get("dashboards")
  async listDashboards(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.analytics.listDashboards(user) };
  }

  @Post("dashboards")
  async saveDashboard(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.analytics.saveDashboard(user, body) };
  }
}
