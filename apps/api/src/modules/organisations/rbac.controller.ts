import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CloneRoleInput,
  cloneRoleSchema,
  CreateDelegationInput,
  createDelegationSchema,
  EvaluateAccessInput,
  evaluateAccessSchema,
  RevokeRoleAssignmentInput,
  revokeRoleAssignmentSchema,
  UpdateAssignmentScopesInput,
  updateAssignmentScopesSchema,
  UpdateCustomRoleInput,
  updateCustomRoleSchema,
  UpsertApprovalRuleInput,
  upsertApprovalRuleSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { RbacService } from "./rbac.service";

@ApiTags("IAM, Roles, Delegations & Approvals")
@ApiBearerAuth()
@Controller("organisations")
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @RequirePermissions(PERMISSIONS.ORG_ROLES_READ)
  @Get("permissions")
  async listPermissions(@CurrentUser() user: ServerAuthContext) {
    const data = await this.rbacService.listPermissionCatalogue(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_ROLES_READ)
  @Get("roles/:roleId")
  async getRoleDetail(
    @CurrentUser() user: ServerAuthContext,
    @Param("roleId", new ParseUUIDPipe()) roleId: string
  ) {
    const data = await this.rbacService.getRoleDetail(user, roleId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_ROLES_MANAGE)
  @Patch("roles/:roleId")
  async updateCustomRole(
    @CurrentUser() user: ServerAuthContext,
    @Param("roleId", new ParseUUIDPipe()) roleId: string,
    @Body(new ZodValidationPipe(updateCustomRoleSchema)) body: UpdateCustomRoleInput
  ) {
    const data = await this.rbacService.updateCustomRole(user, roleId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_ROLES_MANAGE)
  @Post("roles/:roleId/clone")
  async cloneRole(
    @CurrentUser() user: ServerAuthContext,
    @Param("roleId", new ParseUUIDPipe()) roleId: string,
    @Body(new ZodValidationPipe(cloneRoleSchema)) body: CloneRoleInput
  ) {
    const data = await this.rbacService.cloneRole(user, roleId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_ROLES_MANAGE)
  @Delete("roles/:roleId")
  async deactivateCustomRole(
    @CurrentUser() user: ServerAuthContext,
    @Param("roleId", new ParseUUIDPipe()) roleId: string
  ) {
    const data = await this.rbacService.deactivateCustomRole(user, roleId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_READ)
  @Get("members/:memberId/access-overview")
  async getMemberAccessOverview(
    @CurrentUser() user: ServerAuthContext,
    @Param("memberId", new ParseUUIDPipe()) memberId: string
  ) {
    const data = await this.rbacService.getMemberAccessOverview(user, memberId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_MANAGE)
  @Patch("members/:memberId/roles/:assignmentId/scopes")
  async updateAssignmentScopes(
    @CurrentUser() user: ServerAuthContext,
    @Param("memberId", new ParseUUIDPipe()) memberId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body(new ZodValidationPipe(updateAssignmentScopesSchema))
    body: UpdateAssignmentScopesInput
  ) {
    const data = await this.rbacService.updateAssignmentScopes(
      user,
      memberId,
      assignmentId,
      body
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_MEMBERS_MANAGE)
  @Delete("members/:memberId/roles/:assignmentId")
  async revokeMemberRole(
    @CurrentUser() user: ServerAuthContext,
    @Param("memberId", new ParseUUIDPipe()) memberId: string,
    @Param("assignmentId", new ParseUUIDPipe()) assignmentId: string,
    @Body(new ZodValidationPipe(revokeRoleAssignmentSchema))
    body: RevokeRoleAssignmentInput
  ) {
    const data = await this.rbacService.revokeMemberRole(user, memberId, assignmentId, body ?? {});
    return { success: true, data };
  }

  @Get("delegations")
  async listDelegations(@CurrentUser() user: ServerAuthContext) {
    const data = await this.rbacService.listDelegations(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.DELEGATION_MANAGE)
  @Post("delegations")
  async createDelegation(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createDelegationSchema)) body: CreateDelegationInput
  ) {
    const data = await this.rbacService.createDelegation(user, body);
    return { success: true, data };
  }

  @Delete("delegations/:delegationId")
  async revokeDelegation(
    @CurrentUser() user: ServerAuthContext,
    @Param("delegationId", new ParseUUIDPipe()) delegationId: string
  ) {
    const data = await this.rbacService.revokeDelegation(user, delegationId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_ROLES_READ)
  @Get("approval-rules")
  async listApprovalRules(@CurrentUser() user: ServerAuthContext) {
    const data = await this.rbacService.listApprovalRules(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.APPROVAL_RULES_MANAGE)
  @Put("approval-rules")
  async upsertApprovalRule(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(upsertApprovalRuleSchema)) body: UpsertApprovalRuleInput
  ) {
    const data = await this.rbacService.upsertApprovalRule(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.APPROVAL_RULES_MANAGE)
  @Delete("approval-rules/:ruleId")
  async deleteApprovalRule(
    @CurrentUser() user: ServerAuthContext,
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string
  ) {
    const data = await this.rbacService.deleteApprovalRule(user, ruleId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_ROLES_READ)
  @Post("rbac/evaluate")
  async evaluateAccess(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(evaluateAccessSchema)) body: EvaluateAccessInput
  ) {
    const data = await this.rbacService.evaluateAccessDiagnostic(user, body);
    return { success: true, data };
  }
}
