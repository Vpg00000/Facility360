import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequireAnyPermission, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { IndustryOperationsService } from "./industry-operations.service";

const INDUSTRY_READ_PERMS = [
  PERMISSIONS.PROPERTY_UPDATE,
  PERMISSIONS.PROPERTY_STRUCTURE_MANAGE,
  PERMISSIONS.ORG_CONTRACTS_READ,
  PERMISSIONS.WORK_ORDER_READ,
  PERMISSIONS.HOUSEKEEPING_MANAGE,
  PERMISSIONS.ORG_PROFILE_READ,
] as const;

@ApiTags("Enterprise Industry - Hospitality, Healthcare Environmental, Warehouse Docks & Work Permits")
@ApiBearerAuth()
@Controller("enterprise")
export class IndustryOperationsController {
  constructor(private readonly indService: IndustryOperationsService) {}

  @RequireAnyPermission(...INDUSTRY_READ_PERMS)
  @Get("hospitality/rooms")
  async listRooms(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.indService.listHospitalityRooms(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.HOUSEKEEPING_MANAGE)
  @Post("hospitality/rooms")
  async upsertRoom(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.indService.upsertHospitalityRoom(user, body);
    return { success: true, data };
  }

  @RequireAnyPermission(...INDUSTRY_READ_PERMS)
  @Get("environmental-readings")
  async listEnvironmental(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.indService.listEnvironmentalReadings(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post("environmental-readings")
  async recordEnvironmental(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.indService.recordEnvironmentalReading(user, body);
    return { success: true, data };
  }

  @RequireAnyPermission(...INDUSTRY_READ_PERMS)
  @Get("warehouse/docks")
  async listDocks(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.indService.listDockSchedules(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_UPDATE)
  @Post("warehouse/docks")
  async scheduleDock(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.indService.scheduleDock(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_READ)
  @Get("permits")
  async listPermits(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.indService.listWorkPermits(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_MANAGE)
  @Post("permits")
  async requestPermit(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.indService.requestWorkPermit(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.WORK_ORDER_APPROVE)
  @Post("permits/:id/transition")
  async transitionPermit(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { action: "APPROVE" | "ACTIVATE" | "SUSPEND" | "CLOSE" }
  ) {
    const data = await this.indService.transitionWorkPermit(user, id, body.action);
    return { success: true, data };
  }
}
