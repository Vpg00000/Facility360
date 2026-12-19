import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { requireTenantId } from "../../common/scope.helper";
import { PlatformGovernanceService } from "./platform-governance.service";

@ApiTags("Tenant SaaS Self-Service & Governance")
@ApiBearerAuth()
@Controller("tenant-saas")
export class TenantSaasController {
  constructor(private readonly gov: PlatformGovernanceService) {}

  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_MANAGE)
  @Post("coupons/redeem")
  async redeemCoupon(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    return { success: true, data: await this.gov.redeemCouponForTenant(user, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_READ)
  @Get("usage-metering")
  async getUsageSummary(@CurrentUser() user: ServerAuthContext) {
    const tenantId = requireTenantId(user);
    return { success: true, data: await this.gov.getTenantUsageSummary(tenantId) };
  }

  @RequirePermissions(PERMISSIONS.ORG_SUBSCRIPTION_MANAGE)
  @Post("usage-metering")
  async recordUsage(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const tenantId = requireTenantId(user);
    return { success: true, data: await this.gov.recordUsageEvent(tenantId, body) };
  }

  @RequirePermissions(PERMISSIONS.ORG_AUDIT_READ)
  @Get("support-access-audit")
  async listSupportAccessAudit(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.gov.listMyTenantSupportAccess(user) };
  }

  @Get("feature-flags/:flagKey/evaluate")
  async evaluateFlag(@CurrentUser() user: ServerAuthContext, @Param("flagKey") flagKey: string) {
    const tenantId = requireTenantId(user);
    return { success: true, data: await this.gov.evaluateFeatureFlag(flagKey, tenantId) };
  }
}
