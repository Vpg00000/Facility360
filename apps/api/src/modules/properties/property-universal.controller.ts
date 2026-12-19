import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  applyPropertyTemplateSchema,
  ApplyPropertyTemplateInput,
  bulkImportPropertyDataSchema,
  BulkImportPropertyDataInput,
  createCustomPropertyTypeSchema,
  CreateCustomPropertyTypeInput,
  createPropertyTemplateSchema,
  CreatePropertyTemplateInput,
  createSpaceSchema,
  CreateSpaceInput,
  createStructureNodeSchema,
  CreateStructureNodeInput,
  moveStructureNodeSchema,
  MoveStructureNodeInput,
  updateSpaceSchema,
  UpdateSpaceInput,
  updateStructureNodeSchema,
  UpdateStructureNodeInput,
  upsertOnboardingDraftSchema,
  UpsertOnboardingDraftInput,
} from "@facility360/validation";
import { CurrentUser, RequireAnyPermission, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { PropertyUniversalService } from "./property-universal.service";

const PROPERTY_ADMIN_READ_PERMS = [
  PERMISSIONS.PROPERTY_CREATE,
  PERMISSIONS.PROPERTY_UPDATE,
  PERMISSIONS.PROPERTY_STRUCTURE_MANAGE,
  PERMISSIONS.ORG_PROFILE_READ,
] as const;

@ApiTags("Universal Property Architecture")
@ApiBearerAuth()
@Controller("properties/universal")
export class PropertyUniversalController {
  constructor(private readonly propertyUniversalService: PropertyUniversalService) {}

  // ── 1. UNIVERSAL PROPERTY TYPE & SPACE TYPE CATALOGUE ──────────────────────

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get("types")
  async listPropertyTypes(
    @CurrentUser() user: ServerAuthContext,
    @Query("category") category?: string,
    @Query("q") q?: string,
    @Query("includeInactive") includeInactive?: string
  ) {
    const data = await this.propertyUniversalService.listPropertyTypes(user, {
      category,
      q,
      includeInactive: includeInactive === "true",
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post("types")
  async createCustomPropertyType(
    @Body(new ZodValidationPipe(createCustomPropertyTypeSchema)) body: CreateCustomPropertyTypeInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.createCustomPropertyType(user, body);
    return { success: true, data };
  }

  // ── 2. FLEXIBLE PHYSICAL HIERARCHY ENGINE ─────────────────────────────────

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get(":propertyId/hierarchy")
  async getPropertyHierarchy(
    @Param("propertyId") propertyId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.getPropertyHierarchy(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post(":propertyId/structure")
  async createStructureNode(
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(createStructureNodeSchema.omit({ propertyId: true }))) body: Omit<CreateStructureNodeInput, "propertyId">,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.createStructureNode(user, propertyId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post("structure/:nodeId")
  async updateStructureNode(
    @Param("nodeId") nodeId: string,
    @Body(new ZodValidationPipe(updateStructureNodeSchema)) body: UpdateStructureNodeInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.updateStructureNode(user, nodeId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post("structure/:nodeId/move")
  async moveStructureNode(
    @Param("nodeId") nodeId: string,
    @Body(new ZodValidationPipe(moveStructureNodeSchema)) body: MoveStructureNodeInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.moveStructureNode(user, nodeId, body);
    return { success: true, data };
  }

  // ── 3. UNIVERSAL PHYSICAL SPACES ──────────────────────────────────────────

  @RequirePermissions(PERMISSIONS.PROPERTY_READ)
  @Get(":propertyId/spaces")
  async listSpaces(
    @Param("propertyId") propertyId: string,
    @CurrentUser() user: ServerAuthContext,
    @Query("spaceCategory") spaceCategory?: string
  ) {
    const data = await this.propertyUniversalService.listSpaces(user, propertyId, spaceCategory);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post(":propertyId/spaces")
  async createSpace(
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(createSpaceSchema.omit({ propertyId: true }))) body: Omit<CreateSpaceInput, "propertyId">,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.createSpace(user, propertyId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post("spaces/:spaceId")
  async updateSpace(
    @Param("spaceId") spaceId: string,
    @Body(new ZodValidationPipe(updateSpaceSchema)) body: UpdateSpaceInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.updateSpace(user, spaceId, body);
    return { success: true, data };
  }

  // ── 4. PROPERTY TEMPLATES ─────────────────────────────────────────────────

  @RequireAnyPermission(...PROPERTY_ADMIN_READ_PERMS)
  @Get("templates")
  async listTemplates(
    @CurrentUser() user: ServerAuthContext,
    @Query("category") category?: string
  ) {
    const data = await this.propertyUniversalService.listTemplates(user, category);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post("templates")
  async createTemplate(
    @Body(new ZodValidationPipe(createPropertyTemplateSchema)) body: CreatePropertyTemplateInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.createTemplate(user, body);
    return { success: true, data };
  }

  @RequireAnyPermission(...PROPERTY_ADMIN_READ_PERMS)
  @Get(":propertyId/templates/:templateId/preview")
  async previewTemplate(
    @Param("propertyId") propertyId: string,
    @Param("templateId") templateId: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.previewTemplate(user, propertyId, templateId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post(":propertyId/templates/:templateId/apply")
  async applyTemplate(
    @Param("propertyId") propertyId: string,
    @Param("templateId") templateId: string,
    @Body(new ZodValidationPipe(applyPropertyTemplateSchema)) body: ApplyPropertyTemplateInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.applyTemplate(user, propertyId, {
      ...body,
      templateId,
    });
    return { success: true, data };
  }

  // ── 5. PERSISTENT PROPERTY ONBOARDING DRAFTS ──────────────────────────────

  @RequireAnyPermission(...PROPERTY_ADMIN_READ_PERMS)
  @Get("onboarding/drafts")
  async listOnboardingDrafts(@CurrentUser() user: ServerAuthContext) {
    const data = await this.propertyUniversalService.listOnboardingDrafts(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_CREATE)
  @Post("onboarding/drafts")
  async saveOrActivateOnboardingDraft(
    @Body(new ZodValidationPipe(upsertOnboardingDraftSchema)) body: UpsertOnboardingDraftInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.saveOrActivateOnboardingDraft(user, body);
    return { success: true, data };
  }

  // ── 6. CONTROLLED BULK CSV IMPORT ──────────────────────────────────────────

  @RequireAnyPermission(...PROPERTY_ADMIN_READ_PERMS)
  @Get("import/template/:importType")
  async getImportCsvTemplate(
    @Param("importType") importType: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = this.propertyUniversalService.getImportCsvTemplate(importType);
    return { success: true, data };
  }

  @RequireAnyPermission(...PROPERTY_ADMIN_READ_PERMS)
  @Get("import/jobs")
  async listImportJobs(@CurrentUser() user: ServerAuthContext) {
    const data = await this.propertyUniversalService.listImportJobs(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PROPERTY_STRUCTURE_MANAGE)
  @Post("import")
  async runCsvImport(
    @Body(new ZodValidationPipe(bulkImportPropertyDataSchema)) body: BulkImportPropertyDataInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.propertyUniversalService.runCsvImport(user, body);
    return { success: true, data };
  }
}
