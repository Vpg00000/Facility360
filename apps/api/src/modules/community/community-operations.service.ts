import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertPropertyAccess, propertyScopeWhere, requireTenantId } from "../../common/scope.helper";

@Injectable()
export class CommunityOperationsService {
  constructor(private readonly prisma: PrismaService) {}

  // ============================================================================
  // COMMUNITY PROFILES & REAL DASHBOARD
  // ============================================================================

  async listProfiles(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityProfile.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        orderBy: { name: "asc" },
      })
    );
  }

  async createProfile(
    ctx: ServerAuthContext,
    body: {
      propertyId?: string;
      code: string;
      name: string;
      communityType?: string;
      description?: string;
      timezone?: string;
      rulesText?: string;
      emergencyPhone?: string;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    if (body.propertyId) assertPropertyAccess(ctx, body.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const dup = await tx.communityProfile.findFirst({ where: { tenantId, code: body.code } });
      if (dup) throw new ConflictException(`Community code ${body.code} already exists.`);
      return tx.communityProfile.create({
        data: {
          tenantId,
          propertyId: body.propertyId,
          code: body.code,
          name: body.name,
          communityType: body.communityType ?? "RESIDENTIAL_SOCIETY",
          description: body.description,
          timezone: body.timezone ?? "Asia/Kolkata",
          rulesText: body.rulesText,
          emergencyPhone: body.emergencyPhone,
        },
      });
    });
  }

  async getCommunityDashboard(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    const propFilter = propertyId ? { propertyId } : propertyScopeWhere(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        activeResidents,
        households,
        announcements,
        upcomingEvents,
        openPolls,
        activeAmenities,
        groupsCount,
        openLostFound,
        activeAlerts,
      ] = await Promise.all([
        tx.occupancy.count({ where: { tenantId, ...propFilter, status: "ACTIVE" } }),
        tx.household.count({ where: { tenantId, ...propFilter } }),
        tx.announcementPost.count({ where: { tenantId, ...propFilter } }),
        tx.communityEvent.count({
          where: { tenantId, ...propFilter, status: { in: ["APPROVED", "PUBLISHED"] }, startsAt: { gte: new Date() } },
        }),
        tx.communityPoll.count({ where: { tenantId, ...propFilter, closesAt: { gte: new Date() } } }),
        tx.amenity.count({ where: { tenantId, ...propFilter, isActive: true, operationalStatus: "ACTIVE" } }),
        tx.communityGroup.count({ where: { tenantId, ...propFilter, isActive: true } }),
        tx.communityLostFound.count({ where: { tenantId, ...propFilter, status: "OPEN" } }),
        tx.communityAlert.count({ where: { tenantId, ...propFilter, isActive: true } }),
      ]);

      return {
        activeResidents,
        households,
        announcements,
        upcomingEvents,
        openPolls,
        activeAmenities,
        groupsCount,
        openLostFound,
        activeAlerts,
      };
    });
  }

  // ============================================================================
  // ANNOUNCEMENT ACKNOWLEDGEMENTS & ANONYMOUS POLL RESULTS
  // ============================================================================

  async acknowledgeAnnouncement(ctx: ServerAuthContext, announcementId: string, responseNote?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const post = await tx.announcementPost.findFirst({ where: { id: announcementId, tenantId } });
      if (!post) throw new NotFoundException("Announcement not found.");
      assertPropertyAccess(ctx, post.propertyId);

      return tx.announcementAcknowledgement.upsert({
        where: { tenantId_announcementId_userId: { tenantId, announcementId, userId: ctx.userId } },
        create: { tenantId, announcementId, userId: ctx.userId, responseNote },
        update: { responseNote, acknowledgedAt: new Date() },
      });
    });
  }

  async getAnnouncementAcknowledgements(ctx: ServerAuthContext, announcementId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const post = await tx.announcementPost.findFirst({ where: { id: announcementId, tenantId } });
      if (!post) throw new NotFoundException("Announcement not found.");
      assertPropertyAccess(ctx, post.propertyId);

      const acks = await tx.announcementAcknowledgement.findMany({
        where: { tenantId, announcementId },
        orderBy: { acknowledgedAt: "desc" },
      });
      return { announcementId, acknowledgedCount: acks.length, acknowledgements: acks };
    });
  }

  async getPollResults(ctx: ServerAuthContext, pollId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const poll = await tx.communityPoll.findFirst({
        where: { id: pollId, tenantId },
        include: {
          options: { include: { _count: { select: { votes: true } } } },
        },
      });
      if (!poll) throw new NotFoundException("Poll not found.");
      assertPropertyAccess(ctx, poll.propertyId);

      const totalVotes = poll.options.reduce((s, o) => s + o._count.votes, 0);
      // Never expose voter userIds on anonymous polls!
      return {
        pollId: poll.id,
        question: poll.question,
        isAnonymous: poll.isAnonymous,
        totalVotes,
        options: poll.options.map((o) => ({
          id: o.id,
          label: o.label,
          votes: o._count.votes,
          percentage: totalVotes > 0 ? Number(((o._count.votes / totalVotes) * 100).toFixed(1)) : 0,
        })),
      };
    });
  }

  // ============================================================================
  // GROUPS, COMMITTEE & MEETINGS
  // ============================================================================

  async listGroups(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityGroup.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        include: { _count: { select: { members: true } } },
        orderBy: { name: "asc" },
      })
    );
  }

  async createGroup(
    ctx: ServerAuthContext,
    body: { propertyId: string; name: string; category: string; description?: string; visibility?: string; requiresApproval?: boolean }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityGroup.create({
        data: {
          tenantId,
          propertyId: body.propertyId,
          name: body.name,
          category: body.category,
          description: body.description,
          visibility: body.visibility ?? "PUBLIC",
          requiresApproval: body.requiresApproval ?? false,
          createdById: ctx.userId,
          members: {
            create: { tenantId, userId: ctx.userId, role: "ADMIN", status: "ACTIVE" },
          },
        },
      })
    );
  }

  async joinGroup(ctx: ServerAuthContext, groupId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const group = await tx.communityGroup.findFirst({ where: { id: groupId, tenantId, isActive: true } });
      if (!group) throw new NotFoundException("Community group not found.");
      assertPropertyAccess(ctx, group.propertyId);

      return tx.communityGroupMember.upsert({
        where: { tenantId_groupId_userId: { tenantId, groupId, userId: ctx.userId } },
        create: {
          tenantId,
          groupId,
          userId: ctx.userId,
          role: "MEMBER",
          status: group.requiresApproval ? "PENDING" : "ACTIVE",
        },
        update: { status: group.requiresApproval ? "PENDING" : "ACTIVE" },
      });
    });
  }

  async listCommittee(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityCommitteeMember.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)), isActive: true },
        orderBy: { appointedAt: "desc" },
      })
    );
  }

  async addCommitteeMember(
    ctx: ServerAuthContext,
    body: { propertyId: string; userId: string; position: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityCommitteeMember.create({
        data: { tenantId, propertyId: body.propertyId, userId: body.userId, position: body.position },
      })
    );
  }

  async listMeetings(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityMeeting.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        orderBy: { scheduledAt: "desc" },
      })
    );
  }

  async createMeeting(
    ctx: ServerAuthContext,
    body: { propertyId: string; title: string; meetingType?: string; agenda?: string; venue: string; scheduledAt: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityMeeting.create({
        data: {
          tenantId,
          propertyId: body.propertyId,
          title: body.title,
          meetingType: body.meetingType ?? "COMMITTEE",
          agenda: body.agenda,
          venue: body.venue,
          scheduledAt: new Date(body.scheduledAt),
          createdById: ctx.userId,
        },
      })
    );
  }

  async saveMeetingMinutes(
    ctx: ServerAuthContext,
    meetingId: string,
    body: { minutesText: string; status?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const m = await tx.communityMeeting.findFirst({ where: { id: meetingId, tenantId } });
      if (!m) throw new NotFoundException("Meeting not found.");
      assertPropertyAccess(ctx, m.propertyId);
      return tx.communityMeeting.update({
        where: { id: meetingId },
        data: { minutesText: body.minutesText, status: body.status ?? "COMPLETED" },
      });
    });
  }

  // ============================================================================
  // LOST & FOUND, DIRECTORY, DOCUMENTS, CALENDAR & EMERGENCY ALERTS
  // ============================================================================

  async listLostFound(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityLostFound.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async reportLostFound(
    ctx: ServerAuthContext,
    body: { propertyId: string; reportType: "LOST" | "FOUND"; category: string; title: string; description: string; location: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityLostFound.create({
        data: {
          tenantId,
          propertyId: body.propertyId,
          reportType: body.reportType,
          category: body.category,
          title: body.title,
          description: body.description,
          location: body.location,
          reportedById: ctx.userId,
        },
      })
    );
  }

  async claimOrHandoverLostFound(
    ctx: ServerAuthContext,
    id: string,
    action: "CLAIM" | "HANDOVER"
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const item = await tx.communityLostFound.findFirst({ where: { id, tenantId } });
      if (!item) throw new NotFoundException("Lost & Found item not found.");
      assertPropertyAccess(ctx, item.propertyId);

      if (action === "CLAIM") {
        if (item.status !== "OPEN") throw new BadRequestException("Item is no longer open for claim.");
        return tx.communityLostFound.update({
          where: { id },
          data: { status: "CLAIMED", claimedById: ctx.userId },
        });
      }
      return tx.communityLostFound.update({
        where: { id },
        data: { status: "HANDED_OVER", handedOverAt: new Date() },
      });
    });
  }

  async listDirectory(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    const propFilter = propertyId ? { propertyId } : propertyScopeWhere(ctx);
    // Privacy-first: return only name, unit number, and category — never private phone/email
    return this.prisma.withTenant(tenantId, async (tx) => {
      const occupancies = await tx.occupancy.findMany({
        where: { tenantId, ...propFilter, status: "ACTIVE" },
        include: {
          unit: { select: { unitNumber: true } },
          person: { select: { fullName: true } },
        },
        take: 100,
      });
      return occupancies.map((o) => ({
        id: o.id,
        fullName: o.person?.fullName ?? "Resident",
        unitNumber: o.unit?.unitNumber ?? "—",
        occupancyCategory: o.occupancyCategory,
      }));
    });
  }

  async listDocuments(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityDocument.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async addDocument(
    ctx: ServerAuthContext,
    body: { propertyId: string; category: string; title: string; storageKey: string; mimeType: string; visibility?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityDocument.create({
        data: {
          tenantId,
          propertyId: body.propertyId,
          category: body.category,
          title: body.title,
          storageKey: body.storageKey,
          mimeType: body.mimeType,
          visibility: body.visibility ?? "ALL",
          uploadedById: ctx.userId,
        },
      })
    );
  }

  async getCommunityCalendar(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    const propFilter = propertyId ? { propertyId } : propertyScopeWhere(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [events, meetings, polls] = await Promise.all([
        tx.communityEvent.findMany({
          where: { tenantId, ...propFilter, status: { in: ["APPROVED", "PUBLISHED"] } },
          select: { id: true, title: true, startsAt: true, endsAt: true, location: true, category: true },
        }),
        tx.communityMeeting.findMany({
          where: { tenantId, ...propFilter, status: { not: "CANCELLED" } },
          select: { id: true, title: true, scheduledAt: true, venue: true, meetingType: true },
        }),
        tx.communityPoll.findMany({
          where: { tenantId, ...propFilter, closesAt: { gte: new Date() } },
          select: { id: true, question: true, closesAt: true },
        }),
      ]);

      return {
        items: [
          ...events.map((e) => ({ id: e.id, type: "EVENT", title: e.title, startsAt: e.startsAt, location: e.location })),
          ...meetings.map((m) => ({ id: m.id, type: "MEETING", title: m.title, startsAt: m.scheduledAt, location: m.venue })),
          ...polls.map((p) => ({ id: p.id, type: "POLL_DEADLINE", title: p.question, startsAt: p.closesAt, location: "Online Poll" })),
        ].sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()),
      };
    });
  }

  async listAlerts(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityAlert.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createAlert(
    ctx: ServerAuthContext,
    body: { propertyId: string; alertType: string; severity?: string; title: string; message: string; instructions?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, body.propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.communityAlert.create({
        data: {
          tenantId,
          propertyId: body.propertyId,
          alertType: body.alertType,
          severity: body.severity ?? "WARNING",
          title: body.title,
          message: body.message,
          instructions: body.instructions,
          issuedById: ctx.userId,
        },
      })
    );
  }

  async resolveAlert(ctx: ServerAuthContext, alertId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const alert = await tx.communityAlert.findFirst({ where: { id: alertId, tenantId } });
      if (!alert) throw new NotFoundException("Alert not found.");
      assertPropertyAccess(ctx, alert.propertyId);
      return tx.communityAlert.update({
        where: { id: alertId },
        data: { isActive: false, resolvedAt: new Date() },
      });
    });
  }
}
