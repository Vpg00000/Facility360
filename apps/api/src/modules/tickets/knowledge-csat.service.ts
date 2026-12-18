import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  CSATRatingScale,
  KnowledgeArticleStatus,
  KnowledgeVisibility,
  Prisma,
  TicketDomain,
} from "@facility360/database";
import {
  CreateCsatSurveyInput,
  CreateKnowledgeArticleInput,
  CreateKnowledgeCategoryInput,
  CreateKnowledgeFeedbackInput,
  UpdateKnowledgeArticleInput,
} from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class KnowledgeCsatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  // ---------------------------------------------------------------------------
  // Knowledge Categories
  // ---------------------------------------------------------------------------
  async listCategories(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.knowledgeCategory.findMany({
        where: { tenantId, deletedAt: null },
        include: {
          _count: { select: { articles: true } },
        },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      })
    );
  }

  async createCategory(ctx: ServerAuthContext, input: CreateKnowledgeCategoryInput) {
    const tenantId = requireTenantId(ctx);
    const created = await this.prisma.withTenant(tenantId, (tx) =>
      tx.knowledgeCategory.create({
        data: {
          tenantId,
          parentId: input.parentId,
          code: input.code.trim().toUpperCase(),
          name: input.name.trim(),
          description: input.description,
          visibility: (input.visibility as KnowledgeVisibility) ?? "AUTHENTICATED",
          applicableDomains: (input.applicableDomains as TicketDomain[]) ?? ["TENANT_HELPDESK"],
          icon: input.icon,
          sortOrder: input.sortOrder ?? 0,
          createdBy: ctx.userId,
        },
      })
    );

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "KB_CATEGORY_CREATED",
      entityType: "knowledge_categories",
      entityId: created.id,
    });
    return created;
  }

  // ---------------------------------------------------------------------------
  // Knowledge Articles (Full Workflow: DRAFT -> REVIEW -> PUBLISHED -> ARCHIVED)
  // ---------------------------------------------------------------------------
  async getArticle(ctx: ServerAuthContext, id: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const article = await tx.knowledgeArticle.findFirst({
        where: { id, tenantId, deletedAt: null },
        include: {
          category: { select: { id: true, name: true, code: true } },
          author: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
      });
      if (!article) {
        throw new NotFoundException({ code: "KB_ARTICLE_NOT_FOUND", message: "Article not found" });
      }
      await tx.knowledgeArticle.update({
        where: { id },
        data: { viewCount: { increment: 1 } },
      });
      return { ...article, viewCount: article.viewCount + 1 };
    });
  }

  async createArticle(ctx: ServerAuthContext, input: CreateKnowledgeArticleInput) {
    const tenantId = requireTenantId(ctx);
    const created = await this.prisma.withTenant(tenantId, async (tx) => {
      const cat = await tx.knowledgeCategory.findFirst({
        where: { id: input.categoryId, tenantId, deletedAt: null },
      });
      if (!cat) {
        throw new NotFoundException({ code: "KB_CATEGORY_NOT_FOUND", message: "KB category not found" });
      }
      return tx.knowledgeArticle.create({
        data: {
          tenantId,
          categoryId: input.categoryId,
          title: input.title.trim(),
          slug: input.slug.trim().toLowerCase(),
          summary: input.summary,
          body: input.body,
          tags: input.tags ?? [],
          language: input.language ?? "en",
          status: "DRAFT",
          visibility: (input.visibility as KnowledgeVisibility) ?? "AUTHENTICATED",
          applicableDomains: (input.applicableDomains as TicketDomain[]) ?? ["TENANT_HELPDESK"],
          authorId: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "KB_ARTICLE_CREATED",
      entityType: "knowledge_articles",
      entityId: created.id,
    });
    return created;
  }

  async updateArticle(ctx: ServerAuthContext, id: string, input: UpdateKnowledgeArticleInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.knowledgeArticle.findFirst({
        where: { id, tenantId, deletedAt: null },
      });
      if (!existing) {
        throw new NotFoundException({ code: "KB_ARTICLE_NOT_FOUND", message: "Article not found" });
      }
      return tx.knowledgeArticle.update({
        where: { id },
        data: {
          title: input.title?.trim(),
          summary: input.summary,
          body: input.body,
          tags: input.tags,
          visibility: input.visibility as KnowledgeVisibility | undefined,
          version: { increment: 1 },
        },
      });
    });
  }

  async transitionArticle(
    ctx: ServerAuthContext,
    id: string,
    targetStatus: KnowledgeArticleStatus
  ) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.knowledgeArticle.findFirst({
        where: { id, tenantId, deletedAt: null },
      });
      if (!existing) {
        throw new NotFoundException({ code: "KB_ARTICLE_NOT_FOUND", message: "Article not found" });
      }
      const allowed: Record<KnowledgeArticleStatus, KnowledgeArticleStatus[]> = {
        DRAFT: ["PENDING_REVIEW", "APPROVED", "PUBLISHED", "ARCHIVED"],
        PENDING_REVIEW: ["APPROVED", "PUBLISHED", "DRAFT", "ARCHIVED"],
        APPROVED: ["PUBLISHED", "ARCHIVED"],
        PUBLISHED: ["ARCHIVED", "PENDING_REVIEW"],
        ARCHIVED: ["DRAFT"],
      };
      if (!allowed[existing.status]?.includes(targetStatus)) {
        throw new BadRequestException({
          code: "INVALID_KB_TRANSITION",
          message: `Cannot transition KB article from ${existing.status} to ${targetStatus}`,
        });
      }
      return tx.knowledgeArticle.update({
        where: { id },
        data: {
          status: targetStatus,
          ...(targetStatus === "PENDING_REVIEW" ? { reviewerId: ctx.userId, reviewDate: new Date() } : {}),
          ...(targetStatus === "PUBLISHED"
            ? { approvedById: ctx.userId, approvedAt: new Date(), publishedAt: new Date() }
            : {}),
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: `KB_ARTICLE_${targetStatus}`,
      entityType: "knowledge_articles",
      entityId: updated.id,
    });
    return updated;
  }

  async submitFeedback(ctx: ServerAuthContext, articleId: string, input: CreateKnowledgeFeedbackInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const article = await tx.knowledgeArticle.findFirst({
        where: { id: articleId, tenantId, deletedAt: null },
      });
      if (!article) {
        throw new NotFoundException({ code: "KB_ARTICLE_NOT_FOUND", message: "Article not found" });
      }

      const prev = await tx.knowledgeFeedback.findUnique({
        where: { articleId_userId: { articleId, userId: ctx.userId } },
      });

      const feedback = await tx.knowledgeFeedback.upsert({
        where: { articleId_userId: { articleId, userId: ctx.userId } },
        create: {
          tenantId,
          articleId,
          userId: ctx.userId,
          isHelpful: input.isHelpful,
          feedbackText: input.feedbackText,
        },
        update: {
          isHelpful: input.isHelpful,
          feedbackText: input.feedbackText,
        },
      });

      // Keep helpful/notHelpful counters accurate
      if (!prev) {
        await tx.knowledgeArticle.update({
          where: { id: articleId },
          data: input.isHelpful
            ? { helpfulCount: { increment: 1 } }
            : { notHelpfulCount: { increment: 1 } },
        });
      } else if (prev.isHelpful !== input.isHelpful) {
        await tx.knowledgeArticle.update({
          where: { id: articleId },
          data: input.isHelpful
            ? { helpfulCount: { increment: 1 }, notHelpfulCount: { decrement: 1 } }
            : { helpfulCount: { decrement: 1 }, notHelpfulCount: { increment: 1 } },
        });
      }

      return feedback;
    });
  }

  // ---------------------------------------------------------------------------
  // CSAT Surveys & Summary
  // ---------------------------------------------------------------------------
  async listSurveys(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.csatSurvey.findMany({
        where: { tenantId, deletedAt: null },
        include: { _count: { select: { responses: true } } },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createSurvey(ctx: ServerAuthContext, input: CreateCsatSurveyInput) {
    const tenantId = requireTenantId(ctx);
    const survey = await this.prisma.withTenant(tenantId, (tx) =>
      tx.csatSurvey.create({
        data: {
          tenantId,
          name: input.name.trim(),
          ratingScale: (input.ratingScale as CSATRatingScale) ?? "SCALE_1_TO_5",
          questionsJson: input.questionsJson as Prisma.InputJsonValue,
          triggerConditionsJson: input.triggerConditionsJson as Prisma.InputJsonValue,
          reminderPolicyJson: input.reminderPolicyJson as Prisma.InputJsonValue | undefined,
          createdBy: ctx.userId,
        },
      })
    );
    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "CSAT_SURVEY_CREATED",
      entityType: "csat_surveys",
      entityId: survey.id,
    });
    return survey;
  }

  async getCsatSummary(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const responses = await tx.csatResponse.findMany({
        where: { tenantId },
        select: {
          overallRating: true,
          responseQuality: true,
          resolutionQuality: true,
          communication: true,
          timeliness: true,
          submittedAt: true,
        },
        orderBy: { submittedAt: "desc" },
        take: 500,
      });

      const count = responses.length;
      const avg = (vals: Array<number | null>) => {
        const valid = vals.filter((v): v is number => typeof v === "number");
        return valid.length ? Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2)) : 0;
      };

      const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      for (const r of responses) {
        distribution[r.overallRating] = (distribution[r.overallRating] ?? 0) + 1;
      }

      return {
        totalResponses: count,
        avgOverall: avg(responses.map((r) => r.overallRating)),
        avgResponseQuality: avg(responses.map((r) => r.responseQuality)),
        avgResolutionQuality: avg(responses.map((r) => r.resolutionQuality)),
        avgCommunication: avg(responses.map((r) => r.communication)),
        avgTimeliness: avg(responses.map((r) => r.timeliness)),
        distribution,
      };
    });
  }
}
