import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  ConfirmUploadInput,
  confirmUploadSchema,
  PresignUploadInput,
  presignUploadSchema,
} from "@facility360/validation";
import { PERMISSIONS } from "@facility360/permissions";
import { AllowRestrictedTenant, CurrentUser, RequireAnyPermission, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { StorageService } from "./storage.service";

@ApiTags("Media & Storage")
@ApiBearerAuth()
@Controller("storage")
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @Post("presign")
  async presign(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(presignUploadSchema)) body: PresignUploadInput
  ) {
    const data = await this.storageService.presignUpload(user, body);
    return { success: true, data };
  }

  @AllowRestrictedTenant()
  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @Post("confirm")
  async confirm(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(confirmUploadSchema)) body: ConfirmUploadInput
  ) {
    const data = await this.storageService.confirmUpload(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_READ)
  @Get("media")
  async listMedia(
    @CurrentUser() user: ServerAuthContext,
    @Query("entityType") entityType: string,
    @Query("entityId") entityId?: string
  ) {
    if (!entityType) {
      return { success: false, error: { code: "ENTITY_TYPE_REQUIRED", message: "entityType query param is required" } };
    }
    const data = await this.storageService.listMedia(user, entityType, entityId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_READ)
  @Get("url")
  async getSignedUrl(
    @CurrentUser() user: ServerAuthContext,
    @Query("key") key: string
  ) {
    const data = await this.storageService.getSignedUrl(user, key);
    return { success: true, data };
  }

  @RequireAnyPermission(
    PERMISSIONS.STORAGE_ADMIN,
    PERMISSIONS.ORG_PROFILE_READ,
    PERMISSIONS.ORG_SUBSCRIPTION_READ
  )
  @Get("usage")
  async getUsage(@CurrentUser() user: ServerAuthContext) {
    if (!user.activeTenantId) return { success: true, data: null };
    const data = await this.storageService.getUsage(user.activeTenantId);
    return { success: true, data };
  }

  /**
   * Reconcile recorded usage bytes against live MediaAttachment rows.
   * STORAGE_ADMIN only — used by ops runbooks when quota drift is suspected.
   */
  @RequirePermissions(PERMISSIONS.STORAGE_ADMIN)
  @Get("usage/reconcile")
  async reconcileUsage(@CurrentUser() user: ServerAuthContext) {
    const data = await this.storageService.reconcileUsage(user);
    return { success: true, data };
  }
}
