import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AddCommentInput,
  addCommentSchema,
  BlockUserInput,
  blockUserSchema,
  CreateFeedPostInput,
  createFeedPostSchema,
  ListFeedPostsInput,
  listFeedPostsSchema,
  ModeratePostInput,
  moderatePostSchema,
  ReactToPostInput,
  reactToPostSchema,
  ReportPostInput,
  reportPostSchema,
  ReviewReportInput,
  reviewReportSchema,
  UpdateBirthdayProfileInput,
  updateBirthdayProfileSchema,
  UpsertFeedSettingsInput,
  upsertFeedSettingsSchema,
} from "@facility360/validation";
import {
  CurrentUser,
  RequirePermissions,
} from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { FeedService } from "./feed.service";

@ApiTags("Community Feed")
@ApiBearerAuth()
@Controller("community/feed")
export class FeedController {
  constructor(private readonly feedService: FeedService) {}

  // ---- Feed settings ----

  @RequirePermissions(PERMISSIONS.FEED_ADMIN)
  @Get("settings")
  async getSettings(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId", ParseUUIDPipe) propertyId: string
  ) {
    const data = await this.feedService.getFeedSettings(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_ADMIN)
  @Post("settings")
  async upsertSettings(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(upsertFeedSettingsSchema)) body: UpsertFeedSettingsInput
  ) {
    const data = await this.feedService.upsertFeedSettings(user, body);
    return { success: true, data };
  }

  // ---- Posts ----

  @RequirePermissions(PERMISSIONS.FEED_READ)
  @Get()
  async list(
    @CurrentUser() user: ServerAuthContext,
    @Query(new ZodValidationPipe(listFeedPostsSchema)) query: ListFeedPostsInput
  ) {
    const data = await this.feedService.listFeed(user, query);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_POST)
  @Post()
  async create(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createFeedPostSchema)) body: CreateFeedPostInput
  ) {
    const data = await this.feedService.createPost(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_READ)
  @Get("birthdays/today")
  async todaysBirthdays(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId", ParseUUIDPipe) propertyId: string
  ) {
    const data = await this.feedService.getTodaysBirthdays(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_READ)
  @Get(":postId")
  async getPost(
    @CurrentUser() user: ServerAuthContext,
    @Param("postId", ParseUUIDPipe) postId: string
  ) {
    const data = await this.feedService.getPost(user, postId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_POST)
  @Delete(":postId")
  async deletePost(
    @CurrentUser() user: ServerAuthContext,
    @Param("postId", ParseUUIDPipe) postId: string
  ) {
    const data = await this.feedService.deletePost(user, postId);
    return { success: true, data };
  }

  // ---- Reactions ----

  @RequirePermissions(PERMISSIONS.FEED_POST)
  @Post(":postId/react")
  async react(
    @CurrentUser() user: ServerAuthContext,
    @Param("postId", ParseUUIDPipe) postId: string,
    @Body(new ZodValidationPipe(reactToPostSchema)) body: ReactToPostInput
  ) {
    const data = await this.feedService.reactToPost(user, postId, body);
    return { success: true, data };
  }

  // ---- Comments ----

  @RequirePermissions(PERMISSIONS.FEED_READ)
  @Get(":postId/comments")
  async listComments(
    @CurrentUser() user: ServerAuthContext,
    @Param("postId", ParseUUIDPipe) postId: string,
    @Query("cursor") cursor?: string,
    @Query("limit") limit?: string
  ) {
    const data = await this.feedService.listComments(user, postId, cursor, limit ? Number(limit) : 20);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_POST)
  @Post(":postId/comments")
  async addComment(
    @CurrentUser() user: ServerAuthContext,
    @Param("postId", ParseUUIDPipe) postId: string,
    @Body(new ZodValidationPipe(addCommentSchema)) body: AddCommentInput
  ) {
    const data = await this.feedService.addComment(user, postId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_POST)
  @Delete("comments/:commentId")
  async deleteComment(
    @CurrentUser() user: ServerAuthContext,
    @Param("commentId", ParseUUIDPipe) commentId: string
  ) {
    const data = await this.feedService.deleteComment(user, commentId);
    return { success: true, data };
  }

  // ---- Reports ----

  @RequirePermissions(PERMISSIONS.FEED_POST)
  @Post(":postId/report")
  async report(
    @CurrentUser() user: ServerAuthContext,
    @Param("postId", ParseUUIDPipe) postId: string,
    @Body(new ZodValidationPipe(reportPostSchema)) body: ReportPostInput
  ) {
    const data = await this.feedService.reportPost(user, postId, body);
    return { success: true, data };
  }

  // ---- Moderation (requires FEED_MODERATE permission) ----

  @RequirePermissions(PERMISSIONS.FEED_MODERATE)
  @Post(":postId/moderate")
  async moderate(
    @CurrentUser() user: ServerAuthContext,
    @Param("postId", ParseUUIDPipe) postId: string,
    @Body(new ZodValidationPipe(moderatePostSchema)) body: ModeratePostInput
  ) {
    const data = await this.feedService.moderatePost(user, postId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_MODERATE)
  @Get("moderation/pending")
  async pendingApprovals(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId", ParseUUIDPipe) propertyId: string
  ) {
    const data = await this.feedService.listPendingApprovals(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_MODERATE)
  @Get("moderation/reports")
  async reports(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId", ParseUUIDPipe) propertyId: string,
    @Query("status") status?: string
  ) {
    const data = await this.feedService.listReports(user, propertyId, status);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_MODERATE)
  @Patch("moderation/reports/:reportId")
  async reviewReport(
    @CurrentUser() user: ServerAuthContext,
    @Param("reportId", ParseUUIDPipe) reportId: string,
    @Body(new ZodValidationPipe(reviewReportSchema)) body: ReviewReportInput
  ) {
    const data = await this.feedService.reviewReport(user, reportId, body);
    return { success: true, data };
  }

  // ---- User blocking ----

  @RequirePermissions(PERMISSIONS.FEED_POST)
  @Post("blocks")
  async blockUser(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(blockUserSchema)) body: BlockUserInput
  ) {
    const data = await this.feedService.blockUser(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FEED_POST)
  @Delete("blocks")
  async unblockUser(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(blockUserSchema)) body: BlockUserInput
  ) {
    const data = await this.feedService.unblockUser(user, body);
    return { success: true, data };
  }

  // ---- Birthday profile ----

  @Get("birthday/profile")
  async getBirthdayProfile(@CurrentUser() user: ServerAuthContext) {
    const data = await this.feedService.getBirthdayProfile(user);
    return { success: true, data };
  }

  @Post("birthday/profile")
  async updateBirthdayProfile(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(updateBirthdayProfileSchema)) body: UpdateBirthdayProfileInput
  ) {
    const data = await this.feedService.updateBirthdayProfile(user, body);
    return { success: true, data };
  }
}
