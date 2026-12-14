import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { OrgStatus } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CurrentUser,
  RequirePermissions,
  RequirePlatformUser,
} from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { ZodValidationPipe } from "../../common/zod-validation.pipe";
import { PlatformService } from "./platform.service";

const updateStatusSchema = z.object({
  status: z.nativeEnum(OrgStatus),
});

@ApiTags("Platform Super Admin")
@ApiBearerAuth()
@RequirePlatformUser()
@Controller("platform")
export class PlatformController {
  constructor(private readonly platformService: PlatformService) {}

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("dashboard")
  async getDashboard() {
    const data = await this.platformService.getDashboard();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("organisations")
  async listOrganisations() {
    const data = await this.platformService.listOrganisations();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_MANAGE)
  @Patch("organisations/:id/status")
  async updateStatus(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateStatusSchema))
    body: { status: OrgStatus },
    @CurrentUser() user: ServerAuthContext
  ) {
    const data = await this.platformService.updateOrganisationStatus(
      id,
      body.status,
      user.userId
    );
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_ORGS_READ)
  @Get("plans")
  async listPlans() {
    const data = await this.platformService.listPlans();
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.PLATFORM_AUDIT_READ)
  @Get("audit-logs")
  async listAuditLogs(@Query("limit") limit?: string) {
    const parsedLimit = limit ? Number(limit) : 50;
    const data = await this.platformService.listRecentAuditLogs(
      Number.isFinite(parsedLimit) ? parsedLimit : 50
    );
    return { success: true, data };
  }
}
