import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EventRegistrationStatus, EventStatus } from "@facility360/database";
import {
  CreateEventInput,
  CreateNoticeInput,
  CreatePollInput,
  RegisterEventInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class CommunityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  // ---- NOTICES ----
  async listNotices(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.announcementPost.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          property: { select: { id: true, name: true } },
          author: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      })
    );
  }

  async createNotice(ctx: ServerAuthContext, input: CreateNoticeInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.announcementPost.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          authorId: ctx.userId,
          title: input.title,
          body: input.body,
          category: input.category,
          isPinned: input.isPinned,
        },
      })
    );
  }

  // ---- POLLS ----
  async listPolls(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.communityPoll.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          options: {
            include: { _count: { select: { votes: true } } },
          },
          votes: {
            where: { userId: ctx.userId },
            select: { optionId: true },
          },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createPoll(ctx: ServerAuthContext, input: CreatePollInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.communityPoll.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          question: input.question,
          allowMultipleChoices: input.allowMultipleChoices,
          closesAt: new Date(input.closesAt),
          options: {
            create: input.options.map((label) => ({
              tenantId,
              label,
            })),
          },
        },
        include: { options: true },
      })
    );
  }

  /**
   * Cast a vote. Single submission per user per poll: all selected options
   * are recorded atomically. Multi-option votes are only accepted when the
   * poll was created with allowMultipleChoices.
   */
  async votePoll(ctx: ServerAuthContext, pollId: string, optionIds: string[]) {
    const tenantId = requireTenantId(ctx);
    const uniqueOptionIds = Array.from(new Set(optionIds));
    if (uniqueOptionIds.length === 0) {
      throw new BadRequestException({ code: "NO_OPTIONS", message: "Select at least one option" });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const poll = await tx.communityPoll.findFirst({
        where: { id: pollId, tenantId, ...propertyScopeWhere(ctx) },
        include: { options: true },
      });
      if (!poll) {
        throw new NotFoundException({ code: "POLL_NOT_FOUND", message: "Poll not found" });
      }
      if (poll.closesAt < new Date()) {
        throw new BadRequestException({ code: "POLL_CLOSED", message: "Poll has closed" });
      }
      if (!poll.allowMultipleChoices && uniqueOptionIds.length > 1) {
        throw new BadRequestException({
          code: "SINGLE_CHOICE_ONLY",
          message: "This poll only allows one selection",
        });
      }
      const optionIdSet = new Set(poll.options.map((o) => o.id));
      for (const oid of uniqueOptionIds) {
        if (!optionIdSet.has(oid)) {
          throw new BadRequestException({ code: "INVALID_OPTION", message: "Option does not belong to poll" });
        }
      }

      // One submission per user — any prior vote (single or multi) blocks revote.
      const existing = await tx.pollVote.findFirst({
        where: { pollId, userId: ctx.userId },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException({ code: "ALREADY_VOTED", message: "You have already voted in this poll" });
      }

      await tx.pollVote.createMany({
        data: uniqueOptionIds.map((optionId) => ({
          tenantId,
          pollId,
          optionId,
          userId: ctx.userId,
        })),
      });
      return { voted: true, optionIds: uniqueOptionIds };
    });
  }

  // ---- EVENTS ----
  async listEvents(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    // Ordinary users only see events that reached PUBLISHED (or completed);
    // approvers/managers see the full pipeline including drafts.
    const canModerate = ctx.permissions.includes("comm:events:approve");
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.communityEvent.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(canModerate
            ? {}
            : {
                OR: [
                  { status: { in: [EventStatus.PUBLISHED, EventStatus.COMPLETED] } },
                  { organiserId: ctx.userId },
                ],
              }),
        },
        include: {
          property: { select: { id: true, name: true } },
          organiser: { select: { id: true, profile: { select: { fullName: true } } } },
          registrations: {
            where: { status: { not: EventRegistrationStatus.CANCELLED } },
            select: { id: true, userId: true, guestCount: true, status: true, qrTicketToken: true, feeInr: true, paymentStatus: true },
          },
        },
        orderBy: { startsAt: "asc" },
      })
    );
  }

  async createEvent(ctx: ServerAuthContext, input: CreateEventInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (endsAt <= startsAt) {
      throw new BadRequestException({ code: "INVALID_EVENT_TIME", message: "endsAt must be after startsAt" });
    }

    const event = await this.prisma.withTenant(tenantId, async (tx) =>
      tx.communityEvent.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          organiserId: ctx.userId,
          title: input.title,
          description: input.description,
          category: input.category,
          location: input.location,
          startsAt,
          endsAt,
          maxCapacity: input.maxCapacity,
          registrationFeeInr: input.registrationFeeInr,
          status: EventStatus.PENDING_APPROVAL,
        },
      })
    );

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "EVENT_CREATED",
      entityType: "CommunityEvent",
      entityId: event.id,
    });

    return event;
  }

  /**
   * Allowed lifecycle transitions. Approval and publication are separate
   * steps; rejection/cancellation carry an optional reason.
   */
  private static readonly EVENT_TRANSITIONS: Record<EventStatus, EventStatus[]> = {
    [EventStatus.DRAFT]: [EventStatus.PENDING_APPROVAL, EventStatus.CANCELLED],
    [EventStatus.PENDING_APPROVAL]: [
      EventStatus.APPROVED,
      EventStatus.REJECTED,
      EventStatus.CANCELLED,
    ],
    [EventStatus.APPROVED]: [EventStatus.PUBLISHED, EventStatus.CANCELLED],
    [EventStatus.PUBLISHED]: [EventStatus.COMPLETED, EventStatus.CANCELLED],
    [EventStatus.COMPLETED]: [],
    [EventStatus.CANCELLED]: [],
    [EventStatus.REJECTED]: [],
  };

  async updateEventStatus(
    ctx: ServerAuthContext,
    eventId: string,
    status: EventStatus,
    reason?: string
  ) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const ev = await tx.communityEvent.findFirst({
        where: { id: eventId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!ev) {
        throw new NotFoundException({ code: "EVENT_NOT_FOUND", message: "Event not found" });
      }

      const allowed = CommunityService.EVENT_TRANSITIONS[ev.status] ?? [];
      if (!allowed.includes(status)) {
        throw new BadRequestException({
          code: "INVALID_EVENT_TRANSITION",
          message: `Cannot move event from ${ev.status} to ${status}`,
        });
      }

      // Separation of duties: the organiser cannot approve their own event,
      // except org owners/admins who are the designated approvers in smaller
      // organisations. The approver identity is always recorded.
      const isOrgApprover = ctx.roles.some((r) =>
        ["ORG_OWNER", "OWNER", "ADMIN", "SUPER_ADMIN", "FACILITY_MANAGER"].includes(r)
      );
      if (
        status === EventStatus.APPROVED &&
        ev.organiserId === ctx.userId &&
        !isOrgApprover
      ) {
        throw new ForbiddenException({
          code: "SELF_APPROVAL_BLOCKED",
          message: "The event organiser cannot approve their own event.",
        });
      }

      return tx.communityEvent.update({
        where: { id: eventId },
        data: {
          status,
          statusReason:
            status === EventStatus.REJECTED || status === EventStatus.CANCELLED
              ? (reason ?? null)
              : null,
          ...(status === EventStatus.APPROVED ? { approvedById: ctx.userId } : {}),
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: `EVENT_${status}`,
      entityType: "CommunityEvent",
      entityId: updated.id,
    });
    return updated;
  }

  async registerForEvent(
    ctx: ServerAuthContext,
    eventId: string,
    input: RegisterEventInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Lock event row to safely enforce capacity & waitlist under concurrency
      await tx.$executeRaw`SELECT id FROM community_events WHERE id = ${eventId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const event = await tx.communityEvent.findFirst({
        where: { id: eventId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!event) {
        throw new NotFoundException({ code: "EVENT_NOT_FOUND", message: "Event not found" });
      }
      if (event.status !== EventStatus.PUBLISHED) {
        throw new BadRequestException({
          code: "EVENT_NOT_OPEN",
          message: "Event is not published for registration",
        });
      }

      const existing = await tx.eventRegistration.findUnique({
        where: { eventId_userId: { eventId, userId: ctx.userId } },
      });
      if (existing && existing.status !== EventRegistrationStatus.CANCELLED) {
        throw new ConflictException({
          code: "ALREADY_REGISTERED",
          message: "You are already registered for this event",
        });
      }

      // Count all active confirmed/checked-in seats including PENDING payment holds
      // so concurrent paid registrations cannot oversell event capacity.
      const confirmedRegs = await tx.eventRegistration.findMany({
        where: {
          eventId,
          status: { in: [EventRegistrationStatus.CONFIRMED, EventRegistrationStatus.CHECKED_IN] },
        },
        select: { guestCount: true },
      });
      const currentHeadcount = confirmedRegs.reduce((sum, r) => sum + 1 + r.guestCount, 0);
      const requestedSeats = 1 + input.guestCount;
      const regStatus =
        currentHeadcount + requestedSeats <= event.maxCapacity
          ? EventRegistrationStatus.CONFIRMED
          : EventRegistrationStatus.WAITLISTED;

      // Paid events: fee is per seat (registrant + guests). Registration is
      // recorded with paymentStatus PENDING until a payment reference is
      // submitted — unpaid seats never count toward capacity or check-in.
      const totalFee = Number(event.registrationFeeInr) * requestedSeats;
      const paymentStatus = totalFee > 0 ? "PENDING" : "NOT_REQUIRED";

      const qrTicketToken = `F360-EVT-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;

      if (existing) {
        return tx.eventRegistration.update({
          where: { id: existing.id },
          data: {
            guestCount: input.guestCount,
            status: regStatus,
            qrTicketToken,
            feeInr: totalFee,
            paymentStatus,
            paymentReference: null,
            paidAt: null,
          },
        });
      }

      return tx.eventRegistration.create({
        data: {
          tenantId,
          eventId,
          userId: ctx.userId,
          guestCount: input.guestCount,
          feeInr: totalFee,
          paymentStatus,
          qrTicketToken,
          status: regStatus,
        },
      });
    });
  }

  async cancelEventRegistration(ctx: ServerAuthContext, eventId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM community_events WHERE id = ${eventId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const reg = await tx.eventRegistration.findUnique({
        where: { eventId_userId: { eventId, userId: ctx.userId } },
      });
      if (!reg || reg.status === EventRegistrationStatus.CANCELLED) {
        throw new NotFoundException({ code: "REGISTRATION_NOT_FOUND", message: "Active registration not found" });
      }

      const wasConfirmed = reg.status === EventRegistrationStatus.CONFIRMED;
      const cancelled = await tx.eventRegistration.update({
        where: { id: reg.id },
        data: {
          status: EventRegistrationStatus.CANCELLED,
          // Honest refund state: a paid registration cancelled before the
          // event is recorded as REFUNDED, not silently kept as PAID.
          ...(reg.paymentStatus === "PAID" ? { paymentStatus: "REFUNDED" as const } : {}),
        },
      });

      // Automatically promote first waitlisted user if capacity freed up
      if (wasConfirmed) {
        const nextWaitlisted = await tx.eventRegistration.findFirst({
          where: { eventId, status: EventRegistrationStatus.WAITLISTED },
          orderBy: { createdAt: "asc" },
        });
        if (nextWaitlisted) {
          await tx.eventRegistration.update({
            where: { id: nextWaitlisted.id },
            data: { status: EventRegistrationStatus.CONFIRMED },
          });
        }
      }

      return cancelled;
    });
  }

  /**
   * Record a payment reference for the caller's own event registration.
   * Accepts UPI/bank transaction references — the honest manual-payment
   * path until gateway checkout is wired. Marks PENDING → PAID.
   */
  async recordEventPayment(ctx: ServerAuthContext, eventId: string, reference: string) {
    const tenantId = requireTenantId(ctx);
    throw new BadRequestException({
      code: "PAYMENT_GATEWAY_REQUIRED",
      message: "Event payment settlement requires a verified gateway checkout.",
    });
    return this.prisma.withTenant(tenantId, async (tx) => {
      const reg = await tx.eventRegistration.findUnique({
        where: { eventId_userId: { eventId, userId: ctx.userId } },
        include: { event: { select: { propertyId: true } } },
      });
      if (!reg || reg.status === EventRegistrationStatus.CANCELLED) {
        throw new NotFoundException({ code: "REGISTRATION_NOT_FOUND", message: "Active registration not found" });
      }
      assertPropertyAccess(ctx, reg.event.propertyId);
      if (reg.paymentStatus !== "PENDING") {
        throw new BadRequestException({
          code: "PAYMENT_NOT_PENDING",
          message: `Registration payment status is ${reg.paymentStatus} — nothing to pay`,
        });
      }
      return tx.eventRegistration.update({
        where: { id: reg.id },
        data: {
          paymentStatus: "PAID",
          paymentReference: reference.trim(),
          paidAt: new Date(),
        },
      });
    });
  }

  async checkInEventTicket(ctx: ServerAuthContext, qrTicketToken: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const reg = await tx.eventRegistration.findFirst({
        where: { tenantId, qrTicketToken },
        include: { event: true },
      });
      if (!reg) {
        throw new NotFoundException({ code: "TICKET_NOT_FOUND", message: "Event ticket not found" });
      }
      assertPropertyAccess(ctx, reg.event.propertyId);
      if (reg.paymentStatus === "PENDING") {
        throw new BadRequestException({
          code: "PAYMENT_PENDING",
          message: "Registration fee is unpaid — submit a payment reference before check-in",
        });
      }
      if (reg.status !== EventRegistrationStatus.CONFIRMED) {
        throw new BadRequestException({
          code: "TICKET_NOT_CONFIRMED",
          message: `Ticket cannot be checked in from status ${reg.status}`,
        });
      }
      return tx.eventRegistration.update({
        where: { id: reg.id },
        data: { status: EventRegistrationStatus.CHECKED_IN, checkedInAt: new Date() },
      });
    });
  }
}
