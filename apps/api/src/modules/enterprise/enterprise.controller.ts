import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AskAiInput,
  askAiSchema,
  DpdpAnonymiseInput,
  dpdpAnonymiseSchema,
  RecordUtilityReadingInput,
  recordUtilityReadingSchema,
  UpsertIntegrationInput,
  upsertIntegrationSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { EnterpriseService } from "./enterprise.service";

@ApiTags("Intelligence, Utilities IoT, Integrations & DPDP Privacy")
@ApiBearerAuth()
@Controller("enterprise")
export class EnterpriseController {
  constructor(private readonly enterpriseService: EnterpriseService) {}

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("utilities/readings")
  async listReadings(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.enterpriseService.listUtilityReadings(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Post("utilities/readings")
  async recordReading(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(recordUtilityReadingSchema)) body: RecordUtilityReadingInput
  ) {
    const data = await this.enterpriseService.recordUtilityReading(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("integrations")
  async listIntegrations(@CurrentUser() user: ServerAuthContext) {
    const data = await this.enterpriseService.listIntegrations(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_UPDATE)
  @Put("integrations")
  async upsertIntegration(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(upsertIntegrationSchema)) body: UpsertIntegrationInput
  ) {
    const data = await this.enterpriseService.upsertIntegration(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Post("ai/ask")
  async askAi(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(askAiSchema)) body: AskAiInput
  ) {
    const data = await this.enterpriseService.askFacility360(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("ai/insights")
  async listAiInsights(@CurrentUser() user: ServerAuthContext) {
    const data = await this.enterpriseService.listAiInsights(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_MANAGE)
  @Get("dpdp/requests")
  async listPrivacyRequests(@CurrentUser() user: ServerAuthContext) {
    const data = await this.enterpriseService.listPrivacyRequests(user);
    return { success: true, data };
  }

  @Post("dpdp/export-my-data")
  async exportMyData(@CurrentUser() user: ServerAuthContext) {
    const data = await this.enterpriseService.exportMyPersonalData(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_MANAGE)
  @Post("dpdp/anonymise-user/:userId")
  async anonymiseUser(
    @CurrentUser() user: ServerAuthContext,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(dpdpAnonymiseSchema)) body: DpdpAnonymiseInput
  ) {
    const data = await this.enterpriseService.anonymiseUserSubject(user, userId, body);
    return { success: true, data };
  }
}
