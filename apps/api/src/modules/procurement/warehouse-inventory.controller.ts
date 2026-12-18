import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { WarehouseInventoryService } from "./warehouse-inventory.service";

@ApiTags("Procurement - Warehouses, Locations, GRN, Reservations, Transfers & Stocktakes")
@ApiBearerAuth()
@Controller("procurement")
export class WarehouseInventoryController {
  constructor(private readonly whService: WarehouseInventoryService) {}

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("warehouses")
  async listWarehouses(@CurrentUser() user: ServerAuthContext) {
    const data = await this.whService.listWarehouses(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("warehouses")
  async createWarehouse(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.whService.createWarehouse(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("locations")
  async listLocations(@CurrentUser() user: ServerAuthContext, @Query("storeId") storeId?: string) {
    const data = await this.whService.listLocations(user, storeId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("locations")
  async createLocation(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.whService.createLocation(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("items/lookup")
  async lookupItem(@CurrentUser() user: ServerAuthContext, @Query("code") code: string) {
    const data = await this.whService.lookupItemByCode(user, code);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("items/:id/conversions")
  async addConversion(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { fromUnit: string; toUnit: string; factor: number; precision?: number }
  ) {
    const data = await this.whService.addUnitConversion(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("purchase-orders/:id/grn")
  async recordDetailedGrn(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: any
  ) {
    const data = await this.whService.recordDetailedGrn(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("grns/:id/inspect")
  async recordQualityInspection(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { inspectionType?: string; result: string; findings?: string }
  ) {
    const data = await this.whService.recordQualityInspection(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("supplier-returns")
  async createSupplierReturn(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.whService.createSupplierReturn(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("reservations")
  async listReservations(@CurrentUser() user: ServerAuthContext) {
    const data = await this.whService.listReservations(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("reservations")
  async reserveStock(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.whService.reserveStock(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("reservations/:id/release")
  async releaseReservation(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.whService.releaseReservation(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("transfers")
  async listTransfers(@CurrentUser() user: ServerAuthContext) {
    const data = await this.whService.listTransfers(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("transfers")
  async createTransfer(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.whService.createTransfer(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("transfers/:id/dispatch")
  async dispatchTransfer(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.whService.dispatchTransfer(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("transfers/:id/receive")
  async receiveTransfer(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.whService.receiveTransfer(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("stocktakes")
  async listStocktakes(@CurrentUser() user: ServerAuthContext) {
    const data = await this.whService.listStocktakes(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("stocktakes")
  async startStocktake(@CurrentUser() user: ServerAuthContext, @Body() body: { storeId: string; auditType?: string }) {
    const data = await this.whService.startStocktake(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("stocktakes/:id/counts")
  async submitStocktakeCounts(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { counts: Array<{ itemId: string; countedQty: number; reason?: string }> }
  ) {
    const data = await this.whService.submitStocktakeCounts(user, id, body.counts);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.STOCK_ADJUST_APPROVE)
  @Post("stocktakes/:id/approve")
  async approveStocktake(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.whService.approveStocktake(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post("asset-acquisitions/register")
  async registerAssetFromProcurement(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.whService.registerAssetFromProcurement(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  @Get("dashboard")
  async getDashboardAndReports(@CurrentUser() user: ServerAuthContext) {
    const data = await this.whService.getDashboardAndReports(user);
    return { success: true, data };
  }
}
