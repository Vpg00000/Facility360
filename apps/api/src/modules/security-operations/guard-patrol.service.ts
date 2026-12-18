import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  GateStatus,
  GateType,
  GuardShiftStatus,
  GuardShiftType,
  PatrolCheckpointStatus,
  PatrolStatus,
  PatrolType,
  Prisma,
  SecurityAuditEventType,
  VehicleAccessStatus,
  VehicleCategory,
} from "@facility360/database";
import {
  CreateGateInput,
  CreateGuardShiftInput,
  CreatePatrolRouteInput,
  CreateSecurityStationInput,
  CreateShiftHandoverInput,
  CreateVehicleInput,
  LogVehicleMovementInput,
  ScanRouteCheckpointInput,
  UpdateGateStatusInput,
  UpsertGuardProfileInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { SecurityAuditHelper } from "./security-audit.helper";

@Injectable()
export class GuardPatrolService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secHelper: SecurityAuditHelper
  ) {}

  // ── 1. GATES & SECURITY STATIONS ──────────────────────────────────────────

  async createGate(ctx: ServerAuthContext, input: CreateGateInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const prop = await tx.property.findFirst({
        where: { id: input.propertyId, tenantId, deletedAt: null },
      });
      if (!prop) {
        throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Property not found" });
      }
      const dup = await tx.gate.findUnique({
        where: {
          tenantId_propertyId_code: {
            tenantId,
            propertyId: input.propertyId,
            code: input.code,
          },
        },
      });
      if (dup && !dup.deletedAt) {
        throw new ConflictException({
          code: "GATE_CODE_EXISTS",
          message: `Gate code "${input.code}" already exists on this property`,
        });
      }

      const gate = await tx.gate.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          siteId: input.siteId ?? null,
          buildingId: input.buildingId ?? null,
          name: input.name,
          code: input.code,
          gateType: input.gateType as GateType,
          entryEnabled: input.isEntry,
          exitEnabled: input.isExit,
          operatingHoursJson: (input.operatingHoursJson ?? undefined) as Prisma.InputJsonValue | undefined,
          notes: input.notes ?? null,
          createdBy: ctx.userId,
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: input.propertyId,
        eventType: SecurityAuditEventType.ACCESS_CHANGE,
        description: `Gate ${gate.code} (${gate.name}) configured`,
        actorId: ctx.userId,
        targetEntityType: "Gate",
        targetEntityId: gate.id,
      });

      return gate;
    });
  }

  async listGates(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.gate.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          _count: { select: { guardShifts: true, accessDevices: true } },
        },
        orderBy: { code: "asc" },
      })
    );
  }

  async updateGateStatus(
    ctx: ServerAuthContext,
    gateId: string,
    input: UpdateGateStatusInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const gate = await tx.gate.findFirst({
        where: { id: gateId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!gate) {
        throw new NotFoundException({ code: "GATE_NOT_FOUND", message: "Gate not found" });
      }
      assertPropertyAccess(ctx, gate.propertyId);

      const updated = await tx.gate.update({
        where: { id: gateId },
        data: {
          status: input.status as GateStatus,
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: gate.propertyId,
        eventType: SecurityAuditEventType.ACCESS_CHANGE,
        description: `Gate ${gate.code} status changed ${gate.status} -> ${updated.status}`,
        actorId: ctx.userId,
        targetEntityType: "Gate",
        targetEntityId: gate.id,
        oldValues: { status: gate.status },
        newValues: { status: updated.status },
      });

      return updated;
    });
  }

  async createStation(ctx: ServerAuthContext, input: CreateSecurityStationInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.securityStation.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          name: input.name,
          code: input.code,
          locationLabel: input.locationLabel ?? null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          assignedGateIds: input.assignedGateIds,
          createdBy: ctx.userId,
        },
      })
    );
  }

  async listStations(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.securityStation.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        orderBy: { code: "asc" },
      })
    );
  }

  // ── 2. VEHICLE REGISTRY & ACCESS MOVEMENTS ────────────────────────────────

  async registerVehicle(ctx: ServerAuthContext, input: CreateVehicleInput) {
    const tenantId = requireTenantId(ctx);
    if (input.propertyId) assertPropertyAccess(ctx, input.propertyId);

    const normalizedPlate = input.registrationNumber.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.vehicle.upsert({
        where: {
          tenantId_registrationNumber: { tenantId, registrationNumber: normalizedPlate },
        },
        update: {
          propertyId: input.propertyId ?? undefined,
          unitId: input.unitId ?? undefined,
          vehicleCategory: input.category as VehicleCategory,
          make: input.make ?? undefined,
          model: input.model ?? undefined,
          colour: input.colour ?? undefined,
          parkingSpaceId: input.parkingSpaceId ?? undefined,
        },
        create: {
          tenantId,
          propertyId: input.propertyId ?? null,
          unitId: input.unitId ?? null,
          registrationNumber: normalizedPlate,
          vehicleCategory: input.category as VehicleCategory,
          make: input.make ?? null,
          model: input.model ?? null,
          colour: input.colour ?? null,
          ownerPersonId: input.ownerPersonId ?? null,
          parkingSpaceId: input.parkingSpaceId ?? null,
          createdBy: ctx.userId,
        },
      })
    );
  }

  async logVehicleMovement(ctx: ServerAuthContext, input: LogVehicleMovementInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const normalizedPlate = input.registrationNumber.trim().toUpperCase();

    return this.prisma.withTenant(tenantId, async (tx) => {
      let resolvedVehicleId = input.vehicleId ?? null;
      if (!resolvedVehicleId) {
        const existingVehicle = await tx.vehicle.findUnique({
          where: {
            tenantId_registrationNumber: { tenantId, registrationNumber: normalizedPlate },
          },
          select: { id: true },
        });
        resolvedVehicleId =
          existingVehicle?.id ??
          (
            await tx.vehicle.create({
              data: {
                tenantId,
                propertyId: input.propertyId,
                registrationNumber: normalizedPlate,
                vehicleCategory: VehicleCategory.VISITOR,
                createdBy: ctx.userId,
              },
              select: { id: true },
            })
          ).id;
      }

      const log = await tx.vehicleAccessLog.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          vehicleId: resolvedVehicleId,
          gateId: input.gateId ?? null,
          accessStatus: input.accessStatus as VehicleAccessStatus,
          ...(input.movementType === "ENTRY"
            ? { entryAt: new Date() }
            : { exitAt: new Date() }),
          anprResult: {
            anprVerified: false, // Never fabricate automated ANPR verification
            plateEntered: normalizedPlate,
            correctedPlate: input.anprManualCorrection ?? null,
            notes: input.notes ?? null,
          } as Prisma.InputJsonValue,
          manualOverrideBy: input.anprManualCorrection ? ctx.userId : null,
          manualOverrideReason: input.anprManualCorrection ?? null,
        },
      });

      if (input.anprManualCorrection) {
        await this.secHelper.writeAudit(tx, {
          tenantId,
          propertyId: input.propertyId,
          eventType: SecurityAuditEventType.ENTRY_EXIT,
          description: `Manual vehicle plate correction (${normalizedPlate} -> ${input.anprManualCorrection})`,
          actorId: ctx.userId,
          targetEntityType: "VehicleAccessLog",
          targetEntityId: log.id,
        });
      }

      return log;
    });
  }

  async listVehicleLogs(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.vehicleAccessLog.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          vehicle: { select: { id: true, registrationNumber: true, vehicleCategory: true, make: true, model: true } },
          gate: { select: { id: true, name: true, code: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  // ── 3. GUARD PROFILES, ROSTERS, SHIFTS & HANDOVERS ────────────────────────

  async listGuardProfiles(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const scope = propertyScopeWhere(ctx);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.guardProfile.findMany({
        where: {
          tenantId,
          ...(propertyId
            ? { assignedPropertyId: propertyId }
            : scope.propertyId
              ? { assignedPropertyId: scope.propertyId }
              : {}),
        },
        include: {
          user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          assignedProperty: { select: { id: true, name: true, code: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 200,
      })
    );
  }

  async upsertGuardProfile(ctx: ServerAuthContext, input: UpsertGuardProfileInput) {
    const tenantId = requireTenantId(ctx);
    if (input.assignedPropertyId) assertPropertyAccess(ctx, input.assignedPropertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const member = await tx.organisationMember.findFirst({
        where: { tenantId, userId: input.userId, status: "ACTIVE" },
      });
      if (!member) {
        throw new ForbiddenException({
          code: "USER_NOT_ACTIVE_MEMBER",
          message: "Guard user must be an active member of this organisation",
        });
      }

      const profile = await tx.guardProfile.upsert({
        where: { userId: input.userId },
        update: {
          tenantId,
          employeeId: input.employeeId ?? null,
          securityRole: input.securityRole,
          assignedPropertyId: input.assignedPropertyId ?? null,
          assignedSiteId: input.assignedSiteId ?? null,
          eligibleGateIds: input.eligibleGateIds,
          supervisorId: input.supervisorId ?? null,
          employmentType: input.employmentType,
          shiftEligibilityJson: input.vendorId ? { vendorId: input.vendorId } : undefined,
          deploymentStatus: "ACTIVE",
        },
        create: {
          tenantId,
          userId: input.userId,
          employeeId: input.employeeId ?? null,
          securityRole: input.securityRole,
          assignedPropertyId: input.assignedPropertyId ?? null,
          assignedSiteId: input.assignedSiteId ?? null,
          eligibleGateIds: input.eligibleGateIds,
          supervisorId: input.supervisorId ?? null,
          employmentType: input.employmentType,
          shiftEligibilityJson: input.vendorId ? { vendorId: input.vendorId } : undefined,
          deploymentStatus: "ACTIVE",
          createdBy: ctx.userId,
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: input.assignedPropertyId ?? null,
        eventType: SecurityAuditEventType.GUARD_DEPLOYMENT,
        description: `Guard profile configured (${input.securityRole}, ${input.employmentType})`,
        actorId: ctx.userId,
        targetEntityType: "GuardProfile",
        targetEntityId: profile.id,
      });

      return profile;
    });
  }

  async createGuardShift(ctx: ServerAuthContext, input: CreateGuardShiftInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);
    if (endTime <= startTime) {
      throw new BadRequestException({
        code: "INVALID_SHIFT_TIMES",
        message: "Shift endTime must be after startTime",
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Check active guard membership and guard profile property assignment if restricted
      const member = await tx.organisationMember.findFirst({
        where: { tenantId, userId: input.guardId, status: "ACTIVE" },
      });
      if (!member) {
        throw new ForbiddenException({
          code: "INACTIVE_OR_FOREIGN_GUARD",
          message: "Cannot assign shift to an inactive or non-organisation guard",
        });
      }

      const guardProfile = await tx.guardProfile.findFirst({
        where: { tenantId, userId: input.guardId, deletedAt: null },
      });
      if (guardProfile && guardProfile.deploymentStatus !== "ACTIVE") {
        throw new ForbiddenException({
          code: "GUARD_INACTIVE",
          message: "Guard deployment status is inactive",
        });
      }
      if (
        guardProfile?.assignedPropertyId &&
        guardProfile.assignedPropertyId !== input.propertyId
      ) {
        throw new ForbiddenException({
          code: "GUARD_WRONG_PROPERTY",
          message: "Guard is not assigned/eligible for this property",
        });
      }

      // Prevent overlapping simultaneous shift assignments on the same shiftDate
      const overlap = await tx.guardShift.findFirst({
        where: {
          tenantId,
          guardId: input.guardId,
          shiftDate: new Date(input.shiftDate),
          deletedAt: null,
          status: { in: [GuardShiftStatus.SCHEDULED, GuardShiftStatus.PUBLISHED, GuardShiftStatus.IN_PROGRESS] },
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
      });
      if (overlap) {
        throw new ConflictException({
          code: "DUPLICATE_SIMULTANEOUS_SHIFT",
          message: "Guard already has an overlapping scheduled or active shift",
        });
      }

      return tx.guardShift.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          gateId: input.gateId ?? null,
          guardId: input.guardId,
          supervisorId: input.supervisorId ?? ctx.userId,
          shiftDate: new Date(input.shiftDate),
          startTime,
          endTime,
          shiftType: input.shiftType as GuardShiftType,
          status: input.status as GuardShiftStatus,
          notes: input.notes ?? null,
          createdBy: ctx.userId,
        },
      });
    });
  }

  async listGuardShifts(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.guardShift.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          gate: { select: { id: true, name: true, code: true } },
          guard: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { startTime: "desc" },
        take: 100,
      })
    );
  }

  async startOrEndShift(
    ctx: ServerAuthContext,
    shiftId: string,
    action: "START" | "END"
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const shift = await tx.guardShift.findFirst({
        where: { id: shiftId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!shift) {
        throw new NotFoundException({ code: "SHIFT_NOT_FOUND", message: "Guard shift not found" });
      }
      assertPropertyAccess(ctx, shift.propertyId);

      if (action === "START") {
        if (
          shift.status !== GuardShiftStatus.SCHEDULED &&
          shift.status !== GuardShiftStatus.PUBLISHED
        ) {
          throw new BadRequestException({
            code: "INVALID_SHIFT_START",
            message: `Cannot start shift in state ${shift.status}`,
          });
        }
        return tx.guardShift.update({
          where: { id: shiftId },
          data: { status: GuardShiftStatus.IN_PROGRESS, actualStartAt: new Date() },
        });
      }

      if (shift.status !== GuardShiftStatus.IN_PROGRESS) {
        throw new BadRequestException({
          code: "INVALID_SHIFT_END",
          message: "Shift must be IN_PROGRESS before ending",
        });
      }
      return tx.guardShift.update({
        where: { id: shiftId },
        data: { status: GuardShiftStatus.COMPLETED, actualEndAt: new Date() },
      });
    });
  }

  async submitShiftHandover(ctx: ServerAuthContext, input: CreateShiftHandoverInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const shift = await tx.guardShift.findFirst({
        where: { id: input.shiftId, tenantId, propertyId: input.propertyId, deletedAt: null },
      });
      if (!shift) {
        throw new NotFoundException({ code: "SHIFT_NOT_FOUND", message: "Shift not found in property" });
      }

      // Snapshots open unresolved items automatically into immutable handover logbook
      const [pendingVisitors, pendingDeliveries, ongoingIncidents] = await Promise.all([
        tx.walkInVisitor.count({
          where: { tenantId, propertyId: input.propertyId, approvalStatus: "PENDING", deletedAt: null },
        }),
        tx.delivery.count({
          where: {
            tenantId,
            propertyId: input.propertyId,
            status: { in: ["ARRIVED", "NOTIFIED", "IN_HOLDING"] },
            deletedAt: null,
          },
        }),
        tx.securityIncident.count({
          where: {
            tenantId,
            propertyId: input.propertyId,
            status: { notIn: ["CLOSED", "CANCELLED"] },
            deletedAt: null,
          },
        }),
      ]);

      return tx.shiftHandover.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          gateId: input.gateId ?? shift.gateId ?? null,
          shiftId: input.shiftId,
          outgoingGuardId: ctx.userId,
          incomingGuardId: input.incomingGuardId ?? shift.supervisorId ?? ctx.userId,
          pendingVisitors: { count: pendingVisitors } as Prisma.InputJsonValue,
          pendingDeliveries: { count: pendingDeliveries } as Prisma.InputJsonValue,
          ongoingIncidents: { count: ongoingIncidents } as Prisma.InputJsonValue,
          equipmentStatus: (input.equipmentStatusJson ?? {}) as Prisma.InputJsonValue,
          outgoingNotes: input.notes ?? null,
        },
      });
    });
  }

  async acknowledgeHandover(ctx: ServerAuthContext, handoverId: string, reviewNotes?: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const ho = await tx.shiftHandover.findFirst({
        where: { id: handoverId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!ho) {
        throw new NotFoundException({ code: "HANDOVER_NOT_FOUND", message: "Handover record not found" });
      }
      return tx.shiftHandover.update({
        where: { id: handoverId },
        data: {
          incomingGuardId: ctx.userId,
          incomingAcknowledged: true,
          incomingAcknowledgedAt: new Date(),
          supervisorReviewed: Boolean(reviewNotes),
          supervisorId: reviewNotes ? ctx.userId : ho.supervisorId,
          supervisorReviewedAt: reviewNotes ? new Date() : ho.supervisorReviewedAt,
          ...(reviewNotes
            ? {
                incomingNotes: ho.incomingNotes
                  ? `${ho.incomingNotes}\n[Supervisor Review]: ${reviewNotes}`
                  : `[Supervisor Review]: ${reviewNotes}`,
              }
            : {}),
        },
      });
    });
  }

  async listHandovers(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.shiftHandover.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        orderBy: { handoverTime: "desc" },
        take: 50,
      })
    );
  }

  // ── 4. PATROL ROUTES, CHECKPOINTS, EXECUTIONS & ANTI-REPLAY ───────────────

  async createPatrolRoute(ctx: ServerAuthContext, input: CreatePatrolRouteInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const patrol = await tx.patrol.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          siteId: input.siteId ?? null,
          name: input.name,
          patrolType: input.patrolType as PatrolType,
          frequencyMinutes: input.frequencyMinutes,
          expectedDurationMinutes: input.expectedDurationMinutes,
          instructions: input.instructions ?? null,
          status: PatrolStatus.ASSIGNED,
          supervisorId: ctx.userId,
          createdBy: ctx.userId,
        },
      });

      const checkpoints = [];
      for (const cp of input.checkpoints) {
        const qrToken = `F360-PTLR-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;
        const row = await tx.patrolRouteCheckpoint.create({
          data: {
            tenantId,
            propertyId: input.propertyId,
            patrolId: patrol.id,
            name: cp.name,
            code: cp.code,
            locationLabel: cp.locationLabel ?? null,
            sequenceOrder: cp.sequenceOrder,
            latitude: cp.latitude ?? null,
            longitude: cp.longitude ?? null,
            qrToken,
          },
        });
        checkpoints.push(row);
      }

      return { ...patrol, checkpoints };
    });
  }

  async listPatrolRoutes(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.patrol.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          patrolRouteCheckpoints: {
            where: { isActive: true },
            orderBy: { sequenceOrder: "asc" },
          },
          patrolExecutions: {
            orderBy: { startedAt: "desc" },
            take: 5,
          },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async startPatrolExecution(ctx: ServerAuthContext, patrolId: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const patrol = await tx.patrol.findFirst({
        where: { id: patrolId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
        include: { patrolRouteCheckpoints: { where: { isActive: true }, orderBy: { sequenceOrder: "asc" } } },
      });
      if (!patrol) {
        throw new NotFoundException({ code: "PATROL_NOT_FOUND", message: "Patrol route not found" });
      }
      assertPropertyAccess(ctx, patrol.propertyId);

      const execution = await tx.patrolExecution.create({
        data: {
          tenantId,
          propertyId: patrol.propertyId,
          patrolId,
          guardId: ctx.userId,
          startedAt: new Date(),
          status: PatrolStatus.IN_PROGRESS,
        },
      });
      await tx.patrol.update({
        where: { id: patrolId },
        data: { status: PatrolStatus.IN_PROGRESS, actualStartAt: new Date() },
      });
      return { execution, checkpoints: patrol.patrolRouteCheckpoints };
    });
  }

  async scanRouteCheckpoint(ctx: ServerAuthContext, input: ScanRouteCheckpointInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Idempotency replay protection for offline queued sync events
      if (input.idempotencyKey) {
        const prior = await tx.patrolCheckpointEvent.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (prior && prior.tenantId === tenantId) {
          throw new ConflictException({
            code: "OFFLINE_EVENT_REPLAY_BLOCKED",
            message: "Duplicate patrol scan idempotency key already reconciled",
          });
        }
      }

      const cp = await tx.patrolRouteCheckpoint.findFirst({
        where: { tenantId, qrToken: input.qrToken.trim(), isActive: true, ...propertyScopeWhere(ctx) },
      });
      if (!cp) {
        throw new NotFoundException({
          code: "CHECKPOINT_QR_NOT_FOUND",
          message: "Patrol checkpoint QR token not found in authorised properties",
        });
      }
      assertPropertyAccess(ctx, cp.propertyId);

      let executionId = input.executionId;
      if (!executionId) {
        const activeExec = await tx.patrolExecution.findFirst({
          where: {
            tenantId,
            patrolId: cp.patrolId,
            guardId: ctx.userId,
            status: PatrolStatus.IN_PROGRESS,
          },
          orderBy: { startedAt: "desc" },
        });
        if (activeExec) {
          executionId = activeExec.id;
        } else {
          const started = await tx.patrolExecution.create({
            data: {
              tenantId,
              propertyId: cp.propertyId,
              patrolId: cp.patrolId,
              guardId: ctx.userId,
              startedAt: new Date(),
              status: PatrolStatus.IN_PROGRESS,
            },
          });
          executionId = started.id;
        }
      } else {
        const exec = await tx.patrolExecution.findFirst({
          where: { id: executionId, tenantId, patrolId: cp.patrolId },
        });
        if (!exec) {
          throw new BadRequestException({
            code: "INVALID_EXECUTION_FOR_CHECKPOINT",
            message: "Execution session does not match checkpoint patrol route",
          });
        }
      }

      const duplicate = await tx.patrolCheckpointEvent.findFirst({
        where: { tenantId, executionId, checkpointId: cp.id },
      });
      if (duplicate) {
        throw new ConflictException({
          code: "DUPLICATE_CHECKPOINT_SCAN",
          message: "Checkpoint has already been scanned in this patrol execution",
        });
      }

      const event = await tx.patrolCheckpointEvent.create({
        data: {
          tenantId,
          propertyId: cp.propertyId,
          executionId,
          checkpointId: cp.id,
          guardId: ctx.userId,
          status: input.status as PatrolCheckpointStatus,
          notes: input.notes ?? null,
          evidenceMediaId: input.evidenceMediaId ?? null,
          offlineCaptured: input.offlineCaptured,
          localTimestamp: input.localTimestamp ? new Date(input.localTimestamp) : null,
          verified: !input.offlineCaptured, // Offline captures remain unverified until supervisor/server reconciliation
          idempotencyKey: input.idempotencyKey ?? null,
        },
        include: { checkpoint: { select: { name: true, code: true } } },
      });

      this.secHelper.publishPropertySecurityEvent(tenantId, cp.propertyId, "security:patrol_checkpoint", {
        executionId,
        checkpointCode: cp.code,
        status: event.status,
      });

      return event;
    });
  }

  async completePatrolExecution(
    ctx: ServerAuthContext,
    executionId: string,
    notes?: string
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const exec = await tx.patrolExecution.findFirst({
        where: { id: executionId, tenantId, ...propertyScopeWhere(ctx) },
        include: {
          patrol: { include: { patrolRouteCheckpoints: { where: { isActive: true } } } },
          events: true,
        },
      });
      if (!exec) {
        throw new NotFoundException({ code: "PATROL_EXECUTION_NOT_FOUND", message: "Patrol execution not found" });
      }
      if (exec.status !== PatrolStatus.IN_PROGRESS) {
        throw new BadRequestException({
          code: "PATROL_NOT_IN_PROGRESS",
          message: `Cannot complete patrol execution in state ${exec.status}`,
        });
      }

      const scannedIds = new Set(exec.events.map((e) => e.checkpointId));
      const missed = exec.patrol.patrolRouteCheckpoints.filter((cp) => !scannedIds.has(cp.id));

      const updated = await tx.patrolExecution.update({
        where: { id: executionId },
        data: {
          status: PatrolStatus.COMPLETED,
          completedAt: new Date(),
          notes: notes ?? exec.notes,
        },
      });

      await tx.patrol.update({
        where: { id: exec.patrolId },
        data: { status: PatrolStatus.COMPLETED, actualEndAt: new Date() },
      });

      return {
        execution: updated,
        totalCheckpoints: exec.patrol.patrolRouteCheckpoints.length,
        completedCheckpoints: scannedIds.size,
        missedCheckpoints: missed.map((m) => ({ id: m.id, code: m.code, name: m.name })),
      };
    });
  }
}
