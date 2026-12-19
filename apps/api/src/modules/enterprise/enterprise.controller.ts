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
import { CurrentUser, RequireAnyPermission, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { EnterpriseService } from "./enterprise.service";

const ENTERPRISE_STAFF_PERMS = [
  PERMISSIONS.PROPERTY_UPDATE,
  PERMISSIONS.WORK_ORDER_READ,
  PERMISSIONS.UTILITIES_VIEW,
  PERMISSIONS.ORG_PROFILE_READ,
  PERMISSIONS.FINANCE_INVOICE_CREATE,
] as const;

@ApiTags("Intelligence, Utilities IoT, Integrations & DPDP Privacy")
@ApiBearerAuth()
@Controller("enterprise")
export class EnterpriseController {
  constructor(private readonly enterpriseService: EnterpriseService) {}

  @RequireAnyPermission(...ENTERPRISE_STAFF_PERMS)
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

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_UPDATE)
  @Post("integrations/:providerKey/test")
  async testIntegration(
    @CurrentUser() user: ServerAuthContext,
    @Param("providerKey") providerKey: string
  ) {
    const data = await this.enterpriseService.testIntegrationConnection(user, providerKey);
    return { success: true, data };
  }

  @RequireAnyPermission(...ENTERPRISE_STAFF_PERMS)
  @Post("ai/ask")
  async askAi(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(askAiSchema)) body: AskAiInput
  ) {
    const data = await this.enterpriseService.askFacility360(user, body);
    return { success: true, data };
  }

  @RequireAnyPermission(...ENTERPRISE_STAFF_PERMS)
  @Get("ai/insights")
  async listAiInsights(@CurrentUser() user: ServerAuthContext) {
    const data = await this.enterpriseService.listAiInsights(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PRIVACY_MANAGE)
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

  /**
   * Submit an organisation-scoped erasure request (PENDING). Does NOT erase
   * anything — requires a separate approve + execute by another authorised
   * user. Global account anonymisation is platform-only (see below).
   */
  @RequirePermissions(PERMISSIONS.ORG_PRIVACY_MANAGE)
  @Post("dpdp/anonymise-user/:userId")
  async requestAnonymise(
    @CurrentUser() user: ServerAuthContext,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(dpdpAnonymiseSchema)) body: DpdpAnonymiseInput
  ) {
    const data = await this.enterpriseService.requestTenantAnonymise(user, userId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PRIVACY_APPROVE)
  @Post("dpdp/requests/:id/approve")
  async approveRequest(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.enterpriseService.approvePrivacyRequest(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PRIVACY_APPROVE)
  @Post("dpdp/requests/:id/reject")
  async rejectRequest(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body?: { reason?: string }
  ) {
    const data = await this.enterpriseService.rejectPrivacyRequest(
      user,
      id,
      body?.reason
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PRIVACY_APPROVE)
  @Post("dpdp/requests/:id/execute")
  async executeRequest(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.enterpriseService.executePrivacyRequest(user, id);
    return { success: true, data };
  }

  /**
   * Platform-level global anonymisation. Platform admins only; requires
   * step-up password verification. Irreversible for the global account.
   */
  @RequirePermissions(PERMISSIONS.PLATFORM_PRIVACY_MANAGE)
  @Post("platform/dpdp/anonymise-user/:userId")
  async anonymiseUserGlobal(
    @CurrentUser() user: ServerAuthContext,
    @Param("userId", ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(dpdpAnonymiseSchema)) body: DpdpAnonymiseInput
  ) {
    const data = await this.enterpriseService.anonymiseUserGlobal(user, userId, body);
    return { success: true, data };
  }
}
