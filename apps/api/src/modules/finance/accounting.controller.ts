import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { AccountingService } from "./accounting.service";

@ApiTags("Finance - Chart of Accounts, Double-Entry Journals, Periods & Trial Balance")
@ApiBearerAuth()
@Controller("finance")
export class AccountingController {
  constructor(private readonly accountingService: AccountingService) {}

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("accounts")
  async listAccounts(@CurrentUser() user: ServerAuthContext) {
    const data = await this.accountingService.listAccounts(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_ACCOUNTS_MANAGE)
  @Post("accounts/seed-defaults")
  async seedDefaults(@CurrentUser() user: ServerAuthContext) {
    const data = await this.accountingService.seedDefaultAccounts(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_ACCOUNTS_MANAGE)
  @Post("accounts")
  async createAccount(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.accountingService.createAccount(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("periods")
  async listPeriods(@CurrentUser() user: ServerAuthContext) {
    const data = await this.accountingService.listPeriods(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_ACCOUNTS_MANAGE)
  @Post("periods")
  async createPeriod(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.accountingService.createPeriod(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_ACCOUNTS_MANAGE)
  @Post("periods/:id/transition")
  async transitionPeriod(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { status: "OPEN" | "LOCKED" | "CLOSED" }
  ) {
    const data = await this.accountingService.transitionPeriod(user, id, body.status);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_JOURNAL_POST)
  @Post("journals")
  async createManualJournal(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.accountingService.createManualJournal(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_JOURNAL_POST)
  @Post("journals/:id/approve")
  async approveAndPostJournal(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const data = await this.accountingService.approveAndPostJournal(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_JOURNAL_POST)
  @Post("journals/:id/reverse")
  async reverseJournal(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { reason: string }
  ) {
    const data = await this.accountingService.reverseJournal(user, id, body.reason);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.FINANCE_VIEW)
  @Get("trial-balance")
  async getTrialBalance(@CurrentUser() user: ServerAuthContext) {
    const data = await this.accountingService.getTrialBalanceAndStatements(user);
    return { success: true, data };
  }
}
