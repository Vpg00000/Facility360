import { Body, Controller, Get, Headers, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ContractsService } from "./contracts.service";
import { SignaturesService } from "./signatures.service";

@ApiTags("Contracts & Digital Signatures")
@ApiBearerAuth()
@Controller("contracts")
export class ContractsController {
  constructor(
    private readonly contracts: ContractsService,
    private readonly signatures: SignaturesService,
  ) {}

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_READ)
  @Get("summary")
  async getSummary(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.contracts.getDashboardSummary(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_READ)
  @Get("clauses")
  async listClauses(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.contracts.listClauses(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("clauses")
  async createClause(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.contracts.createClause(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_READ)
  @Get("templates")
  async listTemplates(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.contracts.listTemplates(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("templates")
  async createTemplate(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.contracts.createTemplate(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Get("signatures/providers")
  async listSignatureProviders(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.signatures.listProviders(user) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("signatures/providers")
  async configureSignatureProvider(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.signatures.configureProvider(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_READ)
  @Get("signatures/requests")
  async listSignatureRequests(@CurrentUser() user: ServerAuthContext, @Query("status") status?: string) {
    return { success: true, data: await this.signatures.listRequests(user, status) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("signatures/requests")
  async createSignatureRequest(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.signatures.createRequest(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("signatures/requests/:requestId/send")
  async sendSignatureRequest(@CurrentUser() user: ServerAuthContext, @Param("requestId") requestId: string) {
    return { success: true, data: await this.signatures.sendRequest(user, requestId) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("signatures/requests/:requestId/remind")
  async resendReminder(@CurrentUser() user: ServerAuthContext, @Param("requestId") requestId: string) {
    return { success: true, data: await this.signatures.resendReminder(user, requestId) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("signatures/requests/:requestId/cancel")
  async cancelSignatureRequest(@CurrentUser() user: ServerAuthContext, @Param("requestId") requestId: string) {
    return { success: true, data: await this.signatures.cancelRequest(user, requestId) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("signatures/webhooks/:provider")
  async handleSignatureWebhook(
    @CurrentUser() user: ServerAuthContext,
    @Param("provider") provider: string,
    @Headers("x-signature-hmac") signatureHeader: string | undefined,
    @Body() body: any,
  ) {
    return {
      success: true,
      data: await this.signatures.handleProviderWebhook(user, provider, signatureHeader, body),
    };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_READ)
  @Get()
  async listContracts(
    @CurrentUser() user: ServerAuthContext,
    @Query("status") status?: string,
    @Query("category") category?: string,
  ) {
    return { success: true, data: await this.contracts.listContracts(user, status, category) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post()
  async createContract(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.contracts.createContract(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_READ)
  @Get(":id")
  async getContractDetail(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.contracts.getContractDetail(user, id) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post(":id/transition")
  async transitionStatus(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.contracts.transitionStatus(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post(":id/amendments")
  async createAmendment(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.contracts.createAmendment(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("amendments/:amendmentId/approve")
  async approveAmendment(@CurrentUser() user: ServerAuthContext, @Param("amendmentId") amendmentId: string) {
    return { success: true, data: await this.contracts.approveAmendment(user, amendmentId) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post(":id/obligations")
  async createObligation(@CurrentUser() user: ServerAuthContext, @Param("id") id: string, @Body() body: any) {
    return { success: true, data: await this.contracts.createObligation(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_CONTRACTS_MANAGE)
  @Post("obligations/:obligationId/complete")
  async completeObligation(
    @CurrentUser() user: ServerAuthContext,
    @Param("obligationId") obligationId: string,
    @Body() body: any,
  ) {
    return { success: true, data: await this.contracts.completeObligation(user, obligationId, body?.evidenceDocumentId) };
  }
}
