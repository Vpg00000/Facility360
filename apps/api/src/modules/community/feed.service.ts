import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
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
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

// New models added in the community_feed migration.
// Prisma client types resolve after `prisma generate` runs against the migrated DB.
// Until then we use typed wrappers to keep TS happy while the service logic is correct.
type FeedPostStatusValue = "PENDING_APPROVAL" | "PUBLISHED" | "REJECTED" | "HIDDEN" | "REMOVED";
type ModerationPolicyValue = "PRE_APPROVAL" | "POST_AND_REPORT";

@Injectable()
export class FeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  // ----------------------------------------------------------------
  // Feed Settings (per property)
  // ----------------------------------------------------------------

  async getFeedSettings(ctx: ServerAuthContext, propertyId: string) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const db = tx as any;
            const settings = await db.propertyFeedSettings.findUnique({
        where: { tenantId_propertyId: { tenantId, propertyId } },
      });
      return settings ?? this.defaultSettings(tenantId, propertyId);
    });
  }

  async upsertFeedSettings(ctx: ServerAuthContext, dto: UpsertFeedSettingsInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, dto.propertyId);

    const result = await this.prisma.withTenant(tenantId, (tx) => {
      const db = tx as any;
      return db.propertyFeedSettings.upsert({
        where: { tenantId_propertyId: { tenantId, propertyId: dto.propertyId } },
        update: { ...dto, updatedBy: ctx.userId },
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
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "FEED_SETTINGS_UPDATED",
      entityType: "property_feed_settings",
      entityId: (result as any).id,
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
      const db = tx as any;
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

      if (!settings.allowResidentPosts && !this.isModerator(ctx)) {
        throw new ForbiddenException({
          code: "RESIDENT_POSTS_DISABLED",
          message: "Resident posts are currently disabled for this property.",
        });
      }

      // Determine initial status based on moderation policy
      const isMod = this.isModerator(ctx);
      const isSystemPost = ["BIRTHDAY", "ANNIVERSARY", "SYSTEM_NOTICE"].includes(dto.postType);
      let initialStatus: FeedPostStatusValue = "PUBLISHED";

      if (!isMod && !isSystemPost) {
        if (settings.moderationPolicy === "PRE_APPROVAL") {
          initialStatus = "PENDING_APPROVAL";
        }
      }

      // If event share, verify event belongs to same property
      if (dto.linkedEventId) {
        const ev = await tx.communityEvent.findFirst({
          where: { id: dto.linkedEventId, tenantId, propertyId: dto.propertyId },
        });
        if (!ev) throw new NotFoundException("Linked event not found in this property.");
      }

      const post = await db.communityFeedPost.create({
        data: {
          tenantId,
          propertyId: dto.propertyId,
          buildingId: dto.buildingId ?? null,
          floorId: dto.floorId ?? null,
          authorId: ctx.userId,
          postType: dto.postType as any,
          visibility: dto.visibility as any,
          status: initialStatus,
          content: dto.content ?? null,
          mediaKeys: dto.mediaKeys as any,
          thumbnailKeys: [] as any,
          linkedEventId: dto.linkedEventId ?? null,
          linkedPollId: dto.linkedPollId ?? null,
          allowComments: dto.allowComments && settings.allowComments,
          allowReactions: dto.allowReactions && settings.allowReactions,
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
        metadata: { postType: dto.postType, status: initialStatus },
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
      const db = tx as any;
      // Get IDs of users this viewer has blocked or who have blocked them
      const blocks = await db.communityUserBlock.findMany({
        where: {
          tenantId,
          propertyId: dto.propertyId,
          OR: [{ blockerId: ctx.userId }, { blockedId: ctx.userId }],
        },
        select: { blockerId: true, blockedId: true },
      });
      const hiddenAuthorIds = new Set(
        blocks.flatMap((b: any) => [b.blockerId, b.blockedId]).filter((id: any) => id !== ctx.userId)
      );

      // Determine which statuses this viewer can see
      const isMod = this.isModerator(ctx);
      const allowedStatuses = isMod
        ? dto.status
          ? [dto.status]
          : ["PENDING_APPROVAL", "PUBLISHED"]
        : ["PUBLISHED"];

      const cursorWhere = dto.cursor
        ? { createdAt: { lt: new Date(dto.cursor) } }
        : {};

      const posts = await db.communityFeedPost.findMany({
        where: {
          tenantId,
          propertyId: dto.propertyId,
          deletedAt: null,
          status: { in: allowedStatuses as any[] },
          authorId: hiddenAuthorIds.size > 0 ? { notIn: Array.from(hiddenAuthorIds) } : undefined,
          ...(dto.postType ? { postType: dto.postType as any } : {}),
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
      const db = tx as any;
      const post = await db.communityFeedPost.findFirst({
        where: { id: postId, tenantId, deletedAt: null },
        include: {
          author: { select: { id: true, profile: { select: { fullName: true, avatarKey: true } } } },
          reactions: { where: { userId: ctx.userId }, select: { reaction: true } },
          _count: { select: { comments: true, reactions: true } },
        },
      });
      if (!post) throw new NotFoundException("Post not found.");

      // Increment view count non-blocking
      db.communityFeedPost.update({
        where: { id: postId },
        data: { viewsCount: { increment: 1 } },
      }).catch(() => {});

      return post;
    });
  }

  // ----------------------------------------------------------------
  // Reactions
  // ----------------------------------------------------------------

  async reactToPost(ctx: ServerAuthContext, postId: string, dto: ReactToPostInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const db = tx as any;
      const post = await this.requirePublishedPost(tx, postId, tenantId);
      if (!post.allowReactions) {
        throw new ForbiddenException({ code: "REACTIONS_DISABLED", message: "Reactions are disabled on this post." });
      }

      // Upsert reaction (change reaction type if already reacted)
      const existing = await db.feedPostReaction.findUnique({
        where: { postId_userId: { postId, userId: ctx.userId } },
      });

      if (existing) {
        if (existing.reaction === dto.reaction) {
          // Same reaction — treat as toggle off
          await db.feedPostReaction.delete({ where: { postId_userId: { postId, userId: ctx.userId } } });
          await this.syncReactionSummary(tx, postId);
          return { toggled: "off", reaction: null };
        }
        await db.feedPostReaction.update({
          where: { postId_userId: { postId, userId: ctx.userId } },
          data: { reaction: dto.reaction as any },
        });
      } else {
        await db.feedPostReaction.create({
          data: { tenantId, postId, userId: ctx.userId, reaction: dto.reaction as any },
        });
      }

      await this.syncReactionSummary(tx, postId);
      return { toggled: "on", reaction: dto.reaction };
    });
  }

  private async syncReactionSummary(tx: any, postId: string) {
    const counts = await db.feedPostReaction.groupBy({
      by: ["reaction"],
      where: { postId },
      _count: { reaction: true },
    });
    const summary: Record<string, number> = {};
    for (const row of counts) summary[row.reaction] = row._count.reaction;
    await db.communityFeedPost.update({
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
      const db = tx as any;
      const post = await this.requirePublishedPost(tx, postId, tenantId);
      if (!post.allowComments) {
        throw new ForbiddenException({ code: "COMMENTS_DISABLED", message: "Comments are disabled on this post." });
      }

      if (dto.parentId) {
        const parent = await db.feedPostComment.findFirst({
          where: { id: dto.parentId, postId, isDeleted: false },
        });
        if (!parent) throw new NotFoundException("Parent comment not found.");
        if (parent.parentId) throw new BadRequestException("Only one level of comment nesting is allowed.");
      }

      const comment = await db.feedPostComment.create({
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

      await db.communityFeedPost.update({
        where: { id: postId },
        data: { commentsCount: { increment: 1 } },
      });

      return comment;
    });
  }

  async listComments(ctx: ServerAuthContext, postId: string, cursor?: string, limit = 20) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const db = tx as any;
      await this.requirePublishedPost(tx, postId, tenantId);
      const cursorWhere = cursor ? { createdAt: { gt: new Date(cursor) } } : {};

      const comments = await db.feedPostComment.findMany({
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
      const db = tx as any;
      const comment = await db.feedPostComment.findFirst({
        where: { id: commentId, tenantId },
      });
      if (!comment) throw new NotFoundException("Comment not found.");
      if (comment.authorId !== ctx.userId && !this.isModerator(ctx)) {
        throw new ForbiddenException({ code: "FORBIDDEN", message: "You can only delete your own comments." });
      }

      await db.feedPostComment.update({
        where: { id: commentId },
        data: { isDeleted: true },
      });
      await db.communityFeedPost.update({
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
      const db = tx as any;
      await this.requirePublishedPost(tx, postId, tenantId);

      const existing = await db.feedPostReport.findUnique({
        where: { postId_reporterId: { postId, reporterId: ctx.userId } },
      });
      if (existing) throw new ConflictException("You have already reported this post.");

      const report = await db.feedPostReport.create({
        data: {
          tenantId,
          postId,
          reporterId: ctx.userId,
          reason: dto.reason as any,
          detail: dto.detail ?? null,
        },
      });

      // Check auto-flag threshold
      const settings = await db.propertyFeedSettings.findFirst({
        where: { tenantId },
      });
      const threshold = settings?.autoFlagReportCount ?? 3;
      const totalReports = await db.feedPostReport.count({ where: { postId } });

      if (totalReports >= threshold) {
        const post = await db.communityFeedPost.findUnique({ where: { id: postId } });
        if (post?.status === "PUBLISHED") {
          await db.communityFeedPost.update({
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
        metadata: { reason: dto.reason, totalReports },
      });

      return report;
    });
  }

  // ----------------------------------------------------------------
  // Moderation (requires FEED_MODERATE permission)
  // ----------------------------------------------------------------

  async moderatePost(ctx: ServerAuthContext, postId: string, dto: ModeratePostInput) {
    const tenantId = requireTenantId(ctx);

    const statusMap: Record<string, string> = {
      APPROVE: "PUBLISHED",
      REJECT: "REJECTED",
      HIDE: "HIDDEN",
      REMOVE: "REMOVED",
    };

    return this.prisma.withTenant(tenantId, async (tx) => {
      const db = tx as any;
      const post = await db.communityFeedPost.findFirst({
        where: { id: postId, tenantId, deletedAt: null },
      });
      if (!post) throw new NotFoundException("Post not found.");

      const updateData: any = {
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

      const updated = await db.communityFeedPost.update({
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
      const db = tx as any;
      const report = await db.feedPostReport.findFirst({
        where: { id: reportId, tenantId },
      });
      if (!report) throw new NotFoundException("Report not found.");

      const updated = await db.feedPostReport.update({
        where: { id: reportId },
        data: {
          status: dto.action as any,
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
        metadata: { action: dto.action },
      });

      return updated;
    });
  }

  async listReports(ctx: ServerAuthContext, propertyId: string, status?: string) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) => {
      const db = tx as any;
      return db.feedPostReport.findMany({
        where: {
          tenantId,
          post: { propertyId },
          ...(status ? { status: status as any } : { status: "PENDING" }),
        },
        include: {
          post: {
            select: { id: true, content: true, postType: true, authorId: true },
          },
          reporter: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: "desc" },
      });
    });
  }

  async listPendingApprovals(ctx: ServerAuthContext, propertyId: string) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) => {
      const db = tx as any;
      return db.communityFeedPost.findMany({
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

    return this.prisma.withTenant(tenantId, async (tx) => {
      const db = tx as any;
      const existing = await db.communityUserBlock.findUnique({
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

      await db.communityUserBlock.create({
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
    return this.prisma.withTenant(tenantId, (tx) => {
      const db = tx as any;
      return db.communityUserBlock.deleteMany({
        where: {
          tenantId,
          propertyId: dto.propertyId,
          blockerId: ctx.userId,
          blockedId: dto.blockedUserId,
        },
      });
    });
  }

  // ----------------------------------------------------------------
  // Birthday / anniversary profile
  // ----------------------------------------------------------------

  async updateBirthdayProfile(ctx: ServerAuthContext, dto: UpdateBirthdayProfileInput) {
    const updateData: any = {};

    if (dto.dateOfBirth !== undefined) updateData.dateOfBirth = dto.dateOfBirth ? new Date(dto.dateOfBirth) : null;
    if (dto.anniversaryDate !== undefined) updateData.anniversaryDate = dto.anniversaryDate ? new Date(dto.anniversaryDate) : null;
    if (dto.showBirthdayOnFeed !== undefined) updateData.showBirthdayOnFeed = dto.showBirthdayOnFeed;
    if (dto.showAnniversaryOnFeed !== undefined) updateData.showAnniversaryOnFeed = dto.showAnniversaryOnFeed;
    if (dto.birthdayConsentAccepted) updateData.birthdayConsentAt = new Date();

    const updated = await (this.prisma.client.userProfile as any).upsert({
      where: { userId: ctx.userId },
      update: updateData,
      create: {
        userId: ctx.userId,
        fullName: ctx.email,
        ...updateData,
      },
    });

    await this.auditService.record({
      actorId: ctx.userId,
      action: "BIRTHDAY_PROFILE_UPDATED",
      entityType: "user_profiles",
      entityId: ctx.userId,
      metadata: { showBirthdayOnFeed: dto.showBirthdayOnFeed, consentGiven: dto.birthdayConsentAccepted },
    });

    return updated;
  }

  async getBirthdayProfile(ctx: ServerAuthContext) {
    const profile = await (this.prisma.client.userProfile as any).findUnique({
      where: { userId: ctx.userId },
      select: {
        dateOfBirth: true,
        anniversaryDate: true,
        showBirthdayOnFeed: true,
        showAnniversaryOnFeed: true,
        birthdayConsentAt: true,
      },
    }) as any;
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
      const db = tx as any;
      const post = await db.communityFeedPost.findFirst({
        where: { id: postId, tenantId, deletedAt: null },
      });
      if (!post) throw new NotFoundException("Post not found.");
      if (post.authorId !== ctx.userId && !this.isModerator(ctx)) {
        throw new ForbiddenException({ code: "FORBIDDEN", message: "You can only delete your own posts." });
      }
      await db.communityFeedPost.update({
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

  private isModerator(ctx: ServerAuthContext): boolean {
    return (
      ctx.permissions.includes(PERMISSIONS.FEED_MODERATE) ||
      ctx.permissions.includes(PERMISSIONS.FEED_ADMIN) ||
      ctx.isPlatformUser
    );
  }

  private async requirePublishedPost(tx: any, postId: string, tenantId: string) {
    const post = await (tx as any).communityFeedPost.findFirst({
      where: { id: postId, tenantId, deletedAt: null },
    });
    if (!post) throw new NotFoundException("Post not found.");
    if (post.status === "REMOVED" || post.status === "REJECTED") {
      throw new ForbiddenException({ code: "POST_UNAVAILABLE", message: "This post is no longer available." });
    }
    return post;
  }

  private async getOrCreateSettings(tx: any, tenantId: string, propertyId: string, userId: string) {
    return (
      (await (tx as any).propertyFeedSettings.findUnique({
        where: { tenantId_propertyId: { tenantId, propertyId } },
      })) ??
      this.defaultSettings(tenantId, propertyId)
    );
  }

  private defaultSettings(tenantId: string, propertyId: string) {
    return {
      tenantId,
      propertyId,
      moderationPolicy: "POST_AND_REPORT" as ModerationPolicyValue,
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
