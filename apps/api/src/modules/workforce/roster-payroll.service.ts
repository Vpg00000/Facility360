import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { assertPropertyAccess, requireTenantId } from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class RosterPayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  // ---- DUTY ROSTERS ----
  async listRosterEntries(ctx: ServerAuthContext, propertyId?: string, fromDate?: string, toDate?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workforceRosterEntry.findMany({
        where: {
          tenantId,
          ...(propertyId
            ? { propertyId }
            : ctx.allowedPropertyIds !== null
              ? { propertyId: { in: ctx.allowedPropertyIds } }
              : {}),
          ...(fromDate || toDate
            ? {
                rosterDate: {
                  ...(fromDate ? { gte: new Date(fromDate) } : {}),
                  ...(toDate ? { lte: new Date(toDate) } : {}),
                },
              }
            : {}),
        },
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              user: { select: { profile: { select: { fullName: true } } } },
            },
          },
        },
        orderBy: { rosterDate: "asc" },
      })
    );
  }

  async createRosterEntry(
    ctx: ServerAuthContext,
    input: { employeeId: string; propertyId: string; shiftId: string; rosterDate: string; notes?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);
    const rosterDate = new Date(input.rosterDate);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { id: input.employeeId, tenantId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee not found" });
      if (emp.lifecycleStatus === "SEPARATED" || emp.lifecycleStatus === "SUSPENDED") {
        throw new ConflictException({ code: "EMPLOYEE_INACTIVE", message: "Cannot roster inactive/separated employee" });
      }
      const shift = await tx.shift.findFirst({ where: { id: input.shiftId, tenantId, propertyId: input.propertyId } });
      if (!shift) throw new NotFoundException({ code: "SHIFT_NOT_FOUND", message: "Shift not found for property" });

      const conflict = await tx.workforceRosterEntry.findFirst({
        where: {
          tenantId,
          employeeId: input.employeeId,
          rosterDate,
          status: { in: ["SCHEDULED", "PUBLISHED"] },
        },
      });
      if (conflict) {
        throw new ConflictException({
          code: "ROSTER_CONFLICT",
          message: "Employee is already rostered on this date",
        });
      }

      return tx.workforceRosterEntry.create({
        data: {
          tenantId,
          employeeId: input.employeeId,
          propertyId: input.propertyId,
          shiftId: input.shiftId,
          rosterDate,
          status: "SCHEDULED",
          notes: input.notes ?? null,
          createdById: ctx.userId,
        },
      });
    });
  }

  async publishRoster(ctx: ServerAuthContext, propertyId: string, fromDate: string, toDate: string) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.workforceRosterEntry.updateMany({
        where: {
          tenantId,
          propertyId,
          status: "SCHEDULED",
          rosterDate: { gte: new Date(fromDate), lte: new Date(toDate) },
        },
        data: { status: "PUBLISHED", publishedAt: new Date() },
      })
    );
  }

  // ---- ATTENDANCE CORRECTIONS ----
  async listCorrections(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.attendanceCorrectionRequest.findMany({
        where: { tenantId },
        include: { employee: { select: { id: true, employeeCode: true } } },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async submitCorrection(
    ctx: ServerAuthContext,
    input: { attendanceRecordId: string; requestedCheckInAt?: string; requestedCheckOutAt?: string; reason: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { tenantId, userId: ctx.userId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee profile not found" });

      const att = await tx.attendanceRecord.findFirst({
        where: { id: input.attendanceRecordId, tenantId, employeeId: emp.id },
      });
      if (!att) throw new NotFoundException({ code: "ATTENDANCE_NOT_FOUND", message: "Attendance record not found" });

      return tx.attendanceCorrectionRequest.create({
        data: {
          tenantId,
          employeeId: emp.id,
          attendanceRecordId: att.id,
          requestedCheckInAt: input.requestedCheckInAt ? new Date(input.requestedCheckInAt) : null,
          requestedCheckOutAt: input.requestedCheckOutAt ? new Date(input.requestedCheckOutAt) : null,
          reason: input.reason,
        },
      });
    });
  }

  async reviewCorrection(
    ctx: ServerAuthContext,
    correctionId: string,
    decision: "APPROVED" | "REJECTED",
    reviewNotes?: string
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const corr = await tx.attendanceCorrectionRequest.findFirst({ where: { id: correctionId, tenantId } });
      if (!corr) throw new NotFoundException({ code: "CORRECTION_NOT_FOUND", message: "Correction request not found" });
      if (corr.status !== "SUBMITTED") {
        throw new ConflictException({ code: "CORRECTION_ALREADY_REVIEWED", message: "Correction already reviewed" });
      }
      const emp = await tx.employee.findFirst({ where: { id: corr.employeeId, tenantId } });
      if (emp && emp.userId === ctx.userId) {
        throw new ForbiddenException({ code: "SELF_APPROVAL_DENIED", message: "Cannot approve your own attendance correction" });
      }

      const updated = await tx.attendanceCorrectionRequest.update({
        where: { id: correctionId },
        data: {
          status: decision,
          reviewedById: ctx.userId,
          reviewedAt: new Date(),
          reviewNotes: reviewNotes ?? null,
        },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: `ATTENDANCE_CORRECTION_${decision}`,
        entityType: "AttendanceCorrectionRequest",
        entityId: correctionId,
        metadata: { attendanceRecordId: corr.attendanceRecordId },
      });
      return updated;
    });
  }

  // ---- BIOMETRIC & HARDWARE DEVICE BOUNDARY ----
  async listDevices(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.attendanceDevice.findMany({
        where: {
          tenantId,
          ...(propertyId
            ? { propertyId }
            : ctx.allowedPropertyIds !== null
              ? { propertyId: { in: ctx.allowedPropertyIds } }
              : {}),
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async registerDevice(
    ctx: ServerAuthContext,
    input: { propertyId: string; providerKey: string; deviceCode: string; name: string; locationLabel?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.attendanceDevice.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          providerKey: input.providerKey,
          deviceCode: input.deviceCode,
          name: input.name,
          locationLabel: input.locationLabel ?? null,
          status: "UNCONFIGURED",
        },
      })
    );
  }

  async ingestDeviceEvent(
    ctx: ServerAuthContext,
    input: { deviceCode: string; employeeCode: string; eventType: "CHECK_IN" | "CHECK_OUT"; eventTimestamp: string }
  ) {
    const tenantId = requireTenantId(ctx);
    const ts = new Date(input.eventTimestamp);
    if (Number.isNaN(ts.getTime())) {
      throw new BadRequestException({ code: "INVALID_TIMESTAMP", message: "Invalid eventTimestamp" });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const device = await tx.attendanceDevice.findUnique({
        where: { tenantId_deviceCode: { tenantId, deviceCode: input.deviceCode } },
      });
      if (!device) throw new NotFoundException({ code: "DEVICE_NOT_FOUND", message: "Attendance device not found" });
      assertPropertyAccess(ctx, device.propertyId);

      const emp = await tx.employee.findUnique({
        where: { tenantId_employeeCode: { tenantId, employeeCode: input.employeeCode } },
      });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee not found for device event" });
      if (emp.lifecycleStatus === "SEPARATED" || emp.lifecycleStatus === "SUSPENDED") {
        throw new ConflictException({ code: "EMPLOYEE_INACTIVE", message: "Separated/suspended employee cannot punch in" });
      }

      await tx.attendanceDevice.update({
        where: { id: device.id },
        data: { status: "CONNECTED", lastHeartbeatAt: new Date() },
      });

      if (input.eventType === "CHECK_IN") {
        const dup = await tx.attendanceRecord.findFirst({
          where: { tenantId, employeeId: emp.id, checkInAt: ts },
        });
        if (dup) {
          throw new ConflictException({ code: "DUPLICATE_DEVICE_EVENT", message: "Duplicate device check-in event" });
        }
        return tx.attendanceRecord.create({
          data: {
            tenantId,
            employeeId: emp.id,
            propertyId: device.propertyId,
            checkInAt: ts,
            verificationMethod: "BIOMETRIC",
            withinGeofence: true,
            status: "CHECKED_IN",
          },
        });
      }

      const openRecord = await tx.attendanceRecord.findFirst({
        where: { tenantId, employeeId: emp.id, propertyId: device.propertyId, checkOutAt: null },
        orderBy: { checkInAt: "desc" },
      });
      if (!openRecord) {
        throw new ConflictException({ code: "NO_OPEN_CHECKIN", message: "No open check-in record for device check-out" });
      }
      return tx.attendanceRecord.update({
        where: { id: openRecord.id },
        data: { checkOutAt: ts, status: "CHECKED_OUT" },
      });
    });
  }

  // ---- HOLIDAY CALENDARS & LEAVE BALANCES ----
  async listHolidays(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.holidayCalendar.findMany({
        where: {
          tenantId,
          ...(propertyId ? { OR: [{ propertyId }, { propertyId: null }] } : {}),
        },
        orderBy: { holidayDate: "asc" },
      })
    );
  }

  async createHoliday(
    ctx: ServerAuthContext,
    input: { propertyId?: string; holidayDate: string; name: string; category?: string; isOptional?: boolean }
  ) {
    const tenantId = requireTenantId(ctx);
    if (input.propertyId) assertPropertyAccess(ctx, input.propertyId);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.holidayCalendar.create({
        data: {
          tenantId,
          propertyId: input.propertyId ?? null,
          holidayDate: new Date(input.holidayDate),
          name: input.name,
          category: input.category ?? "PUBLIC",
          isOptional: Boolean(input.isOptional),
        },
      })
    );
  }

  async getLeaveBalances(ctx: ServerAuthContext, employeeId: string, year = new Date().getFullYear()) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.leaveBalanceLedger.findMany({
        where: { tenantId, employeeId, year },
        orderBy: { leaveType: "asc" },
      })
    );
  }

  async creditLeaveBalance(
    ctx: ServerAuthContext,
    input: { employeeId: string; leaveType: string; year: number; accruedDays: number }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.leaveBalanceLedger.findUnique({
        where: {
          tenantId_employeeId_leaveType_year: {
            tenantId,
            employeeId: input.employeeId,
            leaveType: input.leaveType,
            year: input.year,
          },
        },
      });
      if (existing) {
        const nextAccrued = Number(existing.accruedDays) + input.accruedDays;
        const nextClosing =
          Number(existing.openingDays) + nextAccrued + Number(existing.adjustedDays) - Number(existing.usedDays);
        return tx.leaveBalanceLedger.update({
          where: { id: existing.id },
          data: { accruedDays: nextAccrued, closingDays: nextClosing },
        });
      }
      return tx.leaveBalanceLedger.create({
        data: {
          tenantId,
          employeeId: input.employeeId,
          leaveType: input.leaveType,
          year: input.year,
          openingDays: 0,
          accruedDays: input.accruedDays,
          usedDays: 0,
          adjustedDays: 0,
          closingDays: input.accruedDays,
        },
      });
    });
  }

  // ---- TIMESHEETS ----
  async listTimesheets(ctx: ServerAuthContext, employeeId?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.timesheetEntry.findMany({
        where: { tenantId, ...(employeeId ? { employeeId } : {}) },
        orderBy: { workDate: "desc" },
        take: 100,
      })
    );
  }

  async submitTimesheet(
    ctx: ServerAuthContext,
    input: { propertyId: string; workOrderId?: string; workDate: string; minutes: number; workCategory?: string; notes?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);
    if (!Number.isInteger(input.minutes) || input.minutes <= 0 || input.minutes > 1440) {
      throw new BadRequestException({ code: "INVALID_MINUTES", message: "Timesheet minutes must be between 1 and 1440" });
    }
    return this.prisma.withTenant(tenantId, async (tx) => {
      const emp = await tx.employee.findFirst({ where: { tenantId, userId: ctx.userId } });
      if (!emp) throw new NotFoundException({ code: "EMPLOYEE_NOT_FOUND", message: "Employee profile not found" });
      return tx.timesheetEntry.create({
        data: {
          tenantId,
          employeeId: emp.id,
          propertyId: input.propertyId,
          workOrderId: input.workOrderId ?? null,
          workDate: new Date(input.workDate),
          minutes: input.minutes,
          workCategory: input.workCategory ?? "GENERAL",
          notes: input.notes ?? null,
          status: "SUBMITTED",
        },
      });
    });
  }

  async approveTimesheet(ctx: ServerAuthContext, timesheetId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const entry = await tx.timesheetEntry.findFirst({ where: { id: timesheetId, tenantId } });
      if (!entry) throw new NotFoundException({ code: "TIMESHEET_NOT_FOUND", message: "Timesheet entry not found" });
      assertPropertyAccess(ctx, entry.propertyId);
      const emp = await tx.employee.findFirst({ where: { id: entry.employeeId, tenantId } });
      if (emp && emp.userId === ctx.userId) {
        throw new ForbiddenException({ code: "SELF_APPROVAL_DENIED", message: "Cannot approve your own timesheet" });
      }
      return tx.timesheetEntry.update({
        where: { id: timesheetId },
        data: { status: "APPROVED", approvedById: ctx.userId, approvedAt: new Date() },
      });
    });
  }

  // ---- PAYROLL PERIODS & PAYROLL-READY EXPORT ----
  async listPayrollPeriods(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.payrollPeriod.findMany({
        where: { tenantId },
        include: { _count: { select: { inputs: true } } },
        orderBy: { periodStart: "desc" },
      })
    );
  }

  async createPayrollPeriod(
    ctx: ServerAuthContext,
    input: { code: string; periodStart: string; periodEnd: string; cutoffDate: string }
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.payrollPeriod.create({
        data: {
          tenantId,
          code: input.code.trim().toUpperCase(),
          periodStart: new Date(input.periodStart),
          periodEnd: new Date(input.periodEnd),
          cutoffDate: new Date(input.cutoffDate),
          status: "OPEN",
        },
      })
    );
  }

  async preparePayrollInputs(ctx: ServerAuthContext, periodId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const period = await tx.payrollPeriod.findFirst({ where: { id: periodId, tenantId } });
      if (!period) throw new NotFoundException({ code: "PAYROLL_PERIOD_NOT_FOUND", message: "Payroll period not found" });
      if (period.status === "CLOSED" || period.status === "EXPORTED") {
        throw new ConflictException({ code: "PAYROLL_PERIOD_LOCKED", message: "Cannot modify a locked/exported payroll period" });
      }

      const employees = await tx.employee.findMany({
        where: { tenantId, lifecycleStatus: { not: "SEPARATED" } },
      });

      const createdInputs = [];
      for (const emp of employees) {
        const [attCount, otAgg, tsAgg] = await Promise.all([
          tx.attendanceRecord.count({
            where: {
              tenantId,
              employeeId: emp.id,
              checkInAt: { gte: period.periodStart, lte: period.periodEnd },
            },
          }),
          tx.overtimeRequest.aggregate({
            where: {
              tenantId,
              employeeId: emp.id,
              status: "APPROVED",
              workDate: { gte: period.periodStart, lte: period.periodEnd },
            },
            _sum: { minutes: true },
          }),
          tx.timesheetEntry.aggregate({
            where: {
              tenantId,
              employeeId: emp.id,
              status: "APPROVED",
              workDate: { gte: period.periodStart, lte: period.periodEnd },
            },
            _sum: { minutes: true },
          }),
        ]);

        const record = await tx.payrollInputRecord.upsert({
          where: {
            tenantId_payrollPeriodId_employeeId: {
              tenantId,
              payrollPeriodId: period.id,
              employeeId: emp.id,
            },
          },
          update: {
            presentDays: attCount,
            overtimeMinutes: otAgg._sum.minutes ?? 0,
            timesheetMinutes: tsAgg._sum.minutes ?? 0,
          },
          create: {
            tenantId,
            payrollPeriodId: period.id,
            employeeId: emp.id,
            presentDays: attCount,
            overtimeMinutes: otAgg._sum.minutes ?? 0,
            timesheetMinutes: tsAgg._sum.minutes ?? 0,
          },
        });
        createdInputs.push(record);
      }

      await tx.payrollPeriod.update({ where: { id: period.id }, data: { status: "REVIEW" } });
      return { periodId: period.id, employeeCount: createdInputs.length, inputs: createdInputs };
    });
  }

  async exportPayrollPeriod(ctx: ServerAuthContext, periodId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const period = await tx.payrollPeriod.findFirst({
        where: { id: periodId, tenantId },
        include: {
          inputs: {
            include: {
              employee: {
                select: {
                  id: true,
                  employeeCode: true,
                  department: true,
                  designation: true,
                  workforceCategory: true,
                },
              },
            },
          },
        },
      });
      if (!period) throw new NotFoundException({ code: "PAYROLL_PERIOD_NOT_FOUND", message: "Payroll period not found" });
      if (period.status === "CLOSED") {
        throw new ConflictException({ code: "PAYROLL_PERIOD_CLOSED", message: "Payroll period is already closed" });
      }

      const updated = await tx.payrollPeriod.update({
        where: { id: period.id },
        data: { status: "EXPORTED", exportedAt: new Date(), exportedById: ctx.userId },
      });

      await this.auditService.record({
        tenantId,
        actorId: ctx.userId,
        action: "PAYROLL_PERIOD_EXPORTED",
        entityType: "PayrollPeriod",
        entityId: period.id,
        metadata: { code: period.code, rowCount: period.inputs.length },
      });

      return {
        period: updated,
        integrationStatus: "CONFIGURATION_REQUIRED",
        note: "Payroll-ready export generated. External payroll provider payout remains separate.",
        rows: period.inputs,
      };
    });
  }

  // ---- EMPLOYEE SELF-SERVICE ----
  async getSelfServiceSummary(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const employee = await tx.employee.findFirst({
        where: { tenantId, userId: ctx.userId },
        include: {
          deployments: { where: { status: "ACTIVE" } },
          leaveBalances: true,
          trainings: { orderBy: { trainingDate: "desc" }, take: 10 },
          skills: true,
        },
      });
      if (!employee) {
        return { employee: null, recentAttendance: [], upcomingRoster: [] };
      }
      const [recentAttendance, upcomingRoster] = await Promise.all([
        tx.attendanceRecord.findMany({
          where: { tenantId, employeeId: employee.id },
          orderBy: { checkInAt: "desc" },
          take: 14,
        }),
        tx.workforceRosterEntry.findMany({
          where: { tenantId, employeeId: employee.id, rosterDate: { gte: new Date(Date.now() - 86400_000) } },
          orderBy: { rosterDate: "asc" },
          take: 14,
        }),
      ]);
      return { employee, recentAttendance, upcomingRoster };
    });
  }
}
