import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { AttendanceStatus, ScopeType, UserStatus } from "@facility360/database";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
import {
  AttendanceCheckInInput,
  CreateEmployeeInput,
  CreateShiftInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuthorizationService } from "../auth/authorization.service";
import { hashPassword, normalizeEmail, normalizePhone } from "../auth/password-policy.util";
import { TokenVerificationService } from "../auth/token-verification.service";

function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

@Injectable()
export class WorkforceService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly tokenVerification?: TokenVerificationService,
    @Optional() private readonly authorizationService?: AuthorizationService
  ) {}

  async listEmployees(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const canManageHr = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.WORKFORCE_MANAGE,
      PERMISSIONS.EMPLOYEE_SALARY_READ,
    ]);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.employee.findMany({
        where: {
          tenantId,
          ...(ctx.allowedPropertyIds !== null
            ? { primaryPropertyId: { in: ctx.allowedPropertyIds } }
            : {}),
          ...(!canManageHr && ctx.isSelfScopedOnly ? { userId: ctx.userId } : {}),
        },
        include: {
          user: {
            select: {
              id: true,
              email: canManageHr,
              phone: canManageHr,
              profile: { select: { fullName: true } },
            },
          },
        },
        orderBy: { employeeCode: "asc" },
      })
    );
  }

  async createEmployee(ctx: ServerAuthContext, input: CreateEmployeeInput) {
    const tenantId = requireTenantId(ctx);
    if (input.primaryPropertyId) assertPropertyAccess(ctx, input.primaryPropertyId);
    if (this.authorizationService) {
      await this.authorizationService.assertCallerCanDelegateRoleOrPermissions(ctx, {
        roleCode: input.roleCode,
        scopeType: input.primaryPropertyId ? ScopeType.PROPERTY : ScopeType.ORGANISATION,
        scopeEntityId: input.primaryPropertyId ?? null,
      });
    }

    const email = normalizeEmail(input.email);
    const phoneNormalized = input.phone ? normalizePhone(input.phone) : null;
    const tempHash = await hashPassword(crypto.randomBytes(24).toString("hex"));

    const result = await this.prisma.withTenant(tenantId, async (tx) => {
      const existingCode = await tx.employee.findUnique({
        where: { tenantId_employeeCode: { tenantId, employeeCode: input.employeeCode } },
      });
      if (existingCode) {
        throw new ConflictException({
          code: "EMPLOYEE_CODE_EXISTS",
          message: "Employee code already exists",
        });
      }

      let createdNewUser = false;
      let user = await tx.user.findUnique({ where: { email } });
      if (!user) {
        user = await tx.user.create({
          data: {
            email,
            emailNormalized: email,
            phone: input.phone,
            phoneNormalized,
            passwordHash: tempHash,
            status: UserStatus.PENDING_ACTIVATION,
            profile: {
              create: { fullName: input.fullName, preferredLocale: "en-IN", timezone: "Asia/Kolkata" },
            },
          },
        });
        createdNewUser = true;
      }

      await tx.organisationMember.upsert({
        where: { tenantId_userId: { tenantId, userId: user.id } },
        update: {},
        create: { tenantId, userId: user.id, memberType: "WORKFORCE", createdBy: ctx.userId },
      });

      const role = await tx.role.findFirst({ where: { tenantId: null, code: input.roleCode } });
      if (role) {
        const assignment = await tx.userRoleAssignment.upsert({
          where: { tenantId_userId_roleId: { tenantId, userId: user.id, roleId: role.id } },
          update: { isActive: true, revokedAt: null },
          create: { tenantId, userId: user.id, roleId: role.id, assignedBy: ctx.userId },
        });
        const targetScopeType = input.primaryPropertyId
          ? ScopeType.PROPERTY
          : ScopeType.ORGANISATION;
        const targetEntityId = input.primaryPropertyId ?? tenantId;
        const existingScope = await tx.accessScope.findFirst({
          where: {
            assignmentId: assignment.id,
            scopeType: targetScopeType,
            scopeEntityId: targetEntityId,
          },
        });
        if (!existingScope) {
          await tx.accessScope.create({
            data: {
              tenantId,
              assignmentId: assignment.id,
              scopeType: targetScopeType,
              scopeEntityId: targetEntityId,
            },
          });
        }
      }

      const employee = await tx.employee.create({
        data: {
          tenantId,
          userId: user.id,
          employeeCode: input.employeeCode,
          department: input.department,
          designation: input.designation,
          primaryPropertyId: input.primaryPropertyId ?? null,
        },
        include: { user: { select: { id: true, email: true, status: true, profile: { select: { fullName: true } } } } },
      });
      return { employee, user, createdNewUser };
    });

    await this.authorizationService?.invalidateUserAccess(result.user.id, tenantId);

    if (
      (result.createdNewUser ||
        result.user.status === UserStatus.PENDING_ACTIVATION ||
        result.user.status === UserStatus.INVITED) &&
      this.tokenVerification
    ) {
      const activation = await this.tokenVerification.issueActivationForUser({
        userId: result.user.id,
        email: result.user.email,
        tenantId,
        createdBy: ctx.userId,
      });
      return {
        ...result.employee,
        activationStatus: "PENDING_ACTIVATION",
        deliveryStatus: activation.deliveryStatus,
        ...(activation.devPreviewToken ? { devActivationToken: activation.devPreviewToken } : {}),
      };
    }

    return result.employee;
  }

  async listShifts(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.shift.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: { property: { select: { id: true, name: true } } },
      })
    );
  }

  async createShift(ctx: ServerAuthContext, input: CreateShiftInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.shift.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          name: input.name,
          startTime: input.startTime,
          endTime: input.endTime,
          geofenceLat: input.geofenceLat ?? null,
          geofenceLng: input.geofenceLng ?? null,
          geofenceRadiusMeters: input.geofenceRadiusMeters,
        },
      })
    );
  }

  async checkIn(ctx: ServerAuthContext, input: AttendanceCheckInInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const employee = await tx.employee.findFirst({
        where: { tenantId, userId: ctx.userId },
      });
      if (!employee) {
        throw new NotFoundException({
          code: "EMPLOYEE_PROFILE_NOT_FOUND",
          message: "No workforce employee profile linked to your account",
        });
      }

      const open = await tx.attendanceRecord.findFirst({
        where: { tenantId, employeeId: employee.id, checkOutAt: null, status: { in: [AttendanceStatus.CHECKED_IN, AttendanceStatus.FLAGGED] } },
        orderBy: { checkInAt: "desc" },
      });
      if (open) {
        throw new ConflictException({
          code: "ATTENDANCE_ALREADY_OPEN",
          message: "Already checked in — check out before starting a new shift",
        });
      }

      // Honest verification: GEO requires real device coordinates, and only a
      // shift with a configured geofence can produce a verified check-in.
      // MANUAL/QR are legitimate non-geo methods and are never geo-verified.
      const wantsGeo = input.verificationMethod === "GEO";
      if (wantsGeo && (input.geoLat === undefined || input.geoLng === undefined)) {
        throw new BadRequestException({
          code: "GEO_COORDINATES_REQUIRED",
          message: "GEO check-in requires device coordinates — use MANUAL or QR check-in otherwise",
        });
      }
      const shift = input.shiftId
        ? await tx.shift.findFirst({ where: { id: input.shiftId, tenantId, propertyId: input.propertyId } })
        : null;
      if (input.shiftId && !shift) throw new NotFoundException({ code: "SHIFT_NOT_FOUND", message: "Shift not found for this property" });

      let withinGeofence = false;
      if (wantsGeo && shift?.geofenceLat != null && shift?.geofenceLng != null && shift.geofenceRadiusMeters > 0) {
        const dist = haversineMeters(
          Number(shift.geofenceLat),
          Number(shift.geofenceLng),
          input.geoLat!,
          input.geoLng!
        );
        withinGeofence = dist <= shift.geofenceRadiusMeters;
      }
      const status = wantsGeo && !withinGeofence ? AttendanceStatus.FLAGGED : AttendanceStatus.CHECKED_IN;

      return tx.attendanceRecord.create({
        data: {
          tenantId,
          employeeId: employee.id,
          propertyId: input.propertyId,
          shiftId: input.shiftId ?? null,
          geoLat: input.geoLat ?? null,
          geoLng: input.geoLng ?? null,
          verificationMethod: input.verificationMethod,
          withinGeofence,
          status,
        },
      });
    });
  }

  async checkOut(ctx: ServerAuthContext, recordId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const rec = await tx.attendanceRecord.findFirst({
        where: { id: recordId, tenantId },
        include: { employee: true },
      });
      if (!rec) {
        throw new NotFoundException({ code: "ATTENDANCE_NOT_FOUND", message: "Attendance record not found" });
      }
      if (rec.employee.userId !== ctx.userId) {
        throw new BadRequestException({ code: "SELF_CHECKOUT_ONLY", message: "Can only check out your own shift" });
      }
      return tx.attendanceRecord.update({
        where: { id: recordId },
        data: { checkOutAt: new Date(), status: AttendanceStatus.CHECKED_OUT },
      });
    });
  }

  async listAttendance(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const canViewAll = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.WORKFORCE_READ,
      PERMISSIONS.WORKFORCE_MANAGE,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.attendanceRecord.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(canViewAll ? {} : { employee: { userId: ctx.userId } }),
        },
        include: {
          employee: {
            select: {
              employeeCode: true,
              department: true,
              user: { select: { profile: { select: { fullName: true } } } },
            },
          },
          shift: { select: { name: true } },
        },
        orderBy: { checkInAt: "desc" },
      })
    );
  }
}
