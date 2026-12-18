import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AssetAuditInput,
  AssetCustodyInput,
  AssetDisposalInput,
  AssetMovementInput,
  AssetWarrantyInput,
  AssetAmcInput,
  CalibrationInput,
  CalibrationRecordInput,
  CreateAssetCategoryInput,
  CreateAssetInput,
  LifecycleTransitionInput,
  UpdateAssetInput,
  assetAuditSchema,
  assetCustodySchema,
  assetDisposalSchema,
  assetMovementSchema,
  assetWarrantySchema,
  assetAmcSchema,
  calibrationRecordSchema,
  calibrationSchema,
  createAssetCategorySchema,
  createAssetSchema,
  lifecycleTransitionSchema,
  updateAssetSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { AssetsService } from "./assets.service";
import { AssetsExtendedService } from "./assets-extended.service";

@ApiTags("Assets & QR Registry")
@ApiBearerAuth()
@Controller("assets")
export class AssetsController {
  constructor(
    private readonly assetsService: AssetsService,
    private readonly assetsExt: AssetsExtendedService
  ) {}

  @RequirePermissions(PERMISSIONS.ASSET_READ)
  @Get()
  async list(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("category") category?: string,
    @Query("search") search?: string,
    @Query("status") status?: string,
    @Query("page") page = "1",
    @Query("pageSize") pageSize = "50"
  ) {
    const data = await this.assetsService.listAssets(user, { propertyId, category, search, status, page: Number(page), pageSize: Number(pageSize) });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_READ)
  @Get("dashboard")
  async dashboard(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.assetsService.dashboard(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_READ)
  @Get("categories")
  async categories(@CurrentUser() user: ServerAuthContext) {
    const data = await this.assetsService.listCategories(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post("categories")
  async createCategory(
    @Body(new ZodValidationPipe(createAssetCategorySchema)) body: CreateAssetCategoryInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.createCategory(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post()
  async create(
    @Body(new ZodValidationPipe(createAssetSchema)) body: CreateAssetInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.createAsset(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_READ)
  @Get(":id")
  async detail(@Param("id") id: string, @CurrentUser() user: ServerAuthContext) {
    const data = await this.assetsService.getAsset(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Patch(":id")
  async update(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateAssetSchema)) body: UpdateAssetInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.updateAsset(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/lifecycle")
  async lifecycle(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(lifecycleTransitionSchema)) body: LifecycleTransitionInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.transitionLifecycle(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/custody")
  async custody(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(assetCustodySchema)) body: AssetCustodyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.assignCustody(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/movements")
  async movement(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(assetMovementSchema)) body: AssetMovementInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.requestMovement(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Patch("movements/:movementId/status")
  async updateMovementStatus(
    @Param("movementId") movementId: string,
    @Body(new ZodValidationPipe(z.object({
      action: z.enum(["APPROVE", "REJECT", "START", "RECEIVE", "CANCEL"]),
      reason: z.string().max(2000).optional(),
      actualAt: z.string().datetime().optional(),
    }))) body: { action: "APPROVE" | "REJECT" | "START" | "RECEIVE" | "CANCEL"; reason?: string; actualAt?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.updateMovementStatus(user, movementId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/warranties")
  async warranty(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(assetWarrantySchema)) body: AssetWarrantyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.createWarranty(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/warranty-claims")
  async warrantyClaim(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(z.object({
      warrantyId: z.string().uuid().optional(),
      claimRef: z.string().max(80).optional(),
      issue: z.string().min(3).max(5000),
      workOrderId: z.string().uuid().optional(),
      evidenceKeys: z.array(z.string()).optional(),
    }))) body: { warrantyId?: string; claimRef?: string; issue: string; workOrderId?: string; evidenceKeys?: string[] },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.createWarrantyClaim(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post("amcs")
  async amc(@Body(new ZodValidationPipe(assetAmcSchema)) body: AssetAmcInput, @CurrentUser() user: ServerAuthContext) {
    const data = await this.assetsService.createAmc(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post("amcs/:amcId/visits")
  async amcVisit(
    @Param("amcId") amcId: string,
    @Body(new ZodValidationPipe(z.object({
      assetId: z.string().uuid().optional(),
      workOrderId: z.string().uuid().optional(),
      scheduledAt: z.string().datetime().optional(),
      notes: z.string().max(5000).optional(),
    }))) body: { assetId?: string; workOrderId?: string; scheduledAt?: string; notes?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.createAmcServiceVisit(user, amcId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/calibrations")
  async calibration(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(calibrationSchema)) body: CalibrationInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.createCalibration(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/calibrations/:calibrationId/records")
  async calibrationRecord(
    @Param("id") id: string,
    @Param("calibrationId") calibrationId: string,
    @Body(new ZodValidationPipe(calibrationRecordSchema)) body: CalibrationRecordInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.recordCalibration(user, id, calibrationId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post("audits")
  async audit(@Body(new ZodValidationPipe(assetAuditSchema)) body: AssetAuditInput, @CurrentUser() user: ServerAuthContext) {
    const data = await this.assetsService.createAudit(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Patch("audits/:auditId/items/:assetId")
  async auditItem(
    @Param("auditId") auditId: string,
    @Param("assetId") assetId: string,
    @Body(new ZodValidationPipe(z.object({
      result: z.enum(["PENDING", "VERIFIED", "NOT_FOUND", "LOCATION_MISMATCH", "CUSTODIAN_MISMATCH", "CONDITION_MISMATCH", "IDENTIFIER_MISMATCH", "DUPLICATE_RECORD", "DAMAGED", "RETIRED_BUT_REGISTERED", "OTHER_EXCEPTION"]),
      findings: z.string().max(5000).optional(),
      evidenceKeys: z.array(z.string()).optional(),
      resolution: z.string().max(5000).optional(),
    }))) body: { result: string; findings?: string; evidenceKeys?: string[]; resolution?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.recordAuditItem(user, auditId, assetId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/depreciation")
  async depreciation(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(z.object({
      method: z.enum(["STRAIGHT_LINE", "WRITTEN_DOWN_VALUE", "UNITS_OF_PRODUCTION", "OTHER"]),
      capitalizedCostInr: z.number().nonnegative(),
      residualValueInr: z.number().nonnegative().default(0),
      usefulLifeMonths: z.number().int().positive(),
      startAt: z.string().datetime(),
      ratePercent: z.number().positive().optional(),
      policyVersion: z.string().max(40).optional(),
    }))) body: { method: "STRAIGHT_LINE" | "WRITTEN_DOWN_VALUE" | "UNITS_OF_PRODUCTION" | "OTHER"; capitalizedCostInr: number; residualValueInr: number; usefulLifeMonths: number; startAt: string; ratePercent?: number; policyVersion?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.createDepreciationSchedule(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/disposals")
  async disposal(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(assetDisposalSchema)) body: AssetDisposalInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.requestDisposal(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Patch("disposals/:disposalId/status")
  async updateDisposalStatus(
    @Param("disposalId") disposalId: string,
    @Body(new ZodValidationPipe(z.object({
      action: z.enum(["APPROVE", "REJECT", "START", "CONFIRM", "CANCEL"]),
      reason: z.string().max(2000).optional(),
      actualValueInr: z.number().nonnegative().optional(),
      financeRef: z.string().max(160).optional(),
    }))) body: { action: "APPROVE" | "REJECT" | "START" | "CONFIRM" | "CANCEL"; reason?: string; actualValueInr?: number; financeRef?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.updateDisposalStatus(user, disposalId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_READ)
  @Get("export")
  async exportRegister(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    return { success: true, data: await this.assetsExt.exportAssetRegister(user, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_READ)
  @Get("replacement-proposals")
  async listReplacementProposals(
    @CurrentUser() user: ServerAuthContext,
    @Query("assetId") assetId?: string
  ) {
    return { success: true, data: await this.assetsExt.listReplacementProposals(user, assetId) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_READ)
  @Get("qr/:qrToken")
  async lookupQr(
    @Param("qrToken") qrToken: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.lookupByQr(user, qrToken);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ASSET_READ)
  @Get(":id/label")
  async getLabel(@Param("id") id: string, @CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.assetsExt.getPrintableLabel(user, id) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/identifiers")
  async registerIdentifier(
    @Param("id") id: string,
    @Body() body: { kind: "QR" | "BARCODE" | "RFID" | "NFC"; value: string; readerRef?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.assetsExt.registerIdentifier(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_READ)
  @Get(":id/insurance")
  async listInsurance(@Param("id") id: string, @CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.assetsExt.listInsurance(user, id) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/insurance")
  async addInsurance(
    @Param("id") id: string,
    @Body() body: { provider?: string; policyRef?: string; coverageType?: string; startAt?: string; endAt?: string; insuredValueInr?: number; premiumInr?: number; documentRef?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.assetsExt.addInsurance(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/replacement-proposals")
  async proposeReplacement(
    @Param("id") id: string,
    @Body() body: { reason?: string; proposedDate?: string; estimatedCostInr?: number; budgetRef?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.assetsExt.proposeReplacement(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Patch("replacement-proposals/:proposalId")
  async decideReplacement(
    @Param("proposalId") proposalId: string,
    @Body() body: { status: "APPROVED" | "REJECTED" },
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.assetsExt.decideReplacementProposal(user, proposalId, body.status) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/condition-assessments")
  async recordCondition(
    @Param("id") id: string,
    @Body() body: { condition: "NEW" | "EXCELLENT" | "GOOD" | "FAIR" | "POOR" | "CRITICAL" | "UNUSABLE"; observations?: string; recommendedAction?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.assetsExt.recordConditionAssessment(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post(":id/ownership")
  async recordOwnership(
    @Param("id") id: string,
    @Body() body: { ownerType: "ORGANISATION" | "CLIENT" | "VENDOR" | "EMPLOYEE" | "OTHER"; ownerName?: string; ownerRef?: string; documentRef?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.assetsExt.recordOwnership(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Post("movements/bulk")
  async bulkMovement(
    @Body() body: { assetIds: string[]; toPropertyId: string; toLocation?: string; reason?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.assetsExt.bulkRequestMovement(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ASSET_MANAGE)
  @Patch("warranty-claims/:claimId")
  async decideWarrantyClaim(
    @Param("claimId") claimId: string,
    @Body() body: { status: "APPROVED" | "REJECTED" | "CLOSED"; providerResponse?: string; outcome?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.assetsExt.decideWarrantyClaim(user, claimId, body) };
  }
}
