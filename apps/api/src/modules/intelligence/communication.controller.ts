import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { CommunicationService } from "./communication.service";

@ApiTags("Communication, Templates & Outbox")
@ApiBearerAuth()
@Controller("communication")
export class CommunicationController {
  constructor(private readonly comm: CommunicationService) {}

  @Get("channels")
  getChannelStatuses() {
    return { success: true, data: this.comm.getChannelStatuses() };
  }

  @Get("unread-count")
  async getUnreadCount(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.comm.getUnreadCount(user) };
  }

  @Get("templates")
  async listTemplates(@CurrentUser() user: ServerAuthContext, @Query("language") language?: string) {
    return { success: true, data: await this.comm.listTemplates(user, language) };
  }

  @RequirePermissions(PERMISSIONS.NOTIFICATIONS_SEND)
  @Post("templates")
  async createTemplate(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.comm.createTemplate(user, body) };
  }

  @RequirePermissions(PERMISSIONS.NOTIFICATIONS_SEND)
  @Post("outbox")
  async enqueueOutbox(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.comm.enqueueOutboxNotification(user, body) };
  }

  @RequirePermissions(PERMISSIONS.NOTIFICATIONS_SEND)
  @Get("delivery-history")
  async listDeliveries(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.comm.listOutboxDeliveries(user) };
  }

  @Post("devices")
  async registerDevice(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.comm.registerDevice(user, body) };
  }

  @Post("devices/:id/revoke")
  async revokeDevice(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.comm.revokeDevice(user, id) };
  }

  @Get("consents")
  async listMyConsents(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.comm.listMyConsents(user) };
  }

  @Post("consents")
  async upsertConsent(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.comm.upsertConsent(user, body) };
  }
}
