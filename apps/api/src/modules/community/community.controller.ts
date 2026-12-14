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
import { z } from "zod";
import { EventStatus } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateEventInput,
  createEventSchema,
  CreateNoticeInput,
  createNoticeSchema,
  CreatePollInput,
  createPollSchema,
  RegisterEventInput,
  EventPaymentInput,
  registerEventSchema,
  eventPaymentSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { CommunityService } from "./community.service";

const voteSchema = z
  .object({
    optionId: z.string().uuid().optional(),
    optionIds: z.array(z.string().uuid()).max(10).optional(),
  })
  .refine((v) => (v.optionIds?.length ?? 0) > 0 || Boolean(v.optionId), {
    message: "Provide optionId or optionIds",
  });
const eventStatusSchema = z.object({
  status: z.nativeEnum(EventStatus),
  reason: z.string().max(300).optional(),
});

@ApiTags("Notices, Polls & Events")
@ApiBearerAuth()
@Controller("community")
export class CommunityController {
  constructor(private readonly communityService: CommunityService) {}

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("notices")
  async listNotices(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.communityService.listNotices(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Post("notices")
  async createNotice(
    @Body(new ZodValidationPipe(createNoticeSchema)) body: CreateNoticeInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.communityService.createNotice(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("polls")
  async listPolls(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.communityService.listPolls(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Post("polls")
  async createPoll(
    @Body(new ZodValidationPipe(createPollSchema)) body: CreatePollInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.communityService.createPoll(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Post("polls/:id/vote")
  async votePoll(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(voteSchema))
    body: { optionId?: string; optionIds?: string[] },
    @CurrentUser() user: ServerAuthContext
  ) {
    const optionIds = body.optionIds ?? (body.optionId ? [body.optionId] : []);
    const data = await this.communityService.votePoll(user, id, optionIds);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.EVENT_READ)
  @Get("events")
  async listEvents(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.communityService.listEvents(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.EVENT_CREATE)
  @Post("events")
  async createEvent(
    @Body(new ZodValidationPipe(createEventSchema)) body: CreateEventInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.communityService.createEvent(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.EVENT_APPROVE)
  @Patch("events/:id/status")
  async updateEventStatus(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(eventStatusSchema))
    body: { status: EventStatus; reason?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.communityService.updateEventStatus(
      user,
      id,
      body.status,
      body.reason
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.EVENT_REGISTER)
  @Post("events/:id/register")
  async registerEvent(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(registerEventSchema)) body: RegisterEventInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.communityService.registerForEvent(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.EVENT_REGISTER)
  @Post("events/:id/register/payment")
  async recordEventPayment(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(eventPaymentSchema)) body: EventPaymentInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.communityService.recordEventPayment(user, id, body.reference);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.EVENT_REGISTER)
  @Delete("events/:id/register")
  async cancelRegistration(
    @Param("id", new ParseUUIDPipe()) id: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.communityService.cancelEventRegistration(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.EVENT_APPROVE)
  @Post("events/check-in/:qrToken")
  async checkInTicket(
    @Param("qrToken") qrToken: string,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.communityService.checkInEventTicket(user, qrToken);
    return { success: true, data };
  }
}
