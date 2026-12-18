import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AssignTicketInput,
  assignTicketSchema,
  CreateTicketApprovalInput,
  createTicketApprovalSchema,
  CreateTicketAttachmentInput,
  createTicketAttachmentSchema,
  CreateTicketInput,
  createTicketSchema,
  CreateTicketMessageInput,
  createTicketMessageSchema,
  CreateTicketRelationInput,
  createTicketRelationSchema,
  TransitionTicketInput,
  transitionTicketSchema,
  UpdateTicketApprovalInput,
  updateTicketApprovalSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { TicketsService } from "./tickets.service";

@ApiTags("Helpdesk Tickets")
@ApiBearerAuth()
@Controller("tickets")
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get()
  async list(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string,
    @Query("status") status?: string,
    @Query("priority") priority?: string,
    @Query("assignedTeamId") assignedTeamId?: string
  ) {
    const data = await this.ticketsService.listTickets(user, {
      propertyId,
      status,
      priority,
      assignedTeamId,
    });
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_CREATE)
  @Post()
  async create(
    @Body(new ZodValidationPipe(createTicketSchema)) body: CreateTicketInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.createTicket(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("analytics")
  async analytics(
    @CurrentUser() user: ServerAuthContext,
    @Query("propertyId") propertyId?: string
  ) {
    const data = await this.ticketsService.getAnalytics(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("categories")
  async listCategories(@CurrentUser() user: ServerAuthContext) {
    const data = await this.ticketsService.listCategories(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("categories")
  async createCategory(
    @Body() body: { code: string; name: string; description?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.createCategory(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_ASSIGN)
  @Get("teams")
  async listTeams(@CurrentUser() user: ServerAuthContext) {
    const data = await this.ticketsService.listTeams(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get("kb")
  async listKb(@CurrentUser() user: ServerAuthContext, @Query("q") q?: string) {
    const data = await this.ticketsService.listKbArticles(user, q);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post("kb")
  async createKb(
    @Body() body: { categoryId: string; title: string; slug: string; summary?: string; body: string; publish?: boolean },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.createKbArticle(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Get(":id")
  async get(@Param("id") id: string, @CurrentUser() user: ServerAuthContext) {
    const data = await this.ticketsService.getTicket(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Patch(":id/status")
  async transition(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(transitionTicketSchema)) body: TransitionTicketInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.transitionTicket(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_ASSIGN)
  @Patch(":id/assign")
  async assign(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(assignTicketSchema)) body: AssignTicketInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.assignTicket(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Post(":id/messages")
  async message(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(createTicketMessageSchema)) body: CreateTicketMessageInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.addMessage(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Post(":id/attachments")
  async attachment(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(createTicketAttachmentSchema)) body: CreateTicketAttachmentInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.addAttachment(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_ASSIGN)
  @Post(":id/approvals")
  async requestApproval(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(createTicketApprovalSchema)) body: CreateTicketApprovalInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.requestApproval(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_APPROVE)
  @Post(":id/approvals/:approvalId/respond")
  async respondApproval(
    @Param("id") id: string,
    @Param("approvalId") approvalId: string,
    @Body(new ZodValidationPipe(updateTicketApprovalSchema)) body: UpdateTicketApprovalInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.respondApproval(user, id, approvalId, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_ASSIGN)
  @Post(":id/relations")
  async addRelation(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(createTicketRelationSchema)) body: CreateTicketRelationInput,
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.addRelation(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_ASSIGN)
  @Post(":id/convert-work-order")
  async convertToWorkOrder(
    @Param("id") id: string,
    @Body() body: { assetId?: string; type?: string; priority?: string; assignedToId?: string; notes?: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.convertToWorkOrder(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_ASSIGN)
  @Post(":id/escalate")
  async escalate(
    @Param("id") id: string,
    @Body() body: { reason: string },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.escalateTicket(user, id, body.reason ?? "Manual escalation");
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_READ)
  @Post(":id/csat")
  async submitCsat(
    @Param("id") id: string,
    @Body()
    body: {
      overallRating: number;
      comments?: string;
      surveyId?: string;
      responseQuality?: number;
      resolutionQuality?: number;
      communication?: number;
      timeliness?: number;
      isAnonymous?: boolean;
    },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.ticketsService.submitCsat(user, id, body);
    return { success: true, data };
  }
}
