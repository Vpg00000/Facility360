import { ConflictException, ForbiddenException, Injectable } from "@nestjs/common";
import { Prisma } from "@facility360/database";
import { resolveMobileExperience } from "@facility360/mobile-sdk";
import { PERMISSIONS } from "@facility360/permissions";
import {
  attendanceCheckInSchema,
  MobileSyncBatchInput,
  RegisterMobileDeviceInput,
  submitChecklistSchema,
  submitHousekeepingLogSchema,
  submitMeterReadingSchema,
  updateWorkOrderSchema,
} from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";
import { HousekeepingService } from "../housekeeping/housekeeping.service";
import { OperationsSecurityService } from "../operations-security/operations-security.service";
import { WorkOrdersService } from "../work-orders/work-orders.service";
import { WorkforceService } from "../workforce/workforce.service";

@Injectable()
export class MobileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workOrdersService: WorkOrdersService,
    private readonly workforceService: WorkforceService,
    private readonly housekeepingService: HousekeepingService,
    private readonly opsSecService: OperationsSecurityService
  ) {}

  async registerDevice(ctx: ServerAuthContext, dto: RegisterMobileDeviceInput) {
    return this.prisma.withUser(ctx.userId, (tx) =>
      tx.userDevice.upsert({
        where: { pushToken: dto.pushToken },
        update: {
          userId: ctx.userId,
          platform: dto.platform,
          appVariant: dto.appVariant,
          deviceName: dto.deviceName,
          biometricEnabled: dto.biometricEnabled,
          lastSeenAt: new Date(),
        },
        create: {
          userId: ctx.userId,
          platform: dto.platform,
          appVariant: dto.appVariant,
          pushToken: dto.pushToken,
          deviceName: dto.deviceName,
          biometricEnabled: dto.biometricEnabled,
        },
      })
    );
  }

  async listDevices(ctx: ServerAuthContext) {
    return this.prisma.withUser(ctx.userId, (tx) =>
      tx.userDevice.findMany({
        where: { userId: ctx.userId },
        orderBy: { lastSeenAt: "desc" },
      })
    );
  }

  async getBootstrap(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const experienceInfo = resolveMobileExperience(ctx.roles);
    const propertyIdFilter =
      ctx.allowedPropertyIds !== null ? { id: { in: ctx.allowedPropertyIds } } : {};

    const [properties, devicesCount] = await Promise.all([
      this.prisma.withTenant(tenantId, (tx) =>
        tx.property.findMany({
          where: { tenantId, deletedAt: null, ...propertyIdFilter },
          select: { id: true, name: true, code: true, category: true, city: true, state: true },
          orderBy: { name: "asc" },
        })
      ),
      this.prisma.withUser(ctx.userId, (tx) =>
        tx.userDevice.count({ where: { userId: ctx.userId } })
      ),
    ]);

    return {
      userId: ctx.userId,
      email: ctx.email,
      tenantId,
      roles: ctx.roles,
      permissions: ctx.permissions,
      allowedPropertyIds: ctx.allowedPropertyIds,
      isAssignedResourceOnly: ctx.isAssignedResourceOnly,
      ...experienceInfo,
      properties,
      devicesCount,
    };
  }

  private assertPermission(ctx: ServerAuthContext, permission: string) {
    if (!ctx.permissions.includes(permission)) {
      throw new ForbiddenException(`Missing permission ${permission} for offline action.`);
    }
  }

  async processSyncBatch(ctx: ServerAuthContext, dto: MobileSyncBatchInput) {
    const tenantId = requireTenantId(ctx);
    const results: Array<{
      idempotencyKey: string;
      status: "APPLIED" | "DEDUPLICATED" | "CONFLICT" | "ERROR";
      result?: unknown;
      error?: string;
    }> = [];

    for (const mutation of dto.mutations) {
      const existing = await this.prisma.withTenant(tenantId, (tx) =>
        tx.mobileSyncReceipt.findUnique({
          where: {
            tenantId_idempotencyKey: { tenantId, idempotencyKey: mutation.idempotencyKey },
          },
        })
      );

      if (existing) {
        results.push({
          idempotencyKey: mutation.idempotencyKey,
          status: "DEDUPLICATED",
          result: existing.resultJson,
        });
        continue;
      }

      try {
        let actionResult: unknown;

        if (mutation.actionType === "ATTENDANCE_CHECKIN") {
          this.assertPermission(ctx, PERMISSIONS.ATTENDANCE_CHECKIN);
          const parsed = attendanceCheckInSchema.parse(mutation.payload);
          actionResult = await this.workforceService.checkIn(ctx, parsed);
        } else if (mutation.actionType === "WORK_ORDER_UPDATE") {
          this.assertPermission(ctx, PERMISSIONS.WORK_ORDER_EXECUTE);
          const workOrderId = String(mutation.payload.workOrderId ?? "");
          if (!workOrderId) {
            throw new Error("workOrderId is required for WORK_ORDER_UPDATE");
          }
          const parsed = updateWorkOrderSchema.parse(mutation.payload);
          actionResult = await this.workOrdersService.updateWorkOrder(ctx, workOrderId, parsed);
        } else if (mutation.actionType === "WORK_ORDER_CHECKLIST") {
          this.assertPermission(ctx, PERMISSIONS.WORK_ORDER_EXECUTE);
          const workOrderId = String(mutation.payload.workOrderId ?? "");
          if (!workOrderId) {
            throw new Error("workOrderId is required for WORK_ORDER_CHECKLIST");
          }
          const parsed = submitChecklistSchema.parse({
            ...mutation.payload,
            workOrderId,
            submittedById: ctx.userId,
          });
          actionResult = await this.workOrdersService.submitChecklist(
            ctx,
            parsed.workOrderId,
            parsed.items,
            parsed.submittedById
          );
        } else if (mutation.actionType === "METER_READING_SUBMIT") {
          this.assertPermission(ctx, PERMISSIONS.WORK_ORDER_EXECUTE);
          const meterRef = String(mutation.payload.meterId ?? mutation.payload.meterCode ?? "");
          const readingValue = Number(mutation.payload.readingValue);
          if (!meterRef || !Number.isFinite(readingValue)) {
            throw new Error("meterId and readingValue are required for METER_READING_SUBMIT");
          }
          const meter = await this.prisma.withTenant(tenantId, (tx) =>
            tx.maintenanceMeter.findFirst({
              where: {
                tenantId,
                OR: [{ id: meterRef }, { code: meterRef }],
              },
              select: { id: true },
            })
          );
          if (!meter) {
            throw new Error(`Meter not found: ${meterRef}`);
          }
          const parsed = submitMeterReadingSchema.parse({
            ...mutation.payload,
            meterId: meter.id,
            readingValue,
            readingAt: mutation.payload.readingAt ?? new Date().toISOString(),
          });
          actionResult = await this.workOrdersService.submitMeterReading(ctx, {
            meterId: parsed.meterId,
            readingValue: parsed.readingValue,
            readingAt: new Date(parsed.readingAt),
            source: parsed.source,
            notes: parsed.notes,
          });
        } else if (mutation.actionType === "HOUSEKEEPING_LOG") {
          this.assertPermission(ctx, PERMISSIONS.HOUSEKEEPING_EXECUTE);
          const parsed = submitHousekeepingLogSchema.parse(mutation.payload);
          actionResult = await this.housekeepingService.submitLog(ctx, parsed);
        } else if (mutation.actionType === "PATROL_SCAN") {
          this.assertPermission(ctx, PERMISSIONS.SECURITY_PATROL);
          const qrToken = String(mutation.payload.qrToken ?? "");
          const notes =
            typeof mutation.payload.notes === "string" ? mutation.payload.notes : undefined;
          if (!qrToken) {
            throw new Error("qrToken is required for PATROL_SCAN");
          }
          actionResult = await this.opsSecService.scanPatrolCheckpoint(ctx, qrToken, notes);
        }

        await this.prisma.withTenant(tenantId, async (tx) => {
          await tx.mobileSyncReceipt.create({
            data: {
              tenantId,
              userId: ctx.userId,
              idempotencyKey: mutation.idempotencyKey,
              actionType: mutation.actionType,
              status: "APPLIED",
              resultJson: actionResult as Prisma.InputJsonValue,
              clientTimestamp: new Date(mutation.clientTimestamp),
            },
          });
          await tx.auditLog.create({
            data: {
              tenantId,
              actorId: ctx.userId,
              action: `MOBILE_OFFLINE_SYNC_${mutation.actionType}`,
              entityType: "mobile_sync_receipts",
              metadata: { idempotencyKey: mutation.idempotencyKey },
            },
          });
        });

        results.push({
          idempotencyKey: mutation.idempotencyKey,
          status: "APPLIED",
          result: actionResult,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to apply offline mutation";
        const isConflict = err instanceof ForbiddenException || err instanceof ConflictException || message.includes("not found");
        results.push({
          idempotencyKey: mutation.idempotencyKey,
          status: isConflict ? "CONFLICT" : "ERROR",
          error: message,
        });
      }
    }

    return results;
  }
}
