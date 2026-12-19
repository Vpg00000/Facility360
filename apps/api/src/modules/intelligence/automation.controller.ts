import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { AutomationService } from "./automation.service";

@ApiTags("Cross-Module Automation Engine")
@ApiBearerAuth()
@Controller("automations")
export class AutomationController {
  constructor(private readonly automations: AutomationService) {}

  @Get("templates")
  getTemplates() {
    return { success: true, data: this.automations.getTemplates() };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get()
  async listAutomations(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.automations.listAutomations(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post()
  async createAutomation(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.automations.createAutomation(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post(":id/pause")
  async pauseAutomation(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.automations.toggleAutomation(user, id, false) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post(":id/activate")
  async activateAutomation(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.automations.toggleAutomation(user, id, true) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post("kill-switch")
  async killSwitchAll(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.automations.killSwitchAll(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post(":id/execute")
  async executeAutomation(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.automations.executeAutomation(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("executions")
  async listExecutions(@CurrentUser() user: ServerAuthContext, @Query("automationId") automationId?: string) {
    return { success: true, data: await this.automations.listExecutions(user, automationId) };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("approvals")
  async listApprovals(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.automations.listApprovals(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SETTINGS_MANAGE)
  @Post("approvals/:approvalId/decide")
  async decideApproval(@CurrentUser() user: ServerAuthContext, @Param("approvalId") approvalId: string, @Body() body: any) {
    return { success: true, data: await this.automations.decideApproval(user, approvalId, body) };
  }
}
