import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CreateAssetInput, createAssetSchema } from "@facility360/validation";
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
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.assetsService.listAssets(user, propertyId);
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
  @Get("qr/:qrToken")
  async lookupQr(
    @Param("qrToken") qrToken: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.assetsService.lookupByQr(user, qrToken);
    return { success: true, data };
  }
}
