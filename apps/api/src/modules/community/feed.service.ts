import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@facility360/database";
import {
  AddCommentInput,
  BlockUserInput,
  CreateFeedPostInput,
  ListFeedPostsInput,
  ModeratePostInput,
  ReactToPostInput,
  ReportPostInput,
  ReviewReportInput,
  UpdateBirthdayProfileInput,
  UpsertFeedSettingsInput,
} from "@facility360/validation";
import { PERMISSIONS } from "@facility360/permissions";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import {
  assertPropertyAccess,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";
import { RealtimePublisher } from "../../common/realtime.publisher";

type Tx = Prisma.TransactionClient;
type FeedPost = Prisma.CommunityFeedPostGetPayload<Record<string, never>>;

interface ViewerScope {
  unitIds: string[];
  floorIds: string[];
  buildingIds: string[];
}

const EMPTY_SCOPE: ViewerScope = { unitIds: [], floorIds: [], buildingIds: [] };

@Injectable()
export class FeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly realtime: RealtimePublisher
  ) {}

  // ----------------------------------------------------------------
  // Feed Settings (per property)
  // ----------------------------------------------------------------

  async getFeedSettings(ctx: ServerAuthContext, propertyId: string) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const settings = await tx.propertyFeedSettings.findUnique({
        where: { tenantId_propertyId: { tenantId, propertyId } },
      });
      if (settings) return settings;
      return this.defaultSettings(tenantId, propertyId, await this.propertyCategory(tx, tenantId, propertyId));
    });
  }

  async upsertFeedSettings(ctx: ServerAuthContext, dto: UpsertFeedSettingsInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, dto.propertyId);

    const result = await this.prisma.withTenant(tenantId, (tx) =>
      tx.propertyFeedSettings.upsert({
        where: { tenantId_propertyId: { tenantId, propertyId: dto.propertyId } },
        update: {
          moderationPolicy: dto.moderationPolicy,
          allowResidentPosts: dto.allowResidentPosts,
          allowPhotoPosts: dto.allowPhotoPosts,
          allowVideoPosts: dto.allowVideoPosts,
          allowComments: dto.allowComments,
          allowReactions: dto.allowReactions,
          autoFlagReportCount: dto.autoFlagReportCount,
          maxPostMediaCount: dto.maxPostMediaCount,
          maxVideoMb: dto.maxVideoMb,
          birthdayPostsEnabled: dto.birthdayPostsEnabled,
          anniversaryPostsEnabled: dto.anniversaryPostsEnabled,
          updatedBy: ctx.userId,
        },
        create: {
          tenantId,
          propertyId: dto.propertyId,
          moderationPolicy: dto.moderationPolicy,
          allowResidentPosts: dto.allowResidentPosts,
          allowPhotoPosts: dto.allowPhotoPosts,
          allowVideoPosts: dto.allowVideoPosts,
          allowComments: dto.allowComments,
          allowReactions: dto.allowReactions,
          autoFlagReportCount: dto.autoFlagReportCount,
          maxPostMediaCount: dto.maxPostMediaCount,
          maxVideoMb: dto.maxVideoMb,
          birthdayPostsEnabled: dto.birthdayPostsEnabled,
          anniversaryPostsEnabled: dto.anniversaryPostsEnabled,
          createdBy: ctx.userId,
        },
      })
    );

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "FEED_SETTINGS_UPDATED",
      entityType: "property_feed_settings",
      entityId: result.id,
      metadata: { propertyId: dto.propertyId, moderationPolicy: dto.moderationPolicy },
    });

    return result;
  }

  // ----------------------------------------------------------------
  // Create post
  // ----------------------------------------------------------------

  async createPost(ctx: ServerAuthContext, dto: CreateFeedPostInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, dto.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const settings = await this.getOrCreateSettings(tx, tenantId, dto.propertyId, ctx.userId);

      // Enforce property-level media restrictions
      if (dto.mediaKeys.length > 0) {
        if (!settings.allowPhotoPosts && dto.postType === "PHOTO") {
          throw new ForbiddenException({
            code: "PHOTO_POSTS_DISABLED",
            message: "Photo posts are not enabled for this property.",
          });
        }
        if (!settings.allowVideoPosts && dto.postType === "VIDEO") {
          throw new ForbiddenException({
            code: "VIDEO_POSTS_DISABLED",
            message: "Video posts are not enabled for this property.",
          });
        }
        if (dto.mediaKeys.length > settings.maxPostMediaCount) {
          throw new BadRequestException(
            `Maximum ${settings.maxPostMediaCount} media items allowed per post.`
          );
        }
      }

      if (!settings.allowResidentPosts && !this.isPropertyModerator(ctx, dto.propertyId)) {
        throw new ForbiddenException({
          code: "RESIDENT_POSTS_DISABLED",
          message: "Resident posts are currently disabled for this property.",
        });
      }

      // Resolve and validate the target building/floor against this property
      let buildingId = dto.buildingId ?? null;
      let floorId = dto.floorId ?? null;
      if (floorId) {
        const floor = await tx.floor.findFirst({
          where: { id: floorId, deletedAt: null, building: { propertyId: dto.propertyId, deletedAt: null } },
          select: { id: true, buildingId: true },
        });
        if (!floor) throw new NotFoundException("Floor not found in this property.");
        if (!buildingId) buildingId = floor.buildingId;
      }
      if (buildingId) {
        const building = await tx.building.findFirst({
          where: { id: buildingId, propertyId: dto.propertyId, deletedAt: null },
          select: { id: true },
        });
        if (!building) throw new NotFoundException("Building not found in this property.");
      }

      // Determine initial status based on moderation policy
      const isMod = this.isPropertyModerator(ctx, dto.propertyId);
      const isSystemPost = ["BIRTHDAY", "ANNIVERSARY", "SYSTEM_NOTICE"].includes(dto.postType);
      let initialStatus: "PENDING_APPROVAL" | "PUBLISHED" = "PUBLISHED";

      if (!isMod && !isSystemPost && settings.moderationPolicy === "PRE_APPROVAL") {
        initialStatus = "PENDING_APPROVAL";
      }

      // If event share, verify event belongs to same property
      if (dto.linkedEventId) {
        const ev = await tx.communityEvent.findFirst({
          where: { id: dto.linkedEventId, tenantId, propertyId: dto.propertyId },
        });
        if (!ev) throw new NotFoundException("Linked event not found in this property.");
      }

      // Recipients are only meaningful for PRIVATE posts; exclude the author.
      const recipientIds =
        dto.visibility === "PRIVATE"
          ? Array.from(new Set(dto.recipientIds.filter((id) => id !== ctx.userId)))
          : [];

      const post = await tx.communityFeedPost.create({
        data: {
          tenantId,
          propertyId: dto.propertyId,
          buildingId,
          floorId,
          authorId: ctx.userId,
          postType: dto.postType,
          visibility: dto.visibility,
          status: initialStatus,
          content: dto.content ?? null,
          mediaKeys: dto.mediaKeys,
          linkedEventId: dto.linkedEventId ?? null,
          linkedPollId: dto.linkedPollId ?? null,
          allowComments: dto.allowComments && settings.allowComments,
          allowReactions: dto.allowReactions && settings.allowReactions,
          ...(recipientIds.length > 0
            ? { recipients: { create: recipientIds.map((userId) => ({ tenantId, userId })) } }
            : {}),
        },
        include: {
          author: { include: { profile: true } },
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "FEED_POST_CREATED",
        entityType: "community_feed_posts",
        entityId: post.id,
        metadata: {
          postType: dto.postType,
          status: initialStatus,
          visibility: dto.visibility,
          recipientCount: recipientIds.length,
        },
      });

      return { post, pendingApproval: initialStatus === "PENDING_APPROVAL" };
    });
  }

  // ----------------------------------------------------------------
  // List feed (cursor-based infinite scroll)
  // ----------------------------------------------------------------

  async listFeed(ctx: ServerAuthContext, dto: ListFeedPostsInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, dto.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const scope = await this.viewerScope(tx, tenantId, dto.propertyId, ctx.userId);
      const isMod = this.isPropertyModerator(ctx, dto.propertyId);

      // Users this viewer has blocked or who have blocked them
      const blocks = await tx.communityUserBlock.findMany({
        where: {
          tenantId,
          propertyId: dto.propertyId,
          OR: [{ blockerId: ctx.userId }, { blockedId: ctx.userId }],
        },
        select: { blockerId: true, blockedId: true },
      });
      const hiddenAuthorIds = blocks
        .flatMap((b) => [b.blockerId, b.blockedId])
        .filter((id) => id !== ctx.userId);

      const allowedStatuses: ("PENDING_APPROVAL" | "PUBLISHED" | "REJECTED" | "HIDDEN" | "REMOVED")[] =
        isMod
          ? dto.status
            ? [dto.status]
            : ["PENDING_APPROVAL", "PUBLISHED"]
          : ["PUBLISHED"];

      const cursorWhere = dto.cursor
        ? { createdAt: { lt: new Date(dto.cursor) } }
        : {};

      const posts = await tx.communityFeedPost.findMany({
        where: {
          tenantId,
          propertyId: dto.propertyId,
          deletedAt: null,
          status: { in: allowedStatuses },
          AND: [this.visibilityWhere(ctx, scope, isMod)],
          authorId: hiddenAuthorIds.length > 0 ? { notIn: hiddenAuthorIds } : undefined,
          ...(dto.postType ? { postType: dto.postType } : {}),
          ...cursorWhere,
        },
        include: {
          author: {
            select: {
              id: true,
              profile: { select: { fullName: true, avatarKey: true } },
            },
          },
          reactions: {
            where: { userId: ctx.userId },
            select: { reaction: true },
          },
          _count: { select: { comments: true, reactions: true, reports: true } },
        },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        take: dto.limit + 1,
      });

      const hasMore = posts.length > dto.limit;
      const items = hasMore ? posts.slice(0, dto.limit) : posts;
      const nextCursor = hasMore ? items[items.length - 1].createdAt.toISOString() : null;

      return { items, nextCursor, hasMore };
    });
  }

  async getPost(ctx: ServerAuthContext, postId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const post = await tx.communityFeedPost.findFirst({
        where: { id: postId, tenantId, deletedAt: null },
        include: {
          author: { select: { id: true, profile: { select: { fullName: true, avatarKey: true } } } },
          reactions: { where: { userId: ctx.userId }, select: { reaction: true } },
          recipients: { where: { userId: ctx.userId }, select: { userId: true } },
          _count: { select: { comments: true, reactions: true } },
        },
      });
      if (!post) throw new NotFoundException("Post not found.");

      assertPropertyAccess(ctx, post.propertyId);
      await this.assertCanViewPost(tx, ctx, post);

      // Increment view count non-blocking
      tx.communityFeedPost
        .update({
          where: { id: postId },
          data: { viewsCount: { increment: 1 } },
        })
        .catch(() => {});

      return post;
    });
  }

  // ----------------------------------------------------------------
  // Reactions
  // ----------------------------------------------------------------

  async reactToPost(ctx: ServerAuthContext, postId: string, dto: ReactToPostInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const post = await this.requireVisiblePost(tx, ctx, postId, tenantId);
      if (!post.allowReactions) {
        throw new ForbiddenException({ code: "REACTIONS_DISABLED", message: "Reactions are disabled on this post." });
      }

      // Upsert reaction (change reaction type if already reacted)
      const existing = await tx.feedPostReaction.findUnique({
        where: { postId_userId: { postId, userId: ctx.userId } },
      });

      if (existing) {
        if (existing.reaction === dto.reaction) {
          // Same reaction — treat as toggle off
          await tx.feedPostReaction.delete({ where: { postId_userId: { postId, userId: ctx.userId } } });
          await this.syncReactionSummary(tx, postId);
          return { toggled: "off", reaction: null };
        }
        await tx.feedPostReaction.update({
          where: { postId_userId: { postId, userId: ctx.userId } },
          data: { reaction: dto.reaction },
        });
      } else {
        await tx.feedPostReaction.create({
          data: { tenantId, postId, userId: ctx.userId, reaction: dto.reaction },
        });
      }

      await this.syncReactionSummary(tx, postId);
      return { toggled: "on", reaction: dto.reaction };
    });
  }

  private async syncReactionSummary(tx: Tx, postId: string) {
    const counts = await tx.feedPostReaction.groupBy({
      by: ["reaction"],
      where: { postId },
      _count: { reaction: true },
    });
    const summary: Record<string, number> = {};
    for (const row of counts) summary[row.reaction] = row._count.reaction;
    await tx.communityFeedPost.update({
      where: { id: postId },
      data: { reactionsSummary: summary },
    });
  }

  // ----------------------------------------------------------------
  // Comments
  // ----------------------------------------------------------------

  async addComment(ctx: ServerAuthContext, postId: string, dto: AddCommentInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const post = await this.requireVisiblePost(tx, ctx, postId, tenantId);
      if (!post.allowComments) {
        throw new ForbiddenException({ code: "COMMENTS_DISABLED", message: "Comments are disabled on this post." });
      }

      if (dto.parentId) {
        const parent = await tx.feedPostComment.findFirst({
          where: { id: dto.parentId, postId, isDeleted: false },
        });
        if (!parent) throw new NotFoundException("Parent comment not found.");
        if (parent.parentId) throw new BadRequestException("Only one level of comment nesting is allowed.");
      }

      const comment = await tx.feedPostComment.create({
        data: {
          tenantId,
          postId,
          authorId: ctx.userId,
          content: dto.content,
          parentId: dto.parentId ?? null,
        },
        include: {
          author: { select: { id: true, profile: { select: { fullName: true, avatarKey: true } } } },
        },
      });

      await tx.communityFeedPost.update({
        where: { id: postId },
        data: { commentsCount: { increment: 1 } },
      });

      return comment;
    });
  }

  async listComments(ctx: ServerAuthContext, postId: string, cursor?: string, limit = 20) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      await this.requireVisiblePost(tx, ctx, postId, tenantId);
      const cursorWhere = cursor ? { createdAt: { gt: new Date(cursor) } } : {};

      const comments = await tx.feedPostComment.findMany({
        where: { postId, isDeleted: false, parentId: null, ...cursorWhere },
        include: {
          author: { select: { id: true, profile: { select: { fullName: true, avatarKey: true } } } },
          replies: {
            where: { isDeleted: false },
            include: {
              author: { select: { id: true, profile: { select: { fullName: true, avatarKey: true } } } },
            },
            orderBy: { createdAt: "asc" },
            take: 20,
          },
        },
        orderBy: { createdAt: "asc" },
        take: limit + 1,
      });

      const hasMore = comments.length > limit;
      const items = hasMore ? comments.slice(0, limit) : comments;
      return { items, nextCursor: hasMore ? items[items.length - 1].createdAt.toISOString() : null };
    });
  }

  async deleteComment(ctx: ServerAuthContext, commentId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const comment = await tx.feedPostComment.findFirst({
        where: { id: commentId, tenantId },
        include: { post: { select: { propertyId: true } } },
      });
      if (!comment) throw new NotFoundException("Comment not found.");
      if (
        comment.authorId !== ctx.userId &&
        !this.isPropertyModerator(ctx, comment.post.propertyId)
      ) {
        throw new ForbiddenException({ code: "FORBIDDEN", message: "You can only delete your own comments." });
      }

      await tx.feedPostComment.update({
        where: { id: commentId },
        data: { isDeleted: true },
      });
      await tx.communityFeedPost.update({
        where: { id: comment.postId },
        data: { commentsCount: { decrement: 1 } },
      });
      return { deleted: true };
    });
  }

  // ----------------------------------------------------------------
  // Reports
  // ----------------------------------------------------------------

  async reportPost(ctx: ServerAuthContext, postId: string, dto: ReportPostInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const post = await this.requireVisiblePost(tx, ctx, postId, tenantId);

      const existing = await tx.feedPostReport.findUnique({
        where: { postId_reporterId: { postId, reporterId: ctx.userId } },
      });
      if (existing) throw new ConflictException("You have already reported this post.");

      const report = await tx.feedPostReport.create({
        data: {
          tenantId,
          postId,
          reporterId: ctx.userId,
          reason: dto.reason,
          detail: dto.detail ?? null,
        },
      });

      // Auto-flag threshold comes from the post's own property settings (D13)
      const settings = await tx.propertyFeedSettings.findUnique({
        where: { tenantId_propertyId: { tenantId, propertyId: post.propertyId } },
      });
      const threshold = settings?.autoFlagReportCount ?? 3;
      const totalReports = await tx.feedPostReport.count({ where: { postId } });

      if (totalReports >= threshold) {
        if (post.status === "PUBLISHED") {
          await tx.communityFeedPost.update({
            where: { id: postId },
            data: { status: "HIDDEN" },
          });
        }
      }

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "FEED_POST_REPORTED",
        entityType: "community_feed_posts",
        entityId: postId,
        metadata: { reason: dto.reason, totalReports, propertyId: post.propertyId },
      });

      return report;
    });
  }

  // ----------------------------------------------------------------
  // Moderation (requires FEED_MODERATE permission, scoped to the post's property)
  // ----------------------------------------------------------------

  async moderatePost(ctx: ServerAuthContext, postId: string, dto: ModeratePostInput) {
    const tenantId = requireTenantId(ctx);

    const statusMap: Record<string, "PUBLISHED" | "REJECTED" | "HIDDEN" | "REMOVED"> = {
      APPROVE: "PUBLISHED",
      REJECT: "REJECTED",
      HIDE: "HIDDEN",
      REMOVE: "REMOVED",
    };

    return this.prisma.withTenant(tenantId, async (tx) => {
      const post = await tx.communityFeedPost.findFirst({
        where: { id: postId, tenantId, deletedAt: null },
      });
      if (!post) throw new NotFoundException("Post not found.");

      // D03: moderators may only act on posts inside properties they can access
      assertPropertyAccess(ctx, post.propertyId);
      if (!this.isPropertyModerator(ctx, post.propertyId)) {
        throw new ForbiddenException({
          code: "MODERATION_SCOPE_DENIED",
          message: "You do not have moderation rights for this property.",
        });
      }

      const updateData: Prisma.CommunityFeedPostUpdateInput = {
        moderatedBy: ctx.userId,
        moderatedAt: new Date(),
        moderationNote: dto.note ?? null,
      };

      if (dto.action === "PIN" || dto.action === "UNPIN") {
        updateData.isPinned = dto.action === "PIN";
      } else {
        const newStatus = statusMap[dto.action];
        if (!newStatus) throw new BadRequestException("Invalid moderation action.");
        updateData.status = newStatus;
        if (dto.action === "APPROVE") {
          updateData.approvedBy = ctx.userId;
          updateData.approvedAt = new Date();
        } else if (dto.action === "REJECT") {
          updateData.rejectionReason = dto.note ?? "Policy violation";
        }
      }

      const updated = await tx.communityFeedPost.update({
        where: { id: postId },
        data: updateData,
        include: { author: { select: { id: true, profile: true } } },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: `FEED_POST_${dto.action}`,
        entityType: "community_feed_posts",
        entityId: postId,
        metadata: { action: dto.action, postType: post.postType, authorId: post.authorId },
      });

      return updated;
    });
  }

  async reviewReport(ctx: ServerAuthContext, reportId: string, dto: ReviewReportInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const report = await tx.feedPostReport.findFirst({
        where: { id: reportId, tenantId },
        include: { post: { select: { propertyId: true } } },
      });
      if (!report) throw new NotFoundException("Report not found.");

      assertPropertyAccess(ctx, report.post.propertyId);
      if (!this.isPropertyModerator(ctx, report.post.propertyId)) {
        throw new ForbiddenException({
          code: "MODERATION_SCOPE_DENIED",
          message: "You do not have moderation rights for this property.",
        });
      }

      const updated = await tx.feedPostReport.update({
        where: { id: reportId },
        data: {
          status: dto.action,
          reviewedBy: ctx.userId,
          reviewedAt: new Date(),
          reviewNote: dto.reviewNote ?? null,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "FEED_REPORT_REVIEWED",
        entityType: "feed_post_reports",
        entityId: reportId,
        metadata: { action: dto.action, propertyId: report.post.propertyId },
      });

      return updated;
    });
  }

  async listReports(ctx: ServerAuthContext, propertyId: string, status?: string) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);
    if (!this.isPropertyModerator(ctx, propertyId)) {
      throw new ForbiddenException({
        code: "MODERATION_SCOPE_DENIED",
        message: "You do not have moderation rights for this property.",
      });
    }

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.feedPostReport.findMany({
        where: {
          tenantId,
          post: { propertyId },
          ...(status
            ? { status: status as "PENDING" | "REVIEWED" | "ACTION_TAKEN" | "DISMISSED" }
            : { status: "PENDING" }),
        },
        include: {
          post: {
            select: { id: true, content: true, postType: true, authorId: true },
          },
          reporter: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async listPendingApprovals(ctx: ServerAuthContext, propertyId: string) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);
    if (!this.isPropertyModerator(ctx, propertyId)) {
      throw new ForbiddenException({
        code: "MODERATION_SCOPE_DENIED",
        message: "You do not have moderation rights for this property.",
      });
    }

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityFeedPost.findMany({
        where: { tenantId, propertyId, status: "PENDING_APPROVAL", deletedAt: null },
        include: {
          author: { select: { id: true, profile: { select: { fullName: true } } } },
          _count: { select: { reports: true } },
        },
        orderBy: { createdAt: "asc" },
      })
    );
  }

  // ----------------------------------------------------------------
  // User blocking
  // ----------------------------------------------------------------

  async blockUser(ctx: ServerAuthContext, dto: BlockUserInput) {
    const tenantId = requireTenantId(ctx);
    if (dto.blockedUserId === ctx.userId) throw new BadRequestException("You cannot block yourself.");
    assertPropertyAccess(ctx, dto.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.communityUserBlock.findUnique({
        where: {
          tenantId_propertyId_blockerId_blockedId: {
            tenantId,
            propertyId: dto.propertyId,
            blockerId: ctx.userId,
            blockedId: dto.blockedUserId,
          },
        },
      });
      if (existing) return { blocked: true, alreadyBlocked: true };

      await tx.communityUserBlock.create({
        data: {
          tenantId,
          propertyId: dto.propertyId,
          blockerId: ctx.userId,
          blockedId: dto.blockedUserId,
        },
      });
      return { blocked: true };
    });
  }

  async unblockUser(ctx: ServerAuthContext, dto: BlockUserInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, dto.propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityUserBlock.deleteMany({
        where: {
          tenantId,
          propertyId: dto.propertyId,
          blockerId: ctx.userId,
          blockedId: dto.blockedUserId,
        },
      })
    );
  }

  // ----------------------------------------------------------------
  // Birthday / anniversary profile
  // ----------------------------------------------------------------

  async updateBirthdayProfile(ctx: ServerAuthContext, dto: UpdateBirthdayProfileInput) {
    const dateOfBirth =
      dto.dateOfBirth !== undefined
        ? dto.dateOfBirth
          ? new Date(dto.dateOfBirth)
          : null
        : undefined;
    const anniversaryDate =
      dto.anniversaryDate !== undefined
        ? dto.anniversaryDate
          ? new Date(dto.anniversaryDate)
          : null
        : undefined;
    const birthdayConsentAt = dto.birthdayConsentAccepted ? new Date() : undefined;
    const tenantId = requireTenantId(ctx);

    const updated = await this.prisma.withTenant(tenantId, (tx) =>
      tx.userProfile.upsert({
        where: { userId: ctx.userId },
        update: {
          ...(dateOfBirth !== undefined ? { dateOfBirth } : {}),
          ...(anniversaryDate !== undefined ? { anniversaryDate } : {}),
          ...(dto.showBirthdayOnFeed !== undefined ? { showBirthdayOnFeed: dto.showBirthdayOnFeed } : {}),
          ...(dto.showAnniversaryOnFeed !== undefined ? { showAnniversaryOnFeed: dto.showAnniversaryOnFeed } : {}),
          ...(birthdayConsentAt ? { birthdayConsentAt } : {}),
        },
        create: {
          userId: ctx.userId,
          fullName: ctx.email,
          dateOfBirth: dateOfBirth ?? null,
          anniversaryDate: anniversaryDate ?? null,
          showBirthdayOnFeed: dto.showBirthdayOnFeed ?? true,
          showAnniversaryOnFeed: dto.showAnniversaryOnFeed ?? false,
          birthdayConsentAt: birthdayConsentAt ?? null,
        },
      })
    );

    await this.auditService.record({
      actorId: ctx.userId,
      action: "BIRTHDAY_PROFILE_UPDATED",
      entityType: "user_profiles",
      entityId: ctx.userId,
      metadata: { showBirthdayOnFeed: dto.showBirthdayOnFeed, consentGiven: dto.birthdayConsentAccepted },
    });

    // If the user opted in and today is their birthday (IST), trigger
    // property-wide celebration post + notifications immediately.
    if (
      ctx.activeTenantId &&
      updated.dateOfBirth &&
      updated.showBirthdayOnFeed &&
      updated.birthdayConsentAt
    ) {
      const { month, day } = this.todayPartsIst();
      if (
        updated.dateOfBirth.getUTCMonth() + 1 === month &&
        updated.dateOfBirth.getUTCDate() === day
      ) {
        const tenantId = ctx.activeTenantId;
        await this.prisma.withTenant(tenantId, async (tx) => {
          const propIds = await this.userPropertyIds(tx, tenantId, ctx);
          for (const pid of propIds) {
            await this.syncPropertyBirthdaysTx(tx, tenantId, pid, ctx.userId);
          }
        });
      }
    }

    return updated;
  }

  async getTodaysBirthdays(ctx: ServerAuthContext, propertyId: string) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      this.syncPropertyBirthdaysTx(tx, tenantId, propertyId)
    );
  }

  private todayPartsIst() {
    const dateKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
    }).format(new Date());
    const [y, m, d] = dateKey.split("-").map((v) => Number.parseInt(v, 10));
    const dayStartUtc = new Date(Date.UTC(y, m - 1, d) - 330 * 60 * 1000);
    return { dateKey, year: y, month: m, day: d, dayStartUtc };
  }

  private async userPropertyIds(tx: Tx, tenantId: string, ctx: ServerAuthContext): Promise<string[]> {
    const [occupancies, scopes] = await Promise.all([
      tx.propertyOccupancy.findMany({
        where: { tenantId, userId: ctx.userId, isActive: true, moveOutDate: null },
        select: { propertyId: true },
      }),
      tx.accessScope.findMany({
        where: { tenantId, assignment: { userId: ctx.userId }, scopeType: "PROPERTY" },
        select: { scopeEntityId: true },
      }),
    ]);
    const ids = new Set<string>();
    for (const o of occupancies) ids.add(o.propertyId);
    for (const s of scopes) if (s.scopeEntityId) ids.add(s.scopeEntityId);
    if (ids.size === 0 && ctx.allowedPropertyIds === null) {
      const props = await tx.property.findMany({
        where: { tenantId, deletedAt: null },
        select: { id: true },
        take: 10,
      });
      for (const p of props) ids.add(p.id);
    }
    return Array.from(ids);
  }

  private async syncPropertyBirthdaysTx(
    tx: Tx,
    tenantId: string,
    propertyId: string,
    onlyUserId?: string
  ) {
    const { dateKey, month, day, dayStartUtc } = this.todayPartsIst();
    const settings = await this.getOrCreateSettings(tx, tenantId, propertyId, onlyUserId ?? tenantId);
    if (!settings.birthdayPostsEnabled) {
      return { dateKey, birthdayPostsEnabled: false, celebrants: [] };
    }

    const [occupancies, scopedAssignments, orgMembers] = await Promise.all([
      tx.propertyOccupancy.findMany({
        where: {
          tenantId,
          propertyId,
          isActive: true,
          moveOutDate: null,
        },
        select: {
          userId: true,
          unit: { select: { unitNumber: true } },
        },
      }),
      tx.accessScope.findMany({
        where: {
          tenantId,
          OR: [
            { scopeType: "ORGANISATION" },
            { scopeType: "PROPERTY", scopeEntityId: propertyId },
          ],
        },
        select: { assignment: { select: { userId: true } } },
      }),
      tx.organisationMember.findMany({
        where: { tenantId, status: "ACTIVE" },
        select: { userId: true },
      }),
    ]);

    const activeOrgUserSet = new Set(orgMembers.map((m) => m.userId));
    const unitByUser = new Map<string, string>();
    const propertyMemberIds = new Set<string>();
    for (const occ of occupancies) {
      propertyMemberIds.add(occ.userId);
      if (!unitByUser.has(occ.userId) && occ.unit?.unitNumber) {
        unitByUser.set(occ.userId, occ.unit.unitNumber);
      }
    }
    for (const s of scopedAssignments) {
      if (activeOrgUserSet.has(s.assignment.userId)) {
        propertyMemberIds.add(s.assignment.userId);
      }
    }

    const candidateIds = onlyUserId
      ? propertyMemberIds.has(onlyUserId)
        ? [onlyUserId]
        : []
      : Array.from(propertyMemberIds);

    if (candidateIds.length === 0) {
      return { dateKey, birthdayPostsEnabled: true, celebrants: [] };
    }

    const users = await tx.user.findMany({
      where: {
        id: { in: candidateIds },
        status: "ACTIVE",
        deletedAt: null,
        profile: {
          dateOfBirth: { not: null },
          showBirthdayOnFeed: true,
          birthdayConsentAt: { not: null },
        },
      },
      select: {
        id: true,
        profile: {
          select: {
            fullName: true,
            dateOfBirth: true,
          },
        },
      },
    });

    const celebrants = users.filter((u) => {
      const dob = u.profile?.dateOfBirth;
      return dob && dob.getUTCMonth() + 1 === month && dob.getUTCDate() === day;
    });

    if (celebrants.length === 0) {
      return { dateKey, birthdayPostsEnabled: true, celebrants: [] };
    }

    // Resolve recipient pool (respecting IN_APP & COMMUNITY notification prefs)
    const allRecipientIds = Array.from(propertyMemberIds);
    const [prefs, catPrefs] = await Promise.all([
      tx.notificationPreference.findMany({
        where: { tenantId, userId: { in: allRecipientIds } },
      }),
      tx.notificationCategoryPreference.findMany({
        where: { tenantId, userId: { in: allRecipientIds }, category: "COMMUNITY" },
      }),
    ]);
    const prefByUser = new Map(prefs.map((p) => [p.userId, p]));
    const catByUser = new Map(catPrefs.map((c) => [c.userId, c]));
    const notifyTargets = allRecipientIds.filter((uid) => {
      const c = catByUser.get(uid);
      const p = prefByUser.get(uid);
      return c?.inAppEnabled ?? p?.inAppEnabled ?? true;
    });

    const resultList: Array<{
      userId: string;
      fullName: string;
      unitNumber: string | null;
      feedPostId: string;
    }> = [];

    for (const c of celebrants) {
      const fullName = c.profile?.fullName?.trim() || "Community Member";
      const unitNumber = unitByUser.get(c.id) ?? null;
      const unitSuffix = unitNumber ? ` (Unit ${unitNumber})` : "";

      let post = await tx.communityFeedPost.findFirst({
        where: {
          tenantId,
          propertyId,
          authorId: c.id,
          postType: "BIRTHDAY",
          deletedAt: null,
          createdAt: { gte: dayStartUtc },
        },
        select: { id: true },
      });

      if (!post) {
        post = await tx.communityFeedPost.create({
          data: {
            tenantId,
            propertyId,
            authorId: c.id,
            postType: "BIRTHDAY",
            visibility: "PROPERTY",
            status: "PUBLISHED",
            content: `Happy Birthday, ${fullName}${unitSuffix}! Wishing you a joyful year ahead from your Facility360 community!`,
            allowComments: settings.allowComments,
            allowReactions: settings.allowReactions,
          },
          select: { id: true },
        });
      }

      if (notifyTargets.length > 0) {
        const dedupeKey = `birthday:${propertyId}:${c.id}:${dateKey}`;
        const created = await tx.notification.createMany({
          data: notifyTargets.map((recipientId) => ({
            tenantId,
            userId: recipientId,
            channel: "IN_APP",
            category: "COMMUNITY",
            title: `Today is ${fullName}'s Birthday!`,
            body: `Wish ${fullName}${unitSuffix} a Happy Birthday on the Community Feed.`,
            entityType: "community_feed_posts",
            entityId: post.id,
            dedupeKey,
            deliveryStatus: "DELIVERED",
          })),
          skipDuplicates: true,
        });

        if (created.count > 0) {
          this.realtime.publish({
            type: "notification:new",
            tenantId,
            userIds: notifyTargets,
            payload: {
              title: `Today is ${fullName}'s Birthday!`,
              category: "COMMUNITY",
              propertyId,
              postId: post.id,
            },
          });
        }
      }

      resultList.push({
        userId: c.id,
        fullName,
        unitNumber,
        feedPostId: post.id,
      });
    }

    return { dateKey, birthdayPostsEnabled: true, celebrants: resultList };
  }

  async getBirthdayProfile(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const profile = await this.prisma.withTenant(tenantId, (tx) =>
      tx.userProfile.findUnique({
        where: { userId: ctx.userId },
        select: {
          dateOfBirth: true,
          anniversaryDate: true,
          showBirthdayOnFeed: true,
          showAnniversaryOnFeed: true,
          birthdayConsentAt: true,
        },
      })
    );
    if (profile?.dateOfBirth) {
      return {
        ...profile,
        dateOfBirth: profile.showBirthdayOnFeed ? profile.dateOfBirth : "[private]",
      };
    }
    return profile;
  }

  // ----------------------------------------------------------------
  // Own-post deletion
  // ----------------------------------------------------------------

  async deletePost(ctx: ServerAuthContext, postId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const post = await tx.communityFeedPost.findFirst({
        where: { id: postId, tenantId, deletedAt: null },
      });
      if (!post) throw new NotFoundException("Post not found.");
      if (post.authorId !== ctx.userId && !this.isPropertyModerator(ctx, post.propertyId)) {
        throw new ForbiddenException({ code: "FORBIDDEN", message: "You can only delete your own posts." });
      }
      await tx.communityFeedPost.update({
        where: { id: postId },
        data: { deletedAt: new Date(), status: "REMOVED" },
      });
      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "FEED_POST_DELETED",
        entityType: "community_feed_posts",
        entityId: postId,
        metadata: { authorId: post.authorId },
      });
      return { deleted: true };
    });
  }

  // ----------------------------------------------------------------
  // Internal helpers
  // ----------------------------------------------------------------

  /**
   * Moderation rights are property-scoped: the caller must hold a feed
   * moderation/admin permission AND have access to the target property.
   */
  private isPropertyModerator(ctx: ServerAuthContext, propertyId: string): boolean {
    const hasPermission =
      ctx.permissions.includes(PERMISSIONS.FEED_MODERATE) ||
      ctx.permissions.includes(PERMISSIONS.FEED_ADMIN) ||
      ctx.isPlatformUser;
    if (!hasPermission) return false;
    return (
      ctx.allowedPropertyIds === null || ctx.allowedPropertyIds.includes(propertyId)
    );
  }

  /**
   * Derives the viewer's residential scope inside a property from their
   * active occupancies (unit -> floor -> building).
   */
  private async viewerScope(
    tx: Tx,
    tenantId: string,
    propertyId: string,
    userId: string
  ): Promise<ViewerScope> {
    const occupancies = await tx.propertyOccupancy.findMany({
      where: { tenantId, propertyId, userId, isActive: true, moveOutDate: null },
      select: {
        unit: {
          select: {
            id: true,
            floorId: true,
            floor: { select: { buildingId: true } },
          },
        },
      },
    });
    if (occupancies.length === 0) return EMPTY_SCOPE;
    return {
      unitIds: occupancies.map((o) => o.unit.id),
      floorIds: Array.from(new Set(occupancies.map((o) => o.unit.floorId))),
      buildingIds: Array.from(
        new Set(occupancies.map((o) => o.unit.floor.buildingId))
      ),
    };
  }

  /**
   * Prisma `where` fragment enforcing BUILDING / FLOOR / PRIVATE visibility
   * for feed listings. Property moderators additionally see all BUILDING and
   * FLOOR posts in their property; PRIVATE posts stay author+recipient only.
   */
  private visibilityWhere(
    ctx: ServerAuthContext,
    scope: ViewerScope,
    isMod: boolean
  ): Prisma.CommunityFeedPostWhereInput {
    const clauses: Prisma.CommunityFeedPostWhereInput[] = [
      { visibility: "PROPERTY" },
      {
        visibility: "BUILDING",
        buildingId: { in: scope.buildingIds },
      },
      {
        visibility: "FLOOR",
        floorId: { in: scope.floorIds },
      },
      {
        visibility: "PRIVATE",
        OR: [
          { authorId: ctx.userId },
          { recipients: { some: { userId: ctx.userId } } },
        ],
      },
    ];
    if (isMod) {
      clauses.push({ visibility: { in: ["BUILDING", "FLOOR"] } });
    }
    return { OR: clauses };
  }

  /** Single-post visibility check used by getPost and all interactions. */
  private async canViewPost(
    tx: Tx,
    ctx: ServerAuthContext,
    post: FeedPost & { recipients?: { userId: string }[] }
  ): Promise<boolean> {
    switch (post.visibility) {
      case "PROPERTY":
        return true;
      case "BUILDING": {
        if (this.isPropertyModerator(ctx, post.propertyId)) return true;
        if (!post.buildingId) return false;
        const scope = await this.viewerScope(tx, post.tenantId, post.propertyId, ctx.userId);
        return scope.buildingIds.includes(post.buildingId);
      }
      case "FLOOR": {
        if (this.isPropertyModerator(ctx, post.propertyId)) return true;
        if (!post.floorId) return false;
        const scope = await this.viewerScope(tx, post.tenantId, post.propertyId, ctx.userId);
        return scope.floorIds.includes(post.floorId);
      }
      case "PRIVATE": {
        if (post.authorId === ctx.userId) return true;
        if (post.recipients?.some((r) => r.userId === ctx.userId)) return true;
        return false;
      }
      default:
        return false;
    }
  }

  /**
   * getPost: published posts for ordinary users; moderators may additionally
   * view PENDING_APPROVAL / HIDDEN posts inside their properties for review.
   */
  private async assertCanViewPost(
    tx: Tx,
    ctx: ServerAuthContext,
    post: FeedPost & { recipients?: { userId: string }[] }
  ) {
    const isMod = this.isPropertyModerator(ctx, post.propertyId);
    const statusAllowed =
      post.status === "PUBLISHED" ||
      (isMod && ["PENDING_APPROVAL", "HIDDEN", "REJECTED"].includes(post.status));
    if (!statusAllowed || post.status === "REMOVED") {
      throw new NotFoundException("Post not found.");
    }
    const visible = await this.canViewPost(tx, ctx, post);
    if (!visible) throw new NotFoundException("Post not found.");
  }

  /**
   * Interaction guard: reactions, comments and reports are only allowed on
   * PUBLISHED posts the viewer is actually allowed to see.
   */
  private async requireVisiblePost(
    tx: Tx,
    ctx: ServerAuthContext,
    postId: string,
    tenantId: string
  ): Promise<FeedPost> {
    const post = await tx.communityFeedPost.findFirst({
      where: { id: postId, tenantId, deletedAt: null },
      include: { recipients: { where: { userId: ctx.userId }, select: { userId: true } } },
    });
    if (!post) throw new NotFoundException("Post not found.");
    assertPropertyAccess(ctx, post.propertyId);
    if (post.status !== "PUBLISHED") {
      throw new ForbiddenException({
        code: "POST_UNAVAILABLE",
        message: "This post is not open for interaction.",
      });
    }
    const visible = await this.canViewPost(tx, ctx, post);
    if (!visible) throw new NotFoundException("Post not found.");
    return post;
  }

  private async propertyCategory(tx: Tx, tenantId: string, propertyId: string) {
    const property = await tx.property.findFirst({
      where: { id: propertyId, tenantId },
      select: { category: true },
    });
    return property?.category ?? null;
  }

  private async getOrCreateSettings(tx: Tx, tenantId: string, propertyId: string, _userId: string) {
    const existing = await tx.propertyFeedSettings.findUnique({
      where: { tenantId_propertyId: { tenantId, propertyId } },
    });
    if (existing) return existing;
    return this.defaultSettings(
      tenantId,
      propertyId,
      await this.propertyCategory(tx, tenantId, propertyId)
    );
  }

  /**
   * Defaults follow the property type: residential societies start with
   * PRE_APPROVAL moderation; commercial/other properties use POST_AND_REPORT.
   */
  private defaultSettings(tenantId: string, propertyId: string, category: string | null) {
    return {
      tenantId,
      propertyId,
      moderationPolicy: category === "RESIDENTIAL" ? "PRE_APPROVAL" : "POST_AND_REPORT",
      allowResidentPosts: true,
      allowPhotoPosts: true,
      allowVideoPosts: true,
      allowComments: true,
      allowReactions: true,
      autoFlagReportCount: 3,
      maxPostMediaCount: 10,
      maxVideoMb: 100,
      birthdayPostsEnabled: true,
      anniversaryPostsEnabled: false,
    };
  }
}
