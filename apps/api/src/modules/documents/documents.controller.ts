import { Body, Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequireAnyPermission, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { DocumentsService } from "./documents.service";

const DOC_READ_PERMS = [
  PERMISSIONS.DOCUMENTS_VIEW,
  PERMISSIONS.DOCUMENTS_MANAGE,
  PERMISSIONS.STORAGE_ADMIN,
  PERMISSIONS.PROPERTY_DOCS_MANAGE,
  PERMISSIONS.ORG_PROFILE_READ,
] as const;

const DOC_MANAGE_PERMS = [
  PERMISSIONS.DOCUMENTS_MANAGE,
  PERMISSIONS.STORAGE_ADMIN,
  PERMISSIONS.PROPERTY_DOCS_MANAGE,
] as const;

@ApiTags("Enterprise Documents")
@ApiBearerAuth()
@Controller("documents")
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @RequireAnyPermission(...DOC_READ_PERMS)
  @Get("summary")
  async getSummary(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.documents.getDashboardSummary(user) };
  }

  @RequireAnyPermission(...DOC_READ_PERMS)
  @Get("categories")
  async listCategories(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.documents.listCategories(user) };
  }

  @RequireAnyPermission(...DOC_MANAGE_PERMS)
  @Post("categories")
  async createCategory(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.documents.createCategory(user, body) };
  }

  @RequireAnyPermission(...DOC_READ_PERMS)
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

  @RequireAnyPermission(...DOC_MANAGE_PERMS)
  @Post()
  async registerDocument(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.documents.registerDocument(user, body) };
  }

  @RequireAnyPermission(...DOC_MANAGE_PERMS)
  @Post("retention-policies")
  async upsertRetentionPolicy(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.documents.upsertRetentionPolicy(user, body) };
  }

  @RequireAnyPermission(...DOC_READ_PERMS)
  @Get(":id")
  async getDocumentDetail(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.documents.getDocumentDetail(user, id) };
  }

  @RequireAnyPermission(...DOC_MANAGE_PERMS)
  @Post(":id/versions")
  async addVersion(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.addVersion(user, id, body) };
  }

  @RequireAnyPermission(...DOC_MANAGE_PERMS)
  @Post(":id/submit-review")
  async submitForReview(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.submitForReview(user, id, body ?? {}) };
  }

  @RequireAnyPermission(PERMISSIONS.DOCUMENTS_APPROVE, PERMISSIONS.STORAGE_ADMIN)
  @Post(":id/decide")
  async decideApproval(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.decideApproval(user, id, body) };
  }

  @RequireAnyPermission(PERMISSIONS.DOCUMENTS_APPROVE, PERMISSIONS.STORAGE_ADMIN)
  @Post(":id/verify")
  async verifyDocument(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.verifyDocument(user, id, body?.note) };
  }

  @RequireAnyPermission(...DOC_READ_PERMS)
  @Get(":id/download")
  async download(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.documents.getDownloadAccess(user, id) };
  }

  @RequireAnyPermission(PERMISSIONS.DOCUMENTS_LEGAL_HOLD, PERMISSIONS.STORAGE_ADMIN)
  @Post(":id/legal-holds")
  async placeLegalHold(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.documents.placeLegalHold(user, id, body) };
  }

  @RequireAnyPermission(PERMISSIONS.DOCUMENTS_LEGAL_HOLD, PERMISSIONS.STORAGE_ADMIN)
  @Post("legal-holds/:holdId/release")
  async releaseLegalHold(@CurrentUser() user: ServerAuthContext, @Param("holdId") holdId: string) {
    return { success: true, data: await this.documents.releaseLegalHold(user, holdId) };
  }

  @RequireAnyPermission(...DOC_MANAGE_PERMS)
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
