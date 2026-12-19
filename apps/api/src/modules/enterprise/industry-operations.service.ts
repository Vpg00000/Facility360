import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { assertScopedPropertyAccess, propertyScopeWhere, requireTenantId } from "../../common/scope.helper";

@Injectable()
export class IndustryOperationsService {
  constructor(private readonly prisma: PrismaService) {}

  // ============================================================================
  // HOSPITALITY ROOM READINESS
  // ============================================================================

  async listHospitalityRooms(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.hospitalityRoomStatus.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        orderBy: { roomNumber: "asc" },
      })
    );
  }

  async upsertHospitalityRoom(
    ctx: ServerAuthContext,
    body: {
      propertyId: string;
      roomNumber: string;
      roomType?: string;
      operationalStatus?: string;
      housekeepingOk?: boolean;
      maintenanceHold?: boolean;
      inspectionOk?: boolean;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);

    if (body.operationalStatus === "READY_FOR_USE" && body.maintenanceHold) {
      throw new BadRequestException("Room cannot be marked READY_FOR_USE while a maintenanceHold is active.");
    }
    if (body.operationalStatus === "READY_FOR_USE" && (body.housekeepingOk === false || body.inspectionOk === false)) {
      throw new BadRequestException("Room cannot be marked READY_FOR_USE until housekeeping and inspection pass.");
    }

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.hospitalityRoomStatus.upsert({
        where: { tenantId_propertyId_roomNumber: { tenantId, propertyId: body.propertyId, roomNumber: body.roomNumber } },
        create: {
          tenantId,
          propertyId: body.propertyId,
          roomNumber: body.roomNumber,
          roomType: body.roomType ?? "STANDARD",
          operationalStatus: body.operationalStatus ?? "VACANT_CLEAN",
          housekeepingOk: body.housekeepingOk ?? true,
          maintenanceHold: body.maintenanceHold ?? false,
          inspectionOk: body.inspectionOk ?? true,
          assignedToId: ctx.userId,
          lastInspectedAt: body.inspectionOk ? new Date() : null,
        },
        update: {
          operationalStatus: body.operationalStatus,
          housekeepingOk: body.housekeepingOk,
          maintenanceHold: body.maintenanceHold,
          inspectionOk: body.inspectionOk,
          lastInspectedAt: body.inspectionOk ? new Date() : undefined,
        },
      })
    );
  }

  // ============================================================================
  // HEALTHCARE / COLD-STORAGE ENVIRONMENTAL MONITORING
  // ============================================================================

  async listEnvironmentalReadings(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.environmentalReading.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        orderBy: { recordedAt: "desc" },
        take: 100,
      })
    );
  }

  async recordEnvironmentalReading(
    ctx: ServerAuthContext,
    body: {
      propertyId: string;
      areaLabel: string;
      parameterType: string;
      value: number;
      unit: string;
      minThreshold?: number;
      maxThreshold?: number;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);

    const belowMin = body.minThreshold !== undefined && body.value < body.minThreshold;
    const aboveMax = body.maxThreshold !== undefined && body.value > body.maxThreshold;
    const isAlert = belowMin || aboveMax;

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.environmentalReading.create({
        data: {
          tenantId,
          propertyId: body.propertyId,
          areaLabel: body.areaLabel,
          parameterType: body.parameterType,
          value: body.value,
          unit: body.unit,
          minThreshold: body.minThreshold,
          maxThreshold: body.maxThreshold,
          isAlert,
          sourceType: "MANUAL",
          recordedById: ctx.userId,
        },
      })
    );
  }

  // ============================================================================
  // WAREHOUSE DOCK SCHEDULING
  // ============================================================================

  async listDockSchedules(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.warehouseDockSchedule.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        orderBy: { startsAt: "asc" },
      })
    );
  }

  async scheduleDock(
    ctx: ServerAuthContext,
    body: { propertyId: string; dockCode: string; vehicleRef?: string; purpose: string; startsAt: string; endsAt: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    const startsAt = new Date(body.startsAt);
    const endsAt = new Date(body.endsAt);
    if (endsAt <= startsAt) throw new BadRequestException("endsAt must be after startsAt.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const overlap = await tx.warehouseDockSchedule.findFirst({
        where: {
          tenantId,
          propertyId: body.propertyId,
          dockCode: body.dockCode,
          status: { in: ["SCHEDULED", "IN_USE", "MAINTENANCE_CLOSED"] },
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      });
      if (overlap) {
        throw new ConflictException(`Dock ${body.dockCode} is already booked/closed in this time window.`);
      }
      return tx.warehouseDockSchedule.create({
        data: {
          tenantId,
          propertyId: body.propertyId,
          dockCode: body.dockCode,
          vehicleRef: body.vehicleRef,
          purpose: body.purpose,
          startsAt,
          endsAt,
        },
      });
    });
  }

  // ============================================================================
  // INDUSTRIAL PERMIT-TO-WORK FRAMEWORK
  // ============================================================================

  async listWorkPermits(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workPermit.findMany({
        where: { tenantId, ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)) },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async requestWorkPermit(
    ctx: ServerAuthContext,
    body: {
      propertyId: string;
      workOrderId?: string;
      permitType: string;
      location: string;
      workDescription: string;
      isolationRef?: string;
      validFrom: string;
      validUntil: string;
      hazardChecklistJson?: Record<string, unknown>;
    }
  ) {
    const tenantId = requireTenantId(ctx);
    assertScopedPropertyAccess(ctx, body.propertyId);
    const validFrom = new Date(body.validFrom);
    const validUntil = new Date(body.validUntil);
    if (validUntil <= validFrom) throw new BadRequestException("validUntil must be after validFrom.");

    return this.prisma.withTenant(tenantId, async (tx) => {
      const permitNumber = await nextDocumentNumber(tx, tenantId, "PTW");
      return tx.workPermit.create({
        data: {
          tenantId,
          permitNumber,
          propertyId: body.propertyId,
          workOrderId: body.workOrderId,
          permitType: body.permitType,
          location: body.location,
          workDescription: body.workDescription,
          isolationRef: body.isolationRef,
          hazardChecklistJson: (body.hazardChecklistJson ?? {}) as any,
          validFrom,
          validUntil,
          status: "REQUESTED",
          requestedById: ctx.userId,
        },
      });
    });
  }

  async transitionWorkPermit(
    ctx: ServerAuthContext,
    permitId: string,
    action: "APPROVE" | "ACTIVATE" | "SUSPEND" | "CLOSE"
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const permit = await tx.workPermit.findFirst({ where: { id: permitId, tenantId } });
      if (!permit) throw new NotFoundException("Work permit not found.");
      assertScopedPropertyAccess(ctx, permit.propertyId);

      if (action === "APPROVE") {
        if (permit.status !== "REQUESTED") throw new BadRequestException("Only REQUESTED permits can be approved.");
        if (permit.requestedById === ctx.userId) {
          throw new ForbiddenException("Segregation of duties: requester cannot approve their own work permit.");
        }
        return tx.workPermit.update({
          where: { id: permitId },
          data: { status: "APPROVED", approvedById: ctx.userId },
        });
      }
      if (action === "ACTIVATE") {
        if (permit.status !== "APPROVED") throw new BadRequestException("Permit must be APPROVED before activation.");
        return tx.workPermit.update({ where: { id: permitId }, data: { status: "ACTIVE" } });
      }
      if (action === "SUSPEND") {
        return tx.workPermit.update({ where: { id: permitId }, data: { status: "SUSPENDED" } });
      }
      return tx.workPermit.update({
        where: { id: permitId },
        data: { status: "CLOSED", closedById: ctx.userId, closedAt: new Date() },
      });
    });
  }
}
