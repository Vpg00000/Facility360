import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { OrgStatus } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import {
  PlatformLifecycleTransitionInput,
  platformLifecycleTransitionSchema,
  PlatformUserLifecycleInput,
  platformUserLifecycleSchema,
  ReviewKycDocumentInput,
  reviewKycDocumentSchema,
  UpdateSupportTicketInput,
  updateSupportTicketSchema,
  UpdateTenantSubscriptionInput,
  updateTenantSubscriptionSchema,
  UpsertEntitlementOverrideInput,
  upsertEntitlementOverrideSchema,
  UpsertPlanInput,
  upsertPlanSchema,
} from "@facility360/validation";
import {
  CurrentUser,
  RequirePermissions,
  RequirePlatformUser,
} from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { PlatformService } from "./platform.service";
import { TenantDomainService } from "../organisations/tenant-domain.service";

const updateStatusSchema = z.object({
  status: z.nativeEnum(OrgStatus),
});

@ApiTags("Platform Super Admin")
@ApiBearerAuth()
@RequirePlatformUser()
@Controller("platform")
export class PlatformController {
  constructor(
    private readonly platformService: PlatformService,
    private readonly domainService: TenantDomainService
  ) {}

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("dashboard")
  async getDashboard() {
    const data = await this.platformService.getDashboard();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("organisations")
  async listOrganisations() {
    const data = await this.platformService.listOrganisations();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("organisations/:id")
  async getOrganisationDetail(@Param("id", new ParseUUIDPipe()) id: string) {
    const data = await this.platformService.getOrganisationDetail(id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("applications")
  async listApplications() {
    const data = await this.platformService.listOnboardingApplications();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_APPROVE)
  @Post("organisations/:id/lifecycle")
  async transitionLifecycle(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(platformLifecycleTransitionSchema))
    body: PlatformLifecycleTransitionInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.transitionOrganisationLifecycle(
      id,
      body,
      user.userId
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_KYC_REVIEW)
  @Post("kyc-documents/:docId/review")
  async reviewKycDocument(
    @Param("docId", new ParseUUIDPipe()) docId: string,
    @Body(new ZodValidationPipe(reviewKycDocumentSchema)) body: ReviewKycDocumentInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.reviewKycDocument(docId, body, user.userId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_KYC_REVIEW)
  @Get("kyc-documents/:docId/download")
  async downloadKycForReview(
    @Param("docId", new ParseUUIDPipe()) docId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.getKycDocumentDownloadUrlForPlatform(
      docId,
      user.userId
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_DOMAINS_MANAGE)
  @Patch("domains/:domainId/status")
  async updateDomainStatus(
    @Param("domainId", new ParseUUIDPipe()) domainId: string,
    @Body() body: { status: "ACTIVE" | "DISABLED" | "BLOCKED"; sslStatus?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.domainService.platformUpdateDomainStatus(
      domainId,
      body.status,
      body.sslStatus,
      user.userId
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_MANAGE)
  @Patch("organisations/:id/status")
  async updateStatus(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateStatusSchema))
    body: { status: OrgStatus },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.updateOrganisationStatus(
      id,
      body.status,
      user.userId
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_BILLING_MANAGE)
  @Patch("organisations/:id/subscription")
  async updateTenantSubscription(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateTenantSubscriptionSchema))
    body: UpdateTenantSubscriptionInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.updateTenantSubscription(id, body, user.userId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ENTITLEMENTS_MANAGE)
  @Post("organisations/:id/entitlements")
  async upsertEntitlementOverride(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(upsertEntitlementOverrideSchema))
    body: UpsertEntitlementOverrideInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.upsertEntitlementOverride(id, body, user.userId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("plans")
  async listPlans() {
    const data = await this.platformService.listPlans();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_PLANS_MANAGE)
  @Post("plans")
  async upsertPlan(
    @Body(new ZodValidationPipe(upsertPlanSchema)) body: UpsertPlanInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.upsertPlan(body, user.userId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("addons")
  async listAddons() {
    const data = await this.platformService.listAddons();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_SUPPORT_MANAGE)
  @Get("support-tickets")
  async listSupportTickets() {
    const data = await this.platformService.listSupportTickets();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_SUPPORT_MANAGE)
  @Get("support-tickets/:id")
  async getSupportTicket(@Param("id", new ParseUUIDPipe()) id: string) {
    const data = await this.platformService.getSupportTicket(id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_SUPPORT_MANAGE)
  @Patch("support-tickets/:id")
  async updateSupportTicket(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateSupportTicketSchema)) body: UpdateSupportTicketInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.updateSupportTicket(id, body, user.userId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_SUPPORT_MANAGE)
  @Post("support-tickets/:id/comments")
  async addSupportTicketComment(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: { message: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.addSupportTicketComment(id, body.message, user.userId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_AUDIT_READ)
  @Get("audit-logs")
  async listAuditLogs(@Query("limit") limit?: string) {
    const parsedLimit = limit ? Number(limit) : 50;
    const data = await this.platformService.listRecentAuditLogs(
      Number.isFinite(parsedLimit) ? parsedLimit : 50
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_USERS_MANAGE)
  @Get("users")
  async listUsers(@Query("limit") limit?: string) {
    const parsedLimit = limit ? Number(limit) : 50;
    const data = await this.platformService.listUsers(
      Number.isFinite(parsedLimit) ? parsedLimit : 50
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_USERS_MANAGE)
  @Post("users/:id/lock")
  async lockUser(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(platformUserLifecycleSchema)) body: PlatformUserLifecycleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.updateUserAccountState(id, "LOCK", user.userId, body.reason);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_USERS_MANAGE)
  @Post("users/:id/unlock")
  async unlockUser(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(platformUserLifecycleSchema)) body: PlatformUserLifecycleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.updateUserAccountState(id, "UNLOCK", user.userId, body.reason);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_USERS_MANAGE)
  @Post("users/:id/suspend")
  async suspendUser(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(platformUserLifecycleSchema)) body: PlatformUserLifecycleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.updateUserAccountState(id, "SUSPEND", user.userId, body.reason);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_USERS_MANAGE)
  @Post("users/:id/reactivate")
  async reactivateUser(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(platformUserLifecycleSchema)) body: PlatformUserLifecycleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.updateUserAccountState(id, "REACTIVATE", user.userId, body.reason);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("roles")
  async listPlatformRoles() {
    const data = await this.platformService.listPlatformRoles();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_USERS_MANAGE)
  @Post("users/:id/sessions/revoke-all")
  async revokeAllSessionsForUser(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.revokeAllUserSessionsForPlatform(id, user.userId);
    return { success: true, data };
  }
}
