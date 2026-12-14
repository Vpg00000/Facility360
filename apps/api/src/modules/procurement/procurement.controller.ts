import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateContractInput,
  createContractSchema,
  CreateInventoryItemInput,
  createInventoryItemSchema,
  CreatePurchaseOrderInput,
  createPurchaseOrderSchema,
  CreateStoreInput,
  createStoreSchema,
  CreateVendorInput,
  createVendorSchema,
  StockIssueInput,
  stockIssueSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { ProcurementService } from "./procurement.service";

@ApiTags("Business Operations ERP - Contracts, Vendors, Procurement & Inventory")
@ApiBearerAuth()
@Controller("procurement")
export class ProcurementController {
  constructor(private readonly procurementService: ProcurementService) {}

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_READ)
  @Get("contracts")
  async listContracts(@CurrentUser() user: ServerAuthContext) {
    const data = await this.procurementService.listContracts(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("contracts")
  async createContract(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createContractSchema)) body: CreateContractInput
  ) {
    const data = await this.procurementService.createContract(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  @Get("vendors")
  async listVendors(@CurrentUser() user: ServerAuthContext) {
    const data = await this.procurementService.listVendors(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VENDOR_MANAGE)
  @Post("vendors")
  async createVendor(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createVendorSchema)) body: CreateVendorInput
  ) {
    const data = await this.procurementService.createVendor(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("stores")
  async listStores(@CurrentUser() user: ServerAuthContext) {
    const data = await this.procurementService.listStores(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("stores")
  async createStore(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createStoreSchema)) body: CreateStoreInput
  ) {
    const data = await this.procurementService.createStore(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("items")
  async listItems(@CurrentUser() user: ServerAuthContext) {
    const data = await this.procurementService.listItems(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("items")
  async createItem(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createInventoryItemSchema)) body: CreateInventoryItemInput
  ) {
    const data = await this.procurementService.createItem(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("stock-balances")
  async listStockBalances(
    @CurrentUser() user: ServerAuthContext,
    @Query("storeId") storeId?: string
  ) {
    const data = await this.procurementService.listStockBalances(user, storeId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  @Get("stock-movements")
  async listStockMovements(@CurrentUser() user: ServerAuthContext) {
    const data = await this.procurementService.listStockMovements(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("stock-issue")
  async issueStock(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(stockIssueSchema)) body: StockIssueInput
  ) {
    const data = await this.procurementService.issueStock(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  @Get("purchase-orders")
  async listPurchaseOrders(@CurrentUser() user: ServerAuthContext) {
    const data = await this.procurementService.listPurchaseOrders(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_MANAGE)
  @Post("purchase-orders")
  async createPurchaseOrder(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createPurchaseOrderSchema)) body: CreatePurchaseOrderInput
  ) {
    const data = await this.procurementService.createPurchaseOrder(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_APPROVE)
  @Post("purchase-orders/:id/approve")
  async approvePurchaseOrder(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.procurementService.approvePurchaseOrder(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Post("purchase-orders/:id/receive")
  async receiveGoods(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { notes?: string }
  ) {
    const data = await this.procurementService.receiveGoods(user, id, body?.notes);
    return { success: true, data };
  }
}
