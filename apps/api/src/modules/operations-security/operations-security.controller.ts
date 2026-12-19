import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { SosStatus } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreatePatrolCheckpointInput,
  createPatrolCheckpointSchema,
  CreateSlaPolicyInput,
  createSlaPolicySchema,
  CreateSosEventInput,
  createSosEventSchema,
} from "@facility360/validation";
import { CurrentUser, RequireAnyPermission, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { OperationsSecurityService } from "./operations-security.service";

const patrolScanSchema = z.object({ notes: z.string().max(300).optional() });
const sosStatusSchema = z.object({ status: z.nativeEnum(SosStatus) });

@ApiTags("SLA, Patrols & SOS")
@ApiBearerAuth()
@Controller("operations-security")
export class OperationsSecurityController {
  constructor(private readonly opsSecService: OperationsSecurityService) {}

  @RequireAnyPermission(
    PERMISSIONS.SLA_MANAGE,
    PERMISSIONS.WORK_ORDER_READ,
    PERMISSIONS.COMPLAINT_ASSIGN,
    PERMISSIONS.ORG_PROFILE_READ
  )
  @Get("sla")
  async listSla(@CurrentUser() user: ServerAuthContext) {
    const data = await this.opsSecService.listSlaPolicies(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SLA_MANAGE)
  @Post("sla")
  async createSla(
    @Body(new ZodValidationPipe(createSlaPolicySchema)) body: CreateSlaPolicyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.opsSecService.createSlaPolicy(user, body);
    return { success: true, data };
  }

  @RequireAnyPermission(
    PERMISSIONS.SECURITY_PATROL,
    PERMISSIONS.SECURITY_GATE_MANAGE,
    PERMISSIONS.SECURITY_ROSTER_MANAGE,
    PERMISSIONS.WORKFORCE_READ,
    PERMISSIONS.WORKFORCE_MANAGE
  )
  @Get("patrols/checkpoints")
  async listCheckpoints(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.opsSecService.listCheckpoints(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("patrols/checkpoints")
  async createCheckpoint(
    @Body(new ZodValidationPipe(createPatrolCheckpointSchema))
    body: CreatePatrolCheckpointInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.opsSecService.createCheckpoint(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SECURITY_PATROL)
  @Post("patrols/scan/:qrToken")
  async scanCheckpoint(
    @Param("qrToken") qrToken: string,
    @Body(new ZodValidationPipe(patrolScanSchema)) body: { notes?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.opsSecService.scanPatrolCheckpoint(user, qrToken, body.notes);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("sos")
  async listSos(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.opsSecService.listSosEvents(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Post("sos")
  async triggerSos(
    @Body(new ZodValidationPipe(createSosEventSchema)) body: CreateSosEventInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.opsSecService.triggerSos(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.SOS_MANAGE)
  @Patch("sos/:id/status")
  async updateSosStatus(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(sosStatusSchema)) body: { status: SosStatus },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.opsSecService.updateSosStatus(user, id, body.status);
    return { success: true, data };
  }
}
