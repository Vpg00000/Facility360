import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { OrgType } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AssignMemberRoleInput,
  assignMemberRoleSchema,
  CreateBusinessUnitInput,
  createBusinessUnitSchema,
  CreateCustomRoleInput,
  createCustomRoleSchema,
  CreateKycDocumentInput,
  createKycDocumentSchema,
  CreateOrganisationBranchInput,
  createOrganisationBranchSchema,
  CreateOrganisationDepartmentInput,
  createOrganisationDepartmentSchema,
  createPortfolioExtendedSchema,
  CreateTenantDomainInput,
  createTenantDomainSchema,
  InviteMemberInput,
  inviteMemberSchema,
  RequestOrganisationClosureInput,
  requestOrganisationClosureSchema,
  UpdateBusinessUnitInput,
  updateBusinessUnitSchema,
  UpdateMemberStatusInput,
  updateMemberStatusSchema,
  UpdateOrganisationBranchInput,
  updateOrganisationBranchSchema,
  UpdateOrganisationDepartmentInput,
  updateOrganisationDepartmentSchema,
  UpdateOrganisationProfileInput,
  updateOrganisationProfileSchema,
  UpsertOrganisationSettingInput,
  upsertOrganisationSettingSchema,
} from "@facility360/validation";
import { AllowRestrictedTenant, CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { OrganisationsService } from "./organisations.service";
import { TenantDomainService } from "./tenant-domain.service";

@ApiTags("Organisations")
@ApiBearerAuth()
@Controller("organisations")
export class OrganisationsController {
  constructor(
    private readonly organisationsService: OrganisationsService,
    private readonly domainService: TenantDomainService
  ) {}

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("current")
  async getCurrent(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.getCurrentOrganisation(user);
    return { success: true, data };
  }

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("current/onboarding-status")
  async getOnboardingStatus(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.getOnboardingStatus(user);
    return { success: true, data };
  }

  @AllowRestrictedTenant()
  @Post("create")
  async createAdditionalOrganisation(
    @CurrentUser() user: ServerAuthContext,
    @Body()
    body: {
      organisationName: string;
      slug: string;
      orgType: OrgType;
      gstin?: string;
      displayName?: string;
      submitForReview?: boolean;
    }
  ) {
    const data = await this.organisationsService.createAdditionalOrganisation(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_UPDATE)
  @Patch("current")
  async updateCurrent(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(updateOrganisationProfileSchema))
    body: UpdateOrganisationProfileInput
  ) {
    const data = await this.organisationsService.updateCurrentOrganisation(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Get("settings")
  async listSettings(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.listSettings(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Put("settings")
  async upsertSetting(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(upsertOrganisationSettingSchema))
    body: UpsertOrganisationSettingInput
  ) {
    const data = await this.organisationsService.upsertSetting(user, body.key, body.value);
    return { success: true, data };
  }

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_KYC_MANAGE)
  @Get("kyc-documents")
  async listKycDocuments(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.listKycDocuments(user);
    return { success: true, data };
  }

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_KYC_MANAGE)
  @Post("kyc-documents")
  async addKycDocument(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createKycDocumentSchema)) body: CreateKycDocumentInput
  ) {
    const data = await this.organisationsService.addKycDocument(user, body);
    return { success: true, data };
  }

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_KYC_MANAGE)
  @Get("kyc-documents/:docId/download")
  async downloadKycDocument(
    @CurrentUser() user: ServerAuthContext,
    @Param("docId") docId: string
  ) {
    const data = await this.organisationsService.getKycDocumentDownloadUrl(user, docId);
    return { success: true, data };
  }

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_KYC_MANAGE)
  @Delete("kyc-documents/:docId")
  async removeKycDocument(
    @CurrentUser() user: ServerAuthContext,
    @Param("docId") docId: string
  ) {
    const data = await this.organisationsService.removeKycDocument(user, docId);
    return { success: true, data };
  }

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_PROFILE_UPDATE)
  @Post("current/closure-request")
  async requestClosure(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(requestOrganisationClosureSchema))
    body: RequestOrganisationClosureInput
  ) {
    const data = await this.organisationsService.requestClosure(user, body);
    return { success: true, data };
  }

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("current/export")
  async exportData(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.exportOrganisationData(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_DOMAINS_MANAGE)
  @Get("domains")
  async listDomains(@CurrentUser() user: ServerAuthContext) {
    const data = await this.domainService.listDomains(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_DOMAINS_MANAGE)
  @Post("domains")
  async addDomain(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createTenantDomainSchema)) body: CreateTenantDomainInput
  ) {
    const data = await this.domainService.addCustomDomain(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_DOMAINS_MANAGE)
  @Post("domains/:domainId/regenerate-challenge")
  async regenerateChallenge(
    @CurrentUser() user: ServerAuthContext,
    @Param("domainId") domainId: string
  ) {
    const data = await this.domainService.regenerateChallenge(user, domainId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_DOMAINS_MANAGE)
  @Post("domains/:domainId/verify")
  async verifyDomain(
    @CurrentUser() user: ServerAuthContext,
    @Param("domainId") domainId: string
  ) {
    const data = await this.domainService.verifyCustomDomain(user, domainId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_DOMAINS_MANAGE)
  @Patch("domains/:domainId/primary")
  async setPrimaryDomain(
    @CurrentUser() user: ServerAuthContext,
    @Param("domainId") domainId: string
  ) {
    const data = await this.domainService.setPrimaryDomain(user, domainId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_DOMAINS_MANAGE)
  @Delete("domains/:domainId")
  async removeDomain(
    @CurrentUser() user: ServerAuthContext,
    @Param("domainId") domainId: string
  ) {
    const data = await this.domainService.removeDomain(user, domainId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Get("hierarchy")
  async getHierarchy(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.getHierarchyOverview(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Post("hierarchy/business-units")
  async createBusinessUnit(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createBusinessUnitSchema)) body: CreateBusinessUnitInput
  ) {
    const data = await this.organisationsService.createBusinessUnit(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Patch("hierarchy/business-units/:id")
  async updateBusinessUnit(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateBusinessUnitSchema)) body: UpdateBusinessUnitInput
  ) {
    const data = await this.organisationsService.updateBusinessUnit(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Delete("hierarchy/business-units/:id")
  async deleteBusinessUnit(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string
  ) {
    const data = await this.organisationsService.deleteBusinessUnit(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Post("hierarchy/branches")
  async createBranch(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createOrganisationBranchSchema))
    body: CreateOrganisationBranchInput
  ) {
    const data = await this.organisationsService.createBranch(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Patch("hierarchy/branches/:id")
  async updateBranch(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateOrganisationBranchSchema))
    body: UpdateOrganisationBranchInput
  ) {
    const data = await this.organisationsService.updateBranch(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Delete("hierarchy/branches/:id")
  async deleteBranch(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string
  ) {
    const data = await this.organisationsService.deleteBranch(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Post("hierarchy/departments")
  async createDepartment(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createOrganisationDepartmentSchema))
    body: CreateOrganisationDepartmentInput
  ) {
    const data = await this.organisationsService.createOrgDepartment(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Patch("hierarchy/departments/:id")
  async updateDepartment(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateOrganisationDepartmentSchema))
    body: UpdateOrganisationDepartmentInput
  ) {
    const data = await this.organisationsService.updateOrgDepartment(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Delete("hierarchy/departments/:id")
  async deleteDepartment(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string
  ) {
    const data = await this.organisationsService.deleteOrgDepartment(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Post("hierarchy/portfolios")
  async createPortfolio(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createPortfolioExtendedSchema))
    body: { name: string; code?: string; region?: string; description?: string }
  ) {
    const data = await this.organisationsService.createPortfolio(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_HIERARCHY_MANAGE)
  @Delete("hierarchy/portfolios/:id")
  async deletePortfolio(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string
  ) {
    const data = await this.organisationsService.deletePortfolio(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_READ)
  @Get("invitations")
  async listInvitations(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.listInvitations(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_MANAGE)
  @Post("invitations/:id/resend")
  async resendInvitation(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string
  ) {
    const data = await this.organisationsService.resendInvitation(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_MANAGE)
  @Delete("invitations/:id")
  async revokeInvitation(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string
  ) {
    const data = await this.organisationsService.revokeInvitation(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_MANAGE)
  @Patch("members/:memberId/status")
  async updateMemberStatus(
    @CurrentUser() user: ServerAuthContext,
    @Param("memberId") memberId: string,
    @Body(new ZodValidationPipe(updateMemberStatusSchema)) body: UpdateMemberStatusInput
  ) {
    const data = await this.organisationsService.updateMemberStatus(user, memberId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_MANAGE)
  @Post("members/:memberId/roles")
  async assignMemberRole(
    @CurrentUser() user: ServerAuthContext,
    @Param("memberId") memberId: string,
    @Body(new ZodValidationPipe(assignMemberRoleSchema)) body: AssignMemberRoleInput
  ) {
    const data = await this.organisationsService.assignMemberRole(user, memberId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_READ)
  @Get("members")
  async listMembers(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.listMembers(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_MANAGE)
  @Post("invitations")
  async inviteMember(
    @Body(new ZodValidationPipe(inviteMemberSchema)) body: InviteMemberInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.organisationsService.inviteMember(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_ROLES_READ)
  @Get("roles")
  async listRoles(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.listRoles(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_ROLES_MANAGE)
  @Post("roles")
  async createCustomRole(
    @Body(new ZodValidationPipe(createCustomRoleSchema))
    body: CreateCustomRoleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.organisationsService.createCustomRole(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("service-categories")
  async listServiceCategories(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.listServiceCategories(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_AUDIT_READ)
  @Get("audit-logs")
  async listAuditLogs(
    @CurrentUser() user: ServerAuthContext,
    @Query("limit") limit?: string
  ) {
    const parsedLimit = limit ? Number(limit) : 50;
    const data = await this.organisationsService.listAuditLogs(
      user,
      Number.isFinite(parsedLimit) ? parsedLimit : 50
    );
    return { success: true, data };
  }
}
