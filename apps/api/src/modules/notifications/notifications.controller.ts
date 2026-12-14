import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  BroadcastNotificationInput,
  broadcastNotificationSchema,
  CategoryNotificationPrefsInput,
  categoryNotificationPrefsSchema,
  SendNotificationInput,
  sendNotificationSchema,
  UpdateLocaleInput,
  updateLocaleSchema,
  UpdateNotificationPrefsInput,
  updateNotificationPrefsSchema,
} from "@facility360/validation";
import { CurrentUser } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { NotificationsService } from "./notifications.service";

@ApiTags("Notifications & Multi-Language Preferences")
@ApiBearerAuth()
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async list(@CurrentUser() user: ServerAuthContext) {
    const data = await this.notificationsService.listMyNotifications(user);
    return { success: true, data };
  }

  @Post("send")
  async send(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(sendNotificationSchema)) body: SendNotificationInput
  ) {
    const data = await this.notificationsService.sendNotification(user, body);
    return { success: true, data };
  }

  @Post("broadcast")
  async broadcast(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(broadcastNotificationSchema)) body: BroadcastNotificationInput
  ) {
    const data = await this.notificationsService.broadcastNotification(user, body);
    return { success: true, data };
  }

  @Patch(":id/read")
  async markRead(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.notificationsService.markRead(user, id);
    return { success: true, data };
  }

  @Post("read-all")
  async markAllRead(@CurrentUser() user: ServerAuthContext) {
    const data = await this.notificationsService.markAllRead(user);
    return { success: true, data };
  }

  @Get("preferences")
  async getPreferences(@CurrentUser() user: ServerAuthContext) {
    const data = await this.notificationsService.getPreferences(user);
    return { success: true, data };
  }

  @Put("preferences")
  async updatePreferences(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(updateNotificationPrefsSchema))
    body: UpdateNotificationPrefsInput
  ) {
    const data = await this.notificationsService.updatePreferences(user, body);
    return { success: true, data };
  }

  @Get("preferences/categories")
  async listCategoryPreferences(@CurrentUser() user: ServerAuthContext) {
    const data = await this.notificationsService.listCategoryPreferences(user);
    return { success: true, data };
  }

  @Put("preferences/categories")
  async upsertCategoryPreference(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(categoryNotificationPrefsSchema))
    body: CategoryNotificationPrefsInput
  ) {
    const data = await this.notificationsService.upsertCategoryPreference(user, body);
    return { success: true, data };
  }

  @Patch("locale")
  async updateLocale(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(updateLocaleSchema)) body: UpdateLocaleInput
  ) {
    const data = await this.notificationsService.updatePreferredLocale(user, body);
    return { success: true, data };
  }
}
