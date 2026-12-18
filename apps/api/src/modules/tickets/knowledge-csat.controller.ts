import { Body, Controller, Get, Param, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateCsatSurveyInput,
  createCsatSurveySchema,
  CreateKnowledgeArticleInput,
  createKnowledgeArticleSchema,
  CreateKnowledgeCategoryInput,
  createKnowledgeCategorySchema,
  CreateKnowledgeFeedbackInput,
  createKnowledgeFeedbackSchema,
  UpdateKnowledgeArticleInput,
  updateKnowledgeArticleSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { KnowledgeCsatService } from "./knowledge-csat.service";

@ApiTags("Helpdesk Knowledge Base & CSAT")
@ApiBearerAuth()
@Controller("tickets")
export class KnowledgeCsatController {
  constructor(private readonly kbCsatService: KnowledgeCsatService) {}

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("kb/categories")
  async listKbCategories(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.kbCsatService.listCategories(user) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("kb/categories")
  async createKbCategory(
    @Body(new ZodValidationPipe(createKnowledgeCategorySchema)) body: CreateKnowledgeCategoryInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.kbCsatService.createCategory(user, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("kb/:id")
  async getKbArticle(@Param("id") id: string, @CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.kbCsatService.getArticle(user, id) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("kb/articles")
  async createKbArticleWorkflow(
    @Body(new ZodValidationPipe(createKnowledgeArticleSchema)) body: CreateKnowledgeArticleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.kbCsatService.createArticle(user, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Patch("kb/:id")
  async updateKbArticle(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(updateKnowledgeArticleSchema)) body: UpdateKnowledgeArticleInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.kbCsatService.updateArticle(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("kb/:id/submit-review")
  async submitKbReview(@Param("id") id: string, @CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.kbCsatService.transitionArticle(user, id, "PENDING_REVIEW") };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("kb/:id/publish")
  async publishKbArticle(@Param("id") id: string, @CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.kbCsatService.transitionArticle(user, id, "PUBLISHED") };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("kb/:id/archive")
  async archiveKbArticle(@Param("id") id: string, @CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.kbCsatService.transitionArticle(user, id, "ARCHIVED") };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Post("kb/:id/feedback")
  async submitKbFeedback(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(createKnowledgeFeedbackSchema)) body: CreateKnowledgeFeedbackInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.kbCsatService.submitFeedback(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("csat/surveys")
  async listSurveys(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.kbCsatService.listSurveys(user) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("csat/surveys")
  async createSurvey(
    @Body(new ZodValidationPipe(createCsatSurveySchema)) body: CreateCsatSurveyInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    return { success: true, data: await this.kbCsatService.createSurvey(user, body) };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("csat/summary")
  async getCsatSummary(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.kbCsatService.getCsatSummary(user) };
  }
}
