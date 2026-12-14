import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateCustomRoleInput,
  createCustomRoleSchema,
  InviteMemberInput,
  inviteMemberSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { OrganisationsService } from "./organisations.service";

@ApiTags("Organisations")
@ApiBearerAuth()
@Controller("organisations")
export class OrganisationsController {
  constructor(private readonly organisationsService: OrganisationsService) {}

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("current")
  async getCurrent(@CurrentUser() user: ServerAuthContext) {
    const data = await this.organisationsService.getCurrentOrganisation(user);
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
