import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  AssignTicketInput,
  assignTicketSchema,
  CreateTicketInput,
  createTicketSchema,
  CreateTicketMessageInput,
  createTicketMessageSchema,
  TransitionTicketInput,
  transitionTicketSchema,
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
    @Query("status") status?: string
  ) {
    const data = await this.ticketsService.listTickets(user, { propertyId, status });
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
  @Get(":id")
  async get(@Param("id") id: string, @CurrentUser() user: ServerAuthContext) {
    const data = await this.ticketsService.getTicket(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.COMPLAINT_ASSIGN)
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
}
