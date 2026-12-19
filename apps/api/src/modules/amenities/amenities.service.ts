import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AmenityBookingStatus } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import { BookAmenityInput, CreateAmenityInput } from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertOwnerOrPermission,
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class AmenitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async listAmenities(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.amenity.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          property: { select: { id: true, name: true } },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async createAmenity(ctx: ServerAuthContext, input: CreateAmenityInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.amenity.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          name: input.name,
          category: input.category,
          capacity: input.capacity,
          feePerSlotInr: input.feePerSlotInr,
          requiresApproval: input.requiresApproval,
        },
      })
    );
  }

  async listBookings(ctx: ServerAuthContext, amenityId?: string) {
    const tenantId = requireTenantId(ctx);
    const canManageAmenities = ctx.permissions.includes(PERMISSIONS.AMENITY_MANAGE);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.amenityBooking.findMany({
        where: {
          tenantId,
          ...propertyScopeWhere(ctx),
          ...(amenityId ? { amenityId } : {}),
          ...(canManageAmenities ? {} : { userId: ctx.userId }),
        },
        include: {
          amenity: { select: { id: true, name: true, category: true } },
          user: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { startsAt: "asc" },
      })
    );
  }

  /**
   * Conflict-free slot reservation using PostgreSQL row-level locking (`FOR UPDATE` on amenity)
   * inside a tenant-scoped transaction so concurrent requests cannot double-book overlapping slots.
   */
  async bookSlot(ctx: ServerAuthContext, input: BookAmenityInput) {
    const tenantId = requireTenantId(ctx);
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);

    if (endsAt <= startsAt) {
      throw new BadRequestException({
        code: "INVALID_BOOKING_WINDOW",
        message: "endsAt must be after startsAt",
      });
    }

    const booking = await this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM amenities WHERE id = ${input.amenityId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const amenity = await tx.amenity.findFirst({
        where: { id: input.amenityId, tenantId, isActive: true },
      });
      if (!amenity) {
        throw new NotFoundException({ code: "AMENITY_NOT_FOUND", message: "Amenity not found" });
      }
      if (amenity.operationalStatus !== "ACTIVE") {
        throw new BadRequestException({
          code: "AMENITY_UNAVAILABLE",
          message: `Amenity is currently ${amenity.operationalStatus}${amenity.maintenanceReason ? `: ${amenity.maintenanceReason}` : ""}`,
        });
      }
      assertPropertyAccess(ctx, amenity.propertyId);

      const overlapping = await tx.amenityBooking.findFirst({
        where: {
          tenantId,
          amenityId: amenity.id,
          status: {
            in: [
              AmenityBookingStatus.CONFIRMED,
              AmenityBookingStatus.PENDING_APPROVAL,
              AmenityBookingStatus.CHECKED_IN,
            ],
          },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      });

      if (overlapping) {
        throw new ConflictException({
          code: "SLOT_CONFLICT",
          message: "Requested time slot overlaps an existing reservation",
        });
      }

      const qrToken = `F360-AMN-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;

      return tx.amenityBooking.create({
        data: {
          tenantId,
          amenityId: amenity.id,
          propertyId: amenity.propertyId,
          userId: ctx.userId,
          startsAt,
          endsAt,
          purpose: input.purpose ?? null,
          feeInr: amenity.feePerSlotInr,
          paymentStatus: Number(amenity.feePerSlotInr) > 0 ? "PENDING" : "NOT_REQUIRED",
          qrToken,
          status: amenity.requiresApproval
            ? AmenityBookingStatus.PENDING_APPROVAL
            : AmenityBookingStatus.CONFIRMED,
        },
        include: {
          amenity: { select: { id: true, name: true } },
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "AMENITY_BOOKED",
      entityType: "AmenityBooking",
      entityId: booking.id,
      metadata: { amenityId: input.amenityId, startsAt, endsAt },
    });

    return booking;
  }

  async cancelBooking(ctx: ServerAuthContext, bookingId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const booking = await tx.amenityBooking.findFirst({
        where: { id: bookingId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!booking) {
        throw new NotFoundException({ code: "BOOKING_NOT_FOUND", message: "Booking not found" });
      }
      assertOwnerOrPermission(ctx, booking.userId, PERMISSIONS.AMENITY_MANAGE);
      return tx.amenityBooking.update({
        where: { id: bookingId },
        data: {
          status: AmenityBookingStatus.CANCELLED,
          ...(booking.paymentStatus === "PAID" ? { paymentStatus: "REFUNDED" as const } : {}),
        },
      });
    });
  }

  /**
   * Record a payment reference for the caller's own amenity booking.
   * Manual UPI/bank reference path until gateway checkout is wired.
   */
  async recordBookingPayment(ctx: ServerAuthContext, bookingId: string, reference: string) {
    const tenantId = requireTenantId(ctx);
    throw new BadRequestException({
      code: "PAYMENT_GATEWAY_REQUIRED",
      message: "Amenity payment settlement requires a verified gateway checkout.",
    });
    return this.prisma.withTenant(tenantId, async (tx) => {
      const booking = await tx.amenityBooking.findFirst({
        where: { id: bookingId, tenantId, userId: ctx.userId, ...propertyScopeWhere(ctx) },
        include: { amenity: { select: { propertyId: true } } },
      });
      if (!booking || booking.status === AmenityBookingStatus.CANCELLED) {
        throw new NotFoundException({ code: "BOOKING_NOT_FOUND", message: "Active booking not found" });
      }
      assertPropertyAccess(ctx, booking.amenity.propertyId);
      if (booking.paymentStatus !== "PENDING") {
        throw new BadRequestException({
          code: "PAYMENT_NOT_PENDING",
          message: `Booking payment status is ${booking.paymentStatus} — nothing to pay`,
        });
      }
      return tx.amenityBooking.update({
        where: { id: bookingId },
        data: {
          paymentStatus: "PAID",
          paymentReference: reference.trim(),
          paidAt: new Date(),
        },
      });
    });
  }

  async updateOperationalStatus(
    ctx: ServerAuthContext,
    amenityId: string,
    operationalStatus: string,
    maintenanceReason?: string
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const amenity = await tx.amenity.findFirst({ where: { id: amenityId, tenantId } });
      if (!amenity) throw new NotFoundException({ code: "AMENITY_NOT_FOUND", message: "Amenity not found" });
      assertPropertyAccess(ctx, amenity.propertyId);
      return tx.amenity.update({
        where: { id: amenityId },
        data: { operationalStatus, maintenanceReason: maintenanceReason ?? null },
      });
    });
  }

  async approveBooking(ctx: ServerAuthContext, bookingId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const booking = await tx.amenityBooking.findFirst({ where: { id: bookingId, tenantId } });
      if (!booking) throw new NotFoundException({ code: "BOOKING_NOT_FOUND", message: "Booking not found" });
      assertPropertyAccess(ctx, booking.propertyId);
      if (booking.status !== AmenityBookingStatus.PENDING_APPROVAL) {
        throw new BadRequestException({ code: "INVALID_STATUS", message: "Booking is not awaiting approval" });
      }
      return tx.amenityBooking.update({
        where: { id: bookingId },
        data: { status: AmenityBookingStatus.CONFIRMED, approvedById: ctx.userId },
      });
    });
  }

  async checkInBooking(ctx: ServerAuthContext, qrToken: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const booking = await tx.amenityBooking.findFirst({ where: { tenantId, qrToken } });
      if (!booking) throw new NotFoundException({ code: "BOOKING_NOT_FOUND", message: "Amenity booking QR not found" });
      assertPropertyAccess(ctx, booking.propertyId);
      if (booking.checkedInAt) {
        throw new BadRequestException({ code: "ALREADY_CHECKED_IN", message: "Booking already checked in" });
      }
      if (booking.status !== AmenityBookingStatus.CONFIRMED) {
        throw new BadRequestException({ code: "BOOKING_NOT_CONFIRMED", message: `Cannot check in from ${booking.status}` });
      }
      if (booking.paymentStatus === "PENDING") {
        throw new BadRequestException({ code: "PAYMENT_PENDING", message: "Booking payment is still pending verification" });
      }
      return tx.amenityBooking.update({
        where: { id: booking.id },
        data: { checkedInAt: new Date() },
      });
    });
  }
}
