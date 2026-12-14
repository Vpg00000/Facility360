import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateComplaintInput,
  createComplaintSchema,
  UpdateComplaintStatusInput,
  updateComplaintStatusSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { ComplaintsService } from "./complaints.service";

const commentSchema = z.object({ body: z.string().min(1).max(1000) });

@ApiTags("Helpdesk & Complaints")
@ApiBearerAuth()
@Controller("complaints")
export class ComplaintsController {
  constructor(private readonly complaintsService: ComplaintsService) {}

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get()
  async list(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.complaintsService.listComplaints(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_CREATE)
  @Post()
  async create(
    @Body(new ZodValidationPipe(createComplaintSchema)) body: CreateComplaintInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.complaintsService.createComplaint(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Patch(":id/status")
  async transitionStatus(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateComplaintStatusSchema))
    body: UpdateComplaintStatusInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.complaintsService.transitionStatus(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Post(":id/comments")
  async addComment(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(commentSchema)) body: { body: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.complaintsService.addComment(user, id, body.body);
    return { success: true, data };
  }
}
