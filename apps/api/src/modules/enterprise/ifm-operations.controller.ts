import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { IfmOperationsService } from "./ifm-operations.service";

@ApiTags("Enterprise IFM - Templates, Contract Scopes, Multi-Site, Service Requests & Control Room")
@ApiBearerAuth()
@Controller("enterprise")
export class IfmOperationsController {
  constructor(private readonly ifmService: IfmOperationsService) {}

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("templates")
  async listTemplates(@CurrentUser() user: ServerAuthContext) {
    const data = await this.ifmService.listTemplates(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_UPDATE)
  @Post("templates/seed-defaults")
  async seedTemplates(@CurrentUser() user: ServerAuthContext) {
    const data = await this.ifmService.seedDefaultTemplates(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_READ)
  @Get("contracts/:contractId/scopes")
  async listContractScopes(
    @CurrentUser() user: ServerAuthContext,
    @Param("contractId", ParseUUIDPipe) contractId: string
  ) {
    const data = await this.ifmService.listContractScopes(user, contractId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("contracts/:contractId/scopes")
  async addContractScope(
    @CurrentUser() user: ServerAuthContext,
    @Param("contractId", ParseUUIDPipe) contractId: string,
    @Body() body: any
  ) {
    const data = await this.ifmService.addContractScope(user, contractId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("sites")
  async listSites(
    @CurrentUser() user: ServerAuthContext,
    @Query("region") region?: string,
    @Query("industryType") industryType?: string
  ) {
    const data = await this.ifmService.listSites(user, { region, industryType });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_UPDATE)
  @Post("sites")
  async createSite(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.ifmService.createSite(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("service-requests")
  async listServiceRequests(@CurrentUser() user: ServerAuthContext) {
    const data = await this.ifmService.listServiceRequests(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Post("service-requests")
  async createServiceRequest(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.ifmService.createServiceRequest(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_APPROVE)
  @Post("service-requests/:id/approve-additional")
  async approveAdditionalWork(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { approved: boolean }
  ) {
    const data = await this.ifmService.approveAdditionalWork(user, id, body.approved);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("control-room")
  async getControlRoom(@CurrentUser() user: ServerAuthContext) {
    const data = await this.ifmService.getControlRoomDashboard(user);
    return { success: true, data };
  }
}
