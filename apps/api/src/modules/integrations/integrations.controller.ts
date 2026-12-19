import { Body, Controller, Get, Headers, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { IntegrationsService } from "./integrations.service";

@ApiTags("Integration Hub, APIs & Import/Export")
@ApiBearerAuth()
@Controller("integrations")
export class IntegrationsController {
  constructor(private readonly integrations: IntegrationsService) {}

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("health")
  async getHealth(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.integrations.getHealthSummary(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("catalogue")
  async getCatalogue(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.integrations.getCatalogue(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Get("api-clients")
  async listApiClients(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.integrations.listApiClients(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post("api-clients")
  async createApiClient(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.integrations.createApiClient(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post("api-clients/:clientId/credentials")
  async issueCredential(
    @CurrentUser() user: ServerAuthContext,
    @Param("clientId") clientId: string,
    @Body() body: any,
  ) {
    return { success: true, data: await this.integrations.issueApiCredential(user, clientId, body ?? {}) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post("api-credentials/:credentialId/revoke")
  async revokeCredential(@CurrentUser() user: ServerAuthContext, @Param("credentialId") credentialId: string) {
    return { success: true, data: await this.integrations.revokeApiCredential(user, credentialId) };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Post("api-credentials/verify")
  async verifyApiKey(
    @CurrentUser() user: ServerAuthContext,
    @Headers("x-api-key") apiKey: string,
    @Body() body: any,
  ) {
    return {
      success: true,
      data: await this.integrations.verifyAndConsumeApiKey(user, apiKey ?? body?.apiKey ?? "", body?.requiredScope),
    };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("webhooks")
  async listWebhooks(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.integrations.listWebhooks(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post("webhooks")
  async createWebhook(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.integrations.createWebhook(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post("webhooks/dispatch")
  async dispatchWebhook(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.integrations.dispatchWebhookEvent(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("webhook-deliveries")
  async listDeliveries(@CurrentUser() user: ServerAuthContext, @Query("subscriptionId") subscriptionId?: string) {
    return { success: true, data: await this.integrations.listWebhookDeliveries(user, subscriptionId) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post("webhook-deliveries/:deliveryId/replay")
  async replayDelivery(@CurrentUser() user: ServerAuthContext, @Param("deliveryId") deliveryId: string) {
    return { success: true, data: await this.integrations.replayWebhookDelivery(user, deliveryId) };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("imports")
  async listImports(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.integrations.listImportBatches(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post("imports")
  async createImport(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.integrations.createImportBatch(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Post("exports")
  async createExport(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.integrations.createExportJob(user, body) };
  }
}
