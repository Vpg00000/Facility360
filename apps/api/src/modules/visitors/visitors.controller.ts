import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CreateVisitorInviteInput, createVisitorInviteSchema } from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { VisitorsService } from "./visitors.service";

@ApiTags("Visitors & Gate Passes")
@ApiBearerAuth()
@Controller("visitors")
export class VisitorsController {
  constructor(private readonly visitorsService: VisitorsService) {}

  @RequirePermissions(PERMISSIONS.VISITOR_READ)
  @Get()
  async list(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.visitorsService.listInvitations(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CREATE)
  @Post()
  async create(
    @Body(new ZodValidationPipe(createVisitorInviteSchema)) body: CreateVisitorInviteInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorsService.createInvitation(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CHECKIN)
  @Get("verify/:qrToken")
  async verifyQr(
    @Param("qrToken") qrToken: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorsService.verifyQrPass(user, qrToken);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CHECKIN)
  @Post(":id/check-in")
  async checkIn(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorsService.checkIn(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VISITOR_CHECKIN)
  @Post(":id/check-out")
  async checkOut(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.visitorsService.checkOut(user, id);
    return { success: true, data };
  }
}
