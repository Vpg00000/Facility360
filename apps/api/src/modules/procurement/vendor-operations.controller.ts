import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { VendorOperationsService } from "./vendor-operations.service";

@ApiTags("Procurement - Vendor Onboarding, Verification, Banking & Performance")
@ApiBearerAuth()
@Controller("procurement")
export class VendorOperationsController {
  constructor(private readonly vendorService: VendorOperationsService) {}

  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  @Get("vendors/directory")
  async listVendors(
    @CurrentUser() user: ServerAuthContext,
    @Query("category") category?: string,
    @Query("verificationStatus") verificationStatus?: string,
    @Query("search") search?: string
  ) {
    const data = await this.vendorService.listVendors(user, { category, verificationStatus, search });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  @Get("vendors/:id/detail")
  async getVendorDetail(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.vendorService.getVendorDetail(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VENDOR_MANAGE)
  @Post("vendors/register")
  async registerVendor(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.vendorService.registerVendor(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VENDOR_VERIFY)
  @Patch("vendors/:id/verification")
  async transitionVerification(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { status: string; riskClassification?: string; reason?: string }
  ) {
    const data = await this.vendorService.transitionVerification(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VENDOR_MANAGE)
  @Post("vendors/:id/documents")
  async addVendorDocument(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { category: string; title: string; storageKey: string; mimeType: string; expiresAt?: string }
  ) {
    const data = await this.vendorService.addVendorDocument(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VENDOR_VERIFY)
  @Patch("vendors/documents/:docId/verify")
  async verifyVendorDocument(
    @CurrentUser() user: ServerAuthContext,
    @Param("docId", ParseUUIDPipe) docId: string,
    @Body() body: { status: "VERIFIED" | "REJECTED"; rejectionReason?: string }
  ) {
    const data = await this.vendorService.verifyVendorDocument(user, docId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VENDOR_BANK_READ)
  @Get("vendors/:id/bank-accounts")
  async listBankAccounts(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.vendorService.listBankAccounts(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VENDOR_BANK_MANAGE)
  @Post("vendors/:id/bank-accounts")
  async addBankAccount(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: any
  ) {
    const data = await this.vendorService.addBankAccount(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.VENDOR_MANAGE)
  @Post("vendors/:id/evaluations")
  async evaluateVendor(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: any
  ) {
    const data = await this.vendorService.evaluateVendor(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  @Get("vendors/:id/performance")
  async getVendorPerformance(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.vendorService.getVendorPerformance(user, id);
    return { success: true, data };
  }

  // Vendor Self-Service Portal
  @Get("vendor-portal/me")
  async getMyVendorPortalProfile(@CurrentUser() user: ServerAuthContext) {
    const data = await this.vendorService.getMyVendorPortalProfile(user);
    return { success: true, data };
  }

  @Get("vendor-portal/purchase-orders")
  async listMyVendorPurchaseOrders(@CurrentUser() user: ServerAuthContext) {
    const data = await this.vendorService.listMyVendorPurchaseOrders(user);
    return { success: true, data };
  }

  @Post("vendor-portal/purchase-orders/:id/acknowledge")
  async acknowledgePoAsVendor(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.vendorService.acknowledgePurchaseOrderAsVendor(user, id);
    return { success: true, data };
  }
}
