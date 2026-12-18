import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { RosterPayrollService } from "./roster-payroll.service";

@ApiTags("Workforce Roster, Attendance, Leave & Payroll")
@ApiBearerAuth()
@Controller("workforce-ops")
export class RosterPayrollController {
  constructor(private readonly service: RosterPayrollService) {}

  @Get("self-service")
  async selfService(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.service.getSelfServiceSummary(user) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("rosters")
  async listRosters(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("fromDate") fromDate?: string,
    @Query("toDate") toDate?: string
  ) {
    return { success: true, data: await this.service.listRosterEntries(user, propertyId, fromDate, toDate) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("rosters")
  async createRoster(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { employeeId: string; propertyId: string; shiftId: string; rosterDate: string; notes?: string }
  ) {
    return { success: true, data: await this.service.createRosterEntry(user, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("rosters/publish")
  async publishRoster(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { propertyId: string; fromDate: string; toDate: string }
  ) {
    return { success: true, data: await this.service.publishRoster(user, body.propertyId, body.fromDate, body.toDate) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("attendance/corrections")
  async listCorrections(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.service.listCorrections(user) };
  }

  @Post("attendance/corrections")
  async submitCorrection(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { attendanceRecordId: string; requestedCheckInAt?: string; requestedCheckOutAt?: string; reason: string }
  ) {
    return { success: true, data: await this.service.submitCorrection(user, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Patch("attendance/corrections/:id/review")
  async reviewCorrection(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body() body: { decision: "APPROVED" | "REJECTED"; reviewNotes?: string }
  ) {
    return { success: true, data: await this.service.reviewCorrection(user, id, body.decision, body.reviewNotes) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("devices")
  async listDevices(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.service.listDevices(user, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("devices")
  async registerDevice(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { propertyId: string; providerKey: string; deviceCode: string; name: string; locationLabel?: string }
  ) {
    return { success: true, data: await this.service.registerDevice(user, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("devices/events")
  async ingestDeviceEvent(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { deviceCode: string; employeeCode: string; eventType: "CHECK_IN" | "CHECK_OUT"; eventTimestamp: string }
  ) {
    return { success: true, data: await this.service.ingestDeviceEvent(user, body) };
  }

  @Get("holidays")
  async listHolidays(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.service.listHolidays(user, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("holidays")
  async createHoliday(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { propertyId?: string; holidayDate: string; name: string; category?: string; isOptional?: boolean }
  ) {
    return { success: true, data: await this.service.createHoliday(user, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("leave-balances/:employeeId")
  async getLeaveBalances(@CurrentUser() user: ServerAuthContext, @Param("employeeId") employeeId: string) {
    return { success: true, data: await this.service.getLeaveBalances(user, employeeId) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("leave-balances/credit")
  async creditLeaveBalance(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { employeeId: string; leaveType: string; year: number; accruedDays: number }
  ) {
    return { success: true, data: await this.service.creditLeaveBalance(user, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("timesheets")
  async listTimesheets(@CurrentUser() user: ServerAuthContext, @Query("employeeId") employeeId?: string) {
    return { success: true, data: await this.service.listTimesheets(user, employeeId) };
  }

  @Post("timesheets")
  async submitTimesheet(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { propertyId: string; workOrderId?: string; workDate: string; minutes: number; workCategory?: string; notes?: string }
  ) {
    return { success: true, data: await this.service.submitTimesheet(user, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Patch("timesheets/:id/approve")
  async approveTimesheet(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.service.approveTimesheet(user, id) };
  }

  @RequirePermissions(PERMISSIONS.EMPLOYEE_SALARY_READ)
  @Get("payroll/periods")
  async listPayrollPeriods(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.service.listPayrollPeriods(user) };
  }

  @RequirePermissions(PERMISSIONS.EMPLOYEE_SALARY_READ)
  @Post("payroll/periods")
  async createPayrollPeriod(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { code: string; periodStart: string; periodEnd: string; cutoffDate: string }
  ) {
    return { success: true, data: await this.service.createPayrollPeriod(user, body) };
  }

  @RequirePermissions(PERMISSIONS.EMPLOYEE_SALARY_READ)
  @Post("payroll/periods/:id/prepare")
  async preparePayroll(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.service.preparePayrollInputs(user, id) };
  }

  @RequirePermissions(PERMISSIONS.EMPLOYEE_SALARY_READ)
  @Post("payroll/periods/:id/export")
  async exportPayroll(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.service.exportPayrollPeriod(user, id) };
  }
}
