import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { HrmsService } from "./hrms.service";

@ApiTags("HRMS & Lifecycle")
@ApiBearerAuth()
@Controller("hrms")
export class HrmsController {
  constructor(private readonly hrmsService: HrmsService) {}

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("summary")
  async summary(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.hrmsService.getHrSummary(user) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("positions")
  async listPositions(@CurrentUser() user: ServerAuthContext) {
    return { success: true, data: await this.hrmsService.listPositions(user) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("positions")
  async createPosition(
    @CurrentUser() user: ServerAuthContext,
    @Body() body: { code: string; title: string; department: string; grade?: string; headcountLimit?: number }
  ) {
    return { success: true, data: await this.hrmsService.createPosition(user, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Patch("employees/:id/lifecycle")
  async updateLifecycle(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body()
    body: {
      lifecycleStatus?: string;
      managerId?: string | null;
      jobPositionId?: string | null;
      workforceCategory?: string;
      employmentType?: string;
      providerName?: string | null;
    }
  ) {
    return { success: true, data: await this.hrmsService.updateEmployeeLifecycle(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("employees/:id/offboard")
  async offboard(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body() body: { reason: string; separationDate?: string }
  ) {
    return { success: true, data: await this.hrmsService.offboardEmployee(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("deployments")
  async listDeployments(
    @CurrentUser() user: ServerAuthContext,
    @Query("employeeId") employeeId?: string,
    @Query("propertyId") propertyId?: string
  ) {
    return { success: true, data: await this.hrmsService.listDeployments(user, employeeId, propertyId) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("deployments")
  async createDeployment(
    @CurrentUser() user: ServerAuthContext,
    @Body()
    body: {
      employeeId: string;
      propertyId: string;
      department?: string;
      roleLabel?: string;
      startDate: string;
      endDate?: string;
      isPrimary?: boolean;
    }
  ) {
    return { success: true, data: await this.hrmsService.createDeployment(user, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("deployments/:id/end")
  async endDeployment(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.hrmsService.endDeployment(user, id) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("employees/:id/documents")
  async listDocuments(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.hrmsService.listDocuments(user, id) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("employees/:id/documents")
  async createDocument(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body() body: { category: string; title: string; referenceNumber?: string; issueDate?: string; expiryDate?: string; storageKey?: string }
  ) {
    return { success: true, data: await this.hrmsService.createDocument(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Patch("documents/:id/verify")
  async verifyDocument(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body() body: { status: "VERIFIED" | "REJECTED" }
  ) {
    return { success: true, data: await this.hrmsService.verifyDocument(user, id, body.status) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("employees/:id/skills")
  async listSkills(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.hrmsService.listSkills(user, id) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("employees/:id/skills")
  async createSkill(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body() body: { skillName: string; category: string; level?: string; certifiedAt?: string; expiresAt?: string }
  ) {
    return { success: true, data: await this.hrmsService.createSkill(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("employees/:id/trainings")
  async listTrainings(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.hrmsService.listTrainings(user, id) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("employees/:id/trainings")
  async createTraining(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body() body: { programmeName: string; provider?: string; trainingDate: string; durationHours?: number; result?: string; certificateRef?: string }
  ) {
    return { success: true, data: await this.hrmsService.createTraining(user, id, body) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_READ)
  @Get("employees/:id/reviews")
  async listReviews(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.hrmsService.listPerformanceReviews(user, id) };
  }

  @RequirePermissions(PERMISSIONS.WORKFORCE_MANAGE)
  @Post("employees/:id/reviews")
  async createReview(
    @CurrentUser() user: ServerAuthContext,
    @Param("id") id: string,
    @Body() body: { cycleName: string; periodStart: string; periodEnd: string; rating?: number; summary?: string }
  ) {
    return { success: true, data: await this.hrmsService.createPerformanceReview(user, id, body) };
  }

  @Post("reviews/:id/acknowledge")
  async acknowledgeReview(@CurrentUser() user: ServerAuthContext, @Param("id") id: string) {
    return { success: true, data: await this.hrmsService.acknowledgeReview(user, id) };
  }
}
