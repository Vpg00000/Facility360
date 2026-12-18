import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateHousekeepingZoneInput,
  createHousekeepingZoneSchema,
  SubmitHousekeepingLogInput,
  submitHousekeepingLogSchema,
  VerifyHousekeepingLogInput,
  verifyHousekeepingLogSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { HousekeepingService } from "./housekeeping.service";

@ApiTags("Housekeeping & QA")
@ApiBearerAuth()
@Controller("housekeeping")
export class HousekeepingController {
  constructor(private readonly housekeepingService: HousekeepingService) {}

  @RequirePermissions(PERMISSIONS.HOUSEKEEPING_READ)
  @Get("zones")
  async listZones(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.housekeepingService.listZones(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.HOUSEKEEPING_MANAGE)
  @Post("zones")
  async createZone(
    @Body(new ZodValidationPipe(createHousekeepingZoneSchema))
    body: CreateHousekeepingZoneInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.housekeepingService.createZone(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.HOUSEKEEPING_EXECUTE)
  @Post("logs")
  async submitLog(
    @Body(new ZodValidationPipe(submitHousekeepingLogSchema))
    body: SubmitHousekeepingLogInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.housekeepingService.submitLog(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.HOUSEKEEPING_MANAGE)
  @Patch("logs/:id/verify")
  async verifyLog(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(verifyHousekeepingLogSchema))
    body: VerifyHousekeepingLogInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.housekeepingService.verifyLog(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.HOUSEKEEPING_READ)
  @Get("tasks")
  async listTasks(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    return { success: true, data: await this.housekeepingService.listTasks(user, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.HOUSEKEEPING_MANAGE)
  @Post("tasks/generate")
  async generateTasks(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { propertyId: string; scheduledDate: string }
  ) {
    return { success: true, data: await this.housekeepingService.generateTasksForDate(user, body.propertyId, body.scheduledDate) };
  }

  @RequirePermissions(PERMISSIONS.HOUSEKEEPING_EXECUTE)
  @Post("tasks/:id/submit")
  async submitTask(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { checklistResults: Array<{ task: string; completed: boolean; notes?: string }> }
  ) {
    return { success: true, data: await this.housekeepingService.submitTaskForInspection(user, id, body.checklistResults) };
  }

  @RequirePermissions(PERMISSIONS.HOUSEKEEPING_MANAGE)
  @Post("tasks/:id/inspect")
  async inspectTask(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { decision: "APPROVED" | "REJECTED" | "REWORK_REQUIRED"; qualityScore?: number; rejectionReason?: string }
  ) {
    return { success: true, data: await this.housekeepingService.inspectTask(user, id, body) };
  }
}
