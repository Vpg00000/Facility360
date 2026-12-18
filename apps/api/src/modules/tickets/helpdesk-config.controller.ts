import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AddSupportTeamMemberInput,
  addSupportTeamMemberSchema,
  CreateAutomationRuleInput,
  createAutomationRuleSchema,
  CreateServiceCatalogueItemInput,
  createServiceCatalogueItemSchema,
  CreateSlaCalendarInput,
  createSlaCalendarSchema,
  CreateSlaEscalationInput,
  createSlaEscalationSchema,
  CreateSupportTeamInput,
  createSupportTeamSchema,
  CreateTicketSubcategoryInput,
  createTicketSubcategorySchema,
  UpdateAutomationRuleInput,
  updateAutomationRuleSchema,
  UpdateServiceCatalogueItemInput,
  updateServiceCatalogueItemSchema,
  UpdateSupportTeamInput,
  updateSupportTeamSchema,
  UpdateSupportTeamMemberInput,
  updateSupportTeamMemberSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { HelpdeskConfigService } from "./helpdesk-config.service";

@ApiTags("Helpdesk Configuration & SLA")
@ApiBearerAuth()
@Controller("tickets")
export class HelpdeskConfigController {
  constructor(private readonly configService: HelpdeskConfigService) {}

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("subcategories")
  async listSubcategories(
    @CurrentUser() user: ServerAuthContext,
    @Query("categoryId") categoryId?: string
  ) {
    return { success: true, data: await this.configService.listSubcategories(user, categoryId) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("subcategories")
  async createSubcategory(
    @Body(new ZodValidationPipe(createTicketSubcategorySchema)) body: CreateTicketSubcategoryInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.createSubcategory(user, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("catalogue")
  async listCatalogue(
    @CurrentUser() user: ServerAuthContext,
    @Query("categoryId") categoryId?: string,
    @Query("activeOnly") activeOnly?: string
  ) {
    return {
      success: true,
      data: await this.configService.listCatalogueItems(user, {
        categoryId,
        activeOnly: activeOnly === "true",
      }),
    };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("catalogue")
  async createCatalogue(
    @Body(new ZodValidationPipe(createServiceCatalogueItemSchema))
    body: CreateServiceCatalogueItemInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.createCatalogueItem(user, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Patch("catalogue/:id")
  async updateCatalogue(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateServiceCatalogueItemSchema))
    body: UpdateServiceCatalogueItemInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.updateCatalogueItem(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("teams")
  async createTeam(
    @Body(new ZodValidationPipe(createSupportTeamSchema)) body: CreateSupportTeamInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.createTeam(user, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Patch("teams/:id")
  async updateTeam(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateSupportTeamSchema)) body: UpdateSupportTeamInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.updateTeam(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("teams/:teamId/members")
  async addTeamMember(
    @Param("teamId") teamId: string,
    @Body(new ZodValidationPipe(addSupportTeamMemberSchema)) body: AddSupportTeamMemberInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.addTeamMember(user, teamId, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Patch("teams/:teamId/members/:memberId")
  async updateTeamMember(
    @Param("teamId") teamId: string,
    @Param("memberId") memberId: string,
    @Body(new ZodValidationPipe(updateSupportTeamMemberSchema)) body: UpdateSupportTeamMemberInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return {
      success: true,
      data: await this.configService.updateTeamMember(user, teamId, memberId, body),
    };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("sla-policies")
  async listSlaPolicies(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.configService.listSlaPolicies(user) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("sla-policies")
  async createSlaPolicy(
    @Body()
    body: {
      name: string;
      code: string;
      description?: string;
      applicablePriorities?: ("LOW" | "NORMAL" | "HIGH" | "URGENT" | "CRITICAL")[];
      firstResponseTargetMinutes?: number;
      resolutionTargetMinutes?: number;
    },
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.createSlaPolicy(user, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("sla-calendars")
  async listSlaCalendars(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.configService.listSlaCalendars(user) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("sla-calendars")
  async createSlaCalendar(
    @Body(new ZodValidationPipe(createSlaCalendarSchema)) body: CreateSlaCalendarInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.createSlaCalendar(user, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("sla-policies/:policyId/escalations")
  async addSlaEscalation(
    @Param("policyId") policyId: string,
    @Body(new ZodValidationPipe(createSlaEscalationSchema)) body: CreateSlaEscalationInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return {
      success: true,
      data: await this.configService.addSlaEscalation(user, policyId, body),
    };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_ASSIGN)
  @Get("automation-rules")
  async listAutomationRules(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.configService.listAutomationRules(user) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("automation-rules")
  async createAutomationRule(
    @Body(new ZodValidationPipe(createAutomationRuleSchema)) body: CreateAutomationRuleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.createAutomationRule(user, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Patch("automation-rules/:id")
  async updateAutomationRule(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateAutomationRuleSchema)) body: UpdateAutomationRuleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.configService.updateAutomationRule(user, id, body) };
  }
}
