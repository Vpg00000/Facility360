import crypto from "crypto";
import { Injectable, NotFoundException } from "@nestjs/common";
import { ComplaintPriority, Prisma, SosStatus } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import {
  CreatePatrolCheckpointInput,
  CreateSlaPolicyInput,
  CreateSosEventInput,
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
export class OperationsSecurityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  // ---- SLA POLICIES ----
  async listSlaPolicies(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.slaPolicy.findMany({ where: { tenantId }, orderBy: { priority: "asc" } })
    );
  }

  async createSlaPolicy(ctx: ServerAuthContext, input: CreateSlaPolicyInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.slaPolicy.upsert({
        where: {
          tenantId_targetType_priority: {
            tenantId,
            targetType: input.targetType,
            priority: input.priority as ComplaintPriority,
          },
        },
        update: {
          name: input.name,
          code: input.code,
          description: input.description,
          timezone: input.timezone,
          firstResponseTargetMinutes: input.firstResponseTargetMinutes,
          resolutionTargetMinutes: input.resolutionTargetMinutes,
          acknowledgementTargetMinutes: input.acknowledgementTargetMinutes,
          assignmentTargetMinutes: input.assignmentTargetMinutes,
          pauseRulesJson: input.pauseRulesJson === undefined ? undefined : (input.pauseRulesJson as Prisma.InputJsonValue),
          escalationRulesJson: input.escalationRulesJson === undefined ? undefined : (input.escalationRulesJson as Prisma.InputJsonValue),
          warningThresholdsJson: input.warningThresholdsJson === undefined ? undefined : (input.warningThresholdsJson as Prisma.InputJsonValue),
        },
        create: {
          tenantId,
          name: input.name,
          code: input.code,
          targetType: input.targetType,
          priority: input.priority as ComplaintPriority,
          description: input.description,
          timezone: input.timezone,
          firstResponseTargetMinutes: input.firstResponseTargetMinutes,
          resolutionTargetMinutes: input.resolutionTargetMinutes,
          acknowledgementTargetMinutes: input.acknowledgementTargetMinutes,
          assignmentTargetMinutes: input.assignmentTargetMinutes,
          pauseRulesJson: input.pauseRulesJson === undefined ? undefined : (input.pauseRulesJson as Prisma.InputJsonValue),
          escalationRulesJson: input.escalationRulesJson === undefined ? undefined : (input.escalationRulesJson as Prisma.InputJsonValue),
          warningThresholdsJson: input.warningThresholdsJson === undefined ? undefined : (input.warningThresholdsJson as Prisma.InputJsonValue),
        },
      })
    );
  }

  // ---- PATROLS ----
  async listCheckpoints(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.patrolCheckpoint.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          logs: { take: 5, orderBy: { scannedAt: "desc" } },
        },
      })
    );
  }

  async createCheckpoint(ctx: ServerAuthContext, input: CreatePatrolCheckpointInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);
    const qrToken = `F360-PTL-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.patrolCheckpoint.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          name: input.name,
          locationLabel: input.locationLabel,
          qrToken,
        },
      })
    );
  }

  async scanPatrolCheckpoint(ctx: ServerAuthContext, qrToken: string, notes?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const cp = await tx.patrolCheckpoint.findFirst({
        where: { tenantId, qrToken, ...propertyScopeWhere(ctx) },
      });
      if (!cp) {
        throw new NotFoundException({ code: "CHECKPOINT_NOT_FOUND", message: "Patrol checkpoint QR not found" });
      }
      return tx.patrolLog.create({
        data: {
          tenantId,
          checkpointId: cp.id,
          guardId: ctx.userId,
          notes: notes ?? null,
        },
        include: { checkpoint: { select: { name: true, locationLabel: true } } },
      });
    });
  }

  // ---- SOS EVENTS ----
  async listSosEvents(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    const canMonitorAllSos = ctx.permissions.includes(PERMISSIONS.SOS_MANAGE);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.sosEvent.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(canMonitorAllSos ? {} : { triggeredById: ctx.userId }),
        },
        include: {
          property: { select: { id: true, name: true } },
          triggeredBy: { select: { id: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async triggerSos(ctx: ServerAuthContext, input: CreateSosEventInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const sos = await this.prisma.withTenant(tenantId, async (tx) =>
      tx.sosEvent.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          triggeredById: ctx.userId,
          locationLabel: input.locationLabel,
          message: input.message,
          status: SosStatus.ACTIVE,
        },
      })
    );

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "SOS_TRIGGERED",
      entityType: "SosEvent",
      entityId: sos.id,
      metadata: { propertyId: input.propertyId, locationLabel: input.locationLabel },
    });

    return sos;
  }

  async updateSosStatus(ctx: ServerAuthContext, id: string, status: SosStatus) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const sos = await tx.sosEvent.findFirst({
        where: { id, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!sos) {
        throw new NotFoundException({ code: "SOS_NOT_FOUND", message: "SOS event not found" });
      }
      return tx.sosEvent.update({
        where: { id },
        data: {
          status,
          ...(status === SosStatus.ACKNOWLEDGED ? { acknowledgedById: ctx.userId } : {}),
          ...(status === SosStatus.RESOLVED ? { resolvedAt: new Date() } : {}),
        },
      });
    });
  }
}
