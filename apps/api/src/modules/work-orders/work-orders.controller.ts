import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreatePmScheduleInput,
  createPmScheduleSchema,
  CreateWorkOrderInput,
  createWorkOrderSchema,
  UpdateWorkOrderInput,
  updateWorkOrderSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { WorkOrdersService } from "./work-orders.service";

@ApiTags("Work Orders & Preventive Maintenance")
@ApiBearerAuth()
@Controller("work-orders")
export class WorkOrdersController {
  constructor(private readonly workOrdersService: WorkOrdersService) {}

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get()
  async list(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workOrdersService.listWorkOrders(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post()
  async create(
    @Body(new ZodValidationPipe(createWorkOrderSchema)) body: CreateWorkOrderInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createWorkOrder(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  @Patch(":id")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateWorkOrderSchema)) body: UpdateWorkOrderInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.updateWorkOrder(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("pm/schedules")
  async listPmSchedules(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.workOrdersService.listPmSchedules(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("pm/schedules")
  async createPmSchedule(
    @Body(new ZodValidationPipe(createPmScheduleSchema)) body: CreatePmScheduleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.workOrdersService.createPmSchedule(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PM_MANAGE)
  @Post("pm/generate-due")
  async generateDue(@CurrentUser() user: ServerAuthContext) {
    const data = await this.workOrdersService.generateDuePmWorkOrders(user);
    return { success: true, data };
  }
}
