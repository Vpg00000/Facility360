import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AttendanceCheckInInput,
  attendanceCheckInSchema,
  CreateEmployeeInput,
  createEmployeeSchema,
  CreateShiftInput,
  createShiftSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { WorkforceService } from "./workforce.service";

@ApiTags("Workforce & Attendance")
@ApiBearerAuth()
@Controller("workforce")
export class WorkforceController {
  constructor(private readonly workforceService: WorkforceService) {}

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("employees")
  async listEmployees(@CurrentUser() user: ServerAuthContext) {
    const data = await this.workforceService.listEmployees(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("employees")
  async createEmployee(
    @Body(new ZodValidationPipe(createEmployeeSchema)) body: CreateEmployeeInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workforceService.createEmployee(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("shifts")
  async listShifts(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workforceService.listShifts(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("shifts")
  async createShift(
    @Body(new ZodValidationPipe(createShiftSchema)) body: CreateShiftInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workforceService.createShift(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("attendance")
  async listAttendance(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workforceService.listAttendance(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ATTENDANCE_CHECKIN)
  @Post("attendance/check-in")
  async checkIn(
    @Body(new ZodValidationPipe(attendanceCheckInSchema)) body: AttendanceCheckInInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workforceService.checkIn(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ATTENDANCE_CHECKIN)
  @Post("attendance/:id/check-out")
  async checkOut(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workforceService.checkOut(user, id);
    return { success: true, data };
  }
}
