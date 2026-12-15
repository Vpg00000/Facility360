import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  WorkplaceBookingStatus,
  WorkplaceRequestStatus,
  ComplaintPriority,
  Prisma,
} from "@facility360/database";
import {
  BookMeetingRoomInput,
  BookWorkstationInput,
  CreateDepartmentInput,
  CreateMeetingRoomInput,
  UpdateDepartmentInput,
  CreateWorkplaceRequestInput,
  CreateWorkstationInput,
  ReserveParkingInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertDepartmentAccess,
  assertPropertyAccess,
  departmentScopeWhere,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";

@Injectable()
export class WorkplaceService {
  constructor(private readonly prisma: PrismaService) {}

  private parseWindow(startsAtStr: string, endsAtStr: string) {
    const startsAt = new Date(startsAtStr);
    const endsAt = new Date(endsAtStr);
    if (endsAt <= startsAt) {
      throw new BadRequestException({
        code: "INVALID_BOOKING_WINDOW",
        message: "endsAt must be after startsAt",
      });
    }
    return { startsAt, endsAt };
  }

  async getAnalytics(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const filter = propertyId ? { propertyId } : propertyScopeWhere(ctx);
    const now = new Date();

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        totalDesks,
        activeDeskBookings,
        totalRooms,
        activeRoomBookings,
        totalParking,
        activeParkingBookings,
        openRequests,
      ] = await Promise.all([
        tx.officeWorkstation.count({ where: { tenantId, isActive: true, ...filter } }),
        tx.workspaceBooking.count({
          where: {
            tenantId,
            ...filter,
            status: { not: WorkplaceBookingStatus.CANCELLED },
            endsAt: { gte: now },
          },
        }),
        tx.meetingRoom.count({ where: { tenantId, isActive: true, ...filter } }),
        tx.meetingBooking.count({
          where: {
            tenantId,
            ...filter,
            status: { not: WorkplaceBookingStatus.CANCELLED },
            endsAt: { gte: now },
          },
        }),
        tx.parkingSpace.count({ where: { tenantId, ...filter } }),
        tx.parkingReservation.count({
          where: {
            tenantId,
            ...filter,
            status: { not: WorkplaceBookingStatus.CANCELLED },
            endsAt: { gte: now },
          },
        }),
        tx.workplaceRequest.count({
          where: {
            tenantId,
            ...filter,
            status: { in: [WorkplaceRequestStatus.OPEN, WorkplaceRequestStatus.IN_PROGRESS] },
          },
        }),
      ]);

      return {
        totalDesks,
        activeDeskBookings,
        totalRooms,
        activeRoomBookings,
        totalParking,
        activeParkingBookings,
        openRequests,
      };
    });
  }

  async getDirectory(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.propertyOccupancy.findMany({
        where: {
          tenantId,
          isActive: true,
          occupancyRole: "OFFICE_EMPLOYEE",
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          property: { select: { id: true, name: true } },
          unit: {
            select: {
              unitNumber: true,
              floor: { select: { label: true, building: { select: { name: true } } } },
            },
          },
          user: {
            select: {
              id: true,
              email: true,
              phone: true,
              profile: { select: { fullName: true } },
            },
          },
        },
      })
    );
  }

  /** A department head must be an ACTIVE member of the same tenant. */
  private async assertActiveMember(tx: Prisma.TransactionClient, tenantId: string, userId: string) {
    const member = await tx.organisationMember.findFirst({
      where: { tenantId, userId, status: "ACTIVE" },
      select: { id: true },
    });
    if (!member) {
      throw new BadRequestException({
        code: "HEAD_NOT_MEMBER",
        message: "Department head must be an active member of this organisation.",
      });
    }
  }

  async listDepartments(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.officeDepartment.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        include: {
          _count: { select: { workstations: true } },
          head: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async updateDepartment(ctx: ServerAuthContext, departmentId: string, input: UpdateDepartmentInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dept = await tx.officeDepartment.findFirst({
        where: { id: departmentId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!dept) {
        throw new NotFoundException({ code: "DEPARTMENT_NOT_FOUND", message: "Department not found" });
      }
      if (input.headUserId) {
        await this.assertActiveMember(tx, tenantId, input.headUserId);
      }
      return tx.officeDepartment.update({
        where: { id: departmentId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.headUserId !== undefined ? { headUserId: input.headUserId } : {}),
        },
        include: {
          _count: { select: { workstations: true } },
          head: { select: { id: true, profile: { select: { fullName: true } } } },
        },
      });
    });
  }

  async createDepartment(ctx: ServerAuthContext, input: CreateDepartmentInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      if (input.headUserId) {
        await this.assertActiveMember(tx, tenantId, input.headUserId);
      }
      return tx.officeDepartment.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          name: input.name,
          code: input.code,
          headUserId: input.headUserId ?? null,
        },
        include: {
          _count: { select: { workstations: true } },
          head: { select: { id: true, profile: { select: { fullName: true } } } },
        },
      });
    });
  }

  // ---- WORKSTATIONS / HOT DESKS ----
  async listWorkstations(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.officeWorkstation.findMany({
        where: {
          tenantId,
          isActive: true,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...departmentScopeWhere(ctx),
        },
        include: {
          department: { select: { name: true } },
          floor: { select: { label: true } },
        },
        orderBy: { deskCode: "asc" },
      })
    );
  }

  async createWorkstation(ctx: ServerAuthContext, input: CreateWorkstationInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);
    if (input.departmentId) assertDepartmentAccess(ctx, input.departmentId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.officeWorkstation.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          floorId: input.floorId ?? null,
          departmentId: input.departmentId ?? null,
          deskCode: input.deskCode,
          isHotDesk: input.isHotDesk,
          hasMonitor: input.hasMonitor,
        },
      })
    );
  }

  async listWorkstationBookings(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.workspaceBooking.findMany({
        where: {
          tenantId,
          ...propertyScopeWhere(ctx),
          ...(ctx.allowedDepartmentIds !== null ? { workstation: departmentScopeWhere(ctx) } : {}),
        },
        include: {
          workstation: { select: { deskCode: true } },
          user: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { startsAt: "asc" },
      })
    );
  }

  async bookWorkstation(ctx: ServerAuthContext, input: BookWorkstationInput) {
    const tenantId = requireTenantId(ctx);
    const { startsAt, endsAt } = this.parseWindow(input.startsAt, input.endsAt);

    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM office_workstations WHERE id = ${input.workstationId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const desk = await tx.officeWorkstation.findFirst({
        where: { id: input.workstationId, tenantId, isActive: true },
      });
      if (!desk) {
        throw new NotFoundException({ code: "WORKSTATION_NOT_FOUND", message: "Workstation not found" });
      }
      assertPropertyAccess(ctx, desk.propertyId);

      const overlap = await tx.workspaceBooking.findFirst({
        where: {
          tenantId,
          workstationId: desk.id,
          status: { not: WorkplaceBookingStatus.CANCELLED },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      });
      if (overlap) {
        throw new ConflictException({
          code: "SLOT_CONFLICT",
          message: "Workstation is already booked for the selected time window",
        });
      }

      return tx.workspaceBooking.create({
        data: {
          tenantId,
          propertyId: desk.propertyId,
          workstationId: desk.id,
          userId: ctx.userId,
          startsAt,
          endsAt,
        },
        include: { workstation: { select: { deskCode: true } } },
      });
    });
  }

  // ---- MEETING ROOMS ----
  async listMeetingRooms(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.meetingRoom.findMany({
        where: { tenantId, isActive: true, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        include: { floor: { select: { label: true } } },
        orderBy: { name: "asc" },
      })
    );
  }

  async createMeetingRoom(ctx: ServerAuthContext, input: CreateMeetingRoomInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.meetingRoom.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          floorId: input.floorId ?? null,
          name: input.name,
          roomCode: input.roomCode,
          capacity: input.capacity,
          hasAv: input.hasAv,
          hasVideoConf: input.hasVideoConf,
        },
      })
    );
  }

  async listMeetingBookings(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.meetingBooking.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: {
          meetingRoom: { select: { name: true, roomCode: true } },
          organiser: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { startsAt: "asc" },
      })
    );
  }

  async bookMeetingRoom(ctx: ServerAuthContext, input: BookMeetingRoomInput) {
    const tenantId = requireTenantId(ctx);
    const { startsAt, endsAt } = this.parseWindow(input.startsAt, input.endsAt);

    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM meeting_rooms WHERE id = ${input.meetingRoomId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const room = await tx.meetingRoom.findFirst({
        where: { id: input.meetingRoomId, tenantId, isActive: true },
      });
      if (!room) {
        throw new NotFoundException({ code: "MEETING_ROOM_NOT_FOUND", message: "Meeting room not found" });
      }
      assertPropertyAccess(ctx, room.propertyId);

      if (input.attendeeCount > room.capacity) {
        throw new BadRequestException({
          code: "CAPACITY_EXCEEDED",
          message: `Attendee count (${input.attendeeCount}) exceeds room capacity (${room.capacity})`,
        });
      }

      const overlap = await tx.meetingBooking.findFirst({
        where: {
          tenantId,
          meetingRoomId: room.id,
          status: { not: WorkplaceBookingStatus.CANCELLED },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      });
      if (overlap) {
        throw new ConflictException({
          code: "SLOT_CONFLICT",
          message: "Meeting room is already booked for the selected time slot",
        });
      }

      return tx.meetingBooking.create({
        data: {
          tenantId,
          propertyId: room.propertyId,
          meetingRoomId: room.id,
          organiserId: ctx.userId,
          title: input.title,
          startsAt,
          endsAt,
          attendeeCount: input.attendeeCount,
        },
        include: { meetingRoom: { select: { name: true, roomCode: true } } },
      });
    });
  }

  // ---- PARKING ----
  async listParkingSpaces(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.parkingSpace.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        orderBy: { slotCode: "asc" },
      })
    );
  }

  async listParkingReservations(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.parkingReservation.findMany({
        where: { tenantId, ...propertyScopeWhere(ctx) },
        include: {
          parkingSpace: { select: { slotCode: true, evEnabled: true } },
          user: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { startsAt: "asc" },
      })
    );
  }

  async reserveParking(ctx: ServerAuthContext, input: ReserveParkingInput) {
    const tenantId = requireTenantId(ctx);
    const { startsAt, endsAt } = this.parseWindow(input.startsAt, input.endsAt);

    return this.prisma.withTenant(tenantId, async (tx) => {
      await tx.$executeRaw`SELECT id FROM parking_spaces WHERE id = ${input.parkingSpaceId}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;

      const space = await tx.parkingSpace.findFirst({
        where: { id: input.parkingSpaceId, tenantId },
      });
      if (!space) {
        throw new NotFoundException({ code: "PARKING_SPACE_NOT_FOUND", message: "Parking slot not found" });
      }
      assertPropertyAccess(ctx, space.propertyId);

      const overlap = await tx.parkingReservation.findFirst({
        where: {
          tenantId,
          parkingSpaceId: space.id,
          status: { not: WorkplaceBookingStatus.CANCELLED },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      });
      if (overlap) {
        throw new ConflictException({
          code: "SLOT_CONFLICT",
          message: "Parking slot is already reserved for that window",
        });
      }

      return tx.parkingReservation.create({
        data: {
          tenantId,
          propertyId: space.propertyId,
          parkingSpaceId: space.id,
          userId: ctx.userId,
          startsAt,
          endsAt,
          vehicleNumber: input.vehicleNumber.toUpperCase(),
        },
        include: { parkingSpace: { select: { slotCode: true } } },
      });
    });
  }

  // ---- OFFICE REQUESTS (PANTRY, IT, EQUIPMENT) ----
  async listRequests(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.workplaceRequest.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        include: {
          requestedBy: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async createRequest(ctx: ServerAuthContext, input: CreateWorkplaceRequestInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.workplaceRequest.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          requestedById: ctx.userId,
          requestType: input.requestType,
          title: input.title,
          description: input.description,
          priority: input.priority as ComplaintPriority,
        },
      })
    );
  }

  async updateRequestStatus(
    ctx: ServerAuthContext,
    id: string,
    status: WorkplaceRequestStatus
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const req = await tx.workplaceRequest.findFirst({
        where: { id, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!req) {
        throw new NotFoundException({ code: "REQUEST_NOT_FOUND", message: "Workplace request not found" });
      }
      return tx.workplaceRequest.update({
        where: { id },
        data: { status },
      });
    });
  }
}
