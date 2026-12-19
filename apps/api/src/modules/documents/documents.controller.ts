import { Body, Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { DocumentsService } from "./documents.service";

@ApiTags("Enterprise Documents")
@ApiBearerAuth()
@Controller("documents")
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @RequirePermissions(PERMISSIONS.MEDIA_READ)
  @Get("summary")
  async getSummary(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.documents.getDashboardSummary(user) };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_READ)
  @Get("categories")
  async listCategories(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.documents.listCategories(user) };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @Post("categories")
  async createCategory(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.documents.createCategory(user, body) };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_READ)
  @Get()
  async listDocuments(
    @CurrentUser() user: ServerAuthContext,
    @Query("categoryCode") categoryCode?: string,
    @Query("moduleType") moduleType?: string,
    @Query("entityId") entityId?: string,
    @Query("propertyId") propertyId?: string,
    @Query("status") status?: string,
    @Query("q") q?: string,
    @Query("expiringWithinDays") expiringWithinDays?: string,
  ) {
    const data = await this.documents.listDocuments(user, {
      categoryCode,
      moduleType,
      entityId,
      propertyId,
      status,
      q,
      expiringWithinDays: expiringWithinDays ? Number(expiringWithinDays) : undefined,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @Post()
  async registerDocument(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.documents.registerDocument(user, body) };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @Post("retention-policies")
  async upsertRetentionPolicy(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.documents.upsertRetentionPolicy(user, body) };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_READ)
  @Get(":id")
  async getDocumentDetail(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.documents.getDocumentDetail(user, id) };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @Post(":id/versions")
  async addVersion(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.addVersion(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @Post(":id/submit-review")
  async submitForReview(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.submitForReview(user, id, body ?? {}) };
  }

  @RequirePermissions(PERMISSIONS.STORAGE_ADMIN)
  @Post(":id/decide")
  async decideApproval(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.decideApproval(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.STORAGE_ADMIN)
  @Post(":id/verify")
  async verifyDocument(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.verifyDocument(user, id, body?.note) };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_READ)
  @Get(":id/download")
  async download(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.documents.getDownloadAccess(user, id) };
  }

  @RequirePermissions(PERMISSIONS.STORAGE_ADMIN)
  @Post(":id/legal-holds")
  async placeLegalHold(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.placeLegalHold(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.STORAGE_ADMIN)
  @Post("legal-holds/:holdId/release")
  async releaseLegalHold(@CurrentUser() user: ServerAuthContext, @Param("holdId") holdId: string) {
    return { success: true, data: await this.documents.releaseLegalHold(user, holdId) };
  }

  @RequirePermissions(PERMISSIONS.MEDIA_UPLOAD)
  @Post(":id/archive")
  async archive(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.documents.archiveOrDeleteDocument(user, id, "ARCHIVE") };
  }

  @RequirePermissions(PERMISSIONS.STORAGE_ADMIN)
  @Delete(":id")
  async deleteDocument(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.documents.archiveOrDeleteDocument(user, id, "DELETE") };
  }
}
