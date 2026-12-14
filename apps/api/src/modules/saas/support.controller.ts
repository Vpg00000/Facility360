import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreateSupportTicketInput,
  createSupportTicketSchema,
  ReplySupportTicketInput,
  replySupportTicketSchema,
} from "@facility360/validation";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { SaasService } from "./saas.service";

@ApiTags("Tenant Customer Support")
@ApiBearerAuth()
@Controller("support")
export class SupportController {
  constructor(private readonly saasService: SaasService) {}

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Get("tickets")
  async listTickets(@CurrentUser() user: ServerAuthContext) {
    const data = await this.saasService.listSupportTickets(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Post("tickets")
  async createTicket(
    @CurrentUser() user: ServerAuthContext,
    @Body(new ZodValidationPipe(createSupportTicketSchema)) body: CreateSupportTicketInput
  ) {
    const data = await this.saasService.createSupportTicket(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.ORG_PROFILE_READ)
  @Post("tickets/:id/comments")
  async addComment(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(replySupportTicketSchema)) body: ReplySupportTicketInput
  ) {
    const data = await this.saasService.addSupportComment(user, id, body);
    return { success: true, data };
  }
}
