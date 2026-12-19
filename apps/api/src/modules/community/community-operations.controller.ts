import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { PERMISSIONS } from "@facility360/permissions";
import { CurrentUser, RequirePermissions } from "../../common/decorators";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { CommunityOperationsService } from "./community-operations.service";

@ApiTags("Community - Profiles, Acknowledgements, Groups, Meetings, Lost & Found, Directory & Alerts")
@ApiBearerAuth()
@Controller("community")
export class CommunityOperationsController {
  constructor(private readonly opsService: CommunityOperationsService) {}

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("profiles")
  async listProfiles(@CurrentUser() user: ServerAuthContext) {
    const data = await this.opsService.listProfiles(user);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Post("profiles")
  async createProfile(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.opsService.createProfile(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("dashboard")
  async getDashboard(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.opsService.getCommunityDashboard(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Post("notices/:id/acknowledge")
  async acknowledgeNotice(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body?: { responseNote?: string }
  ) {
    const data = await this.opsService.acknowledgeAnnouncement(user, id, body?.responseNote);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Get("notices/:id/acknowledgements")
  async getNoticeAcks(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.opsService.getAnnouncementAcknowledgements(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("polls/:id/results")
  async getPollResults(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.opsService.getPollResults(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("groups")
  async listGroups(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.opsService.listGroups(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Post("groups")
  async createGroup(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.opsService.createGroup(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Post("groups/:id/join")
  async joinGroup(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.opsService.joinGroup(user, id);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("committee")
  async listCommittee(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.opsService.listCommittee(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Post("committee")
  async addCommittee(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.opsService.addCommitteeMember(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("meetings")
  async listMeetings(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.opsService.listMeetings(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Post("meetings")
  async createMeeting(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.opsService.createMeeting(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Patch("meetings/:id/minutes")
  async saveMinutes(
    @CurrentUser() user: ServerAuthContext,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { minutesText: string; status?: string }
  ) {
    const data = await this.opsService.saveMeetingMinutes(user, id, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("lost-found")
  async listLostFound(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.opsService.listLostFound(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Post("lost-found")
  async reportLostFound(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.opsService.reportLostFound(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Post("lost-found/:id/claim")
  async claimLostFound(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.opsService.claimOrHandoverLostFound(user, id, "CLAIM");
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Post("lost-found/:id/handover")
  async handoverLostFound(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.opsService.claimOrHandoverLostFound(user, id, "HANDOVER");
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("directory")
  async listDirectory(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.opsService.listDirectory(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("documents")
  async listDocuments(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.opsService.listDocuments(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Post("documents")
  async addDocument(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.opsService.addDocument(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("calendar")
  async getCalendar(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.opsService.getCommunityCalendar(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_READ)
  @Get("alerts")
  async listAlerts(@CurrentUser() user: ServerAuthContext, @Query("propertyId") propertyId?: string) {
    const data = await this.opsService.listAlerts(user, propertyId);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Post("alerts")
  async createAlert(@CurrentUser() user: ServerAuthContext, @Body() body: any) {
    const data = await this.opsService.createAlert(user, body);
    return { success: true, data };
  }

  @RequirePermissions(PERMISSIONS.NOTICE_MANAGE)
  @Post("alerts/:id/resolve")
  async resolveAlert(@CurrentUser() user: ServerAuthContext, @Param("id", ParseUUIDPipe) id: string) {
    const data = await this.opsService.resolveAlert(user, id);
    return { success: true, data };
  }
}
