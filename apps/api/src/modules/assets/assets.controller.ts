import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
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

@ApiTags("Assets & QR Registry")
@ApiBearerAuth()
@Controller("assets")
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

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
  @Post("amcs")
  async amc(@Body(new ZodValidationPipe(assetAmcSchema)) body: AssetAmcInput, @CurrentUser() user: ServerAuthContext) {
    const data = await this.assetsService.createAmc(user, body);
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
  @Post(":id/disposals")
  async disposal(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(assetDisposalSchema)) body: AssetDisposalInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.requestDisposal(user, id, body);
    return { success: true, data };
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
}
