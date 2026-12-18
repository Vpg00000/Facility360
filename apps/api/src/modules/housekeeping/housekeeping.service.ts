import crypto from "crypto";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { HousekeepingStatus, Prisma } from "@facility360/database";
import {
  CreateHousekeepingZoneInput,
  SubmitHousekeepingLogInput,
  VerifyHousekeepingLogInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";

@Injectable()
export class HousekeepingService {
  constructor(private readonly prisma: PrismaService) {}

  async listZones(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.housekeepingZone.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          property: { select: { id: true, name: true } },
          logs: { take: 5, orderBy: { completedAt: "desc" } },
        },
        orderBy: { name: "asc" },
      })
    );
  }

  async createZone(ctx: ServerAuthContext, input: CreateHousekeepingZoneInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const qrToken = `F360-HK-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.housekeepingZone.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          name: input.name,
          floorLabel: input.floorLabel,
          frequency: input.frequency,
          checklistTemplateJson: input.checklistTemplate as unknown as Prisma.InputJsonValue,
          qrToken,
        },
      })
    );
  }

  async submitLog(ctx: ServerAuthContext, input: SubmitHousekeepingLogInput) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const zone = await tx.housekeepingZone.findFirst({
        where: { id: input.zoneId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!zone) {
        throw new NotFoundException({ code: "ZONE_NOT_FOUND", message: "Housekeeping zone not found" });
      }

      // Every checklist template task must be reported; incomplete work is
      // recorded as PENDING for supervisor follow-up, never as COMPLETED.
      const template = Array.isArray(zone.checklistTemplateJson)
        ? (zone.checklistTemplateJson as unknown as string[])
        : [];
      const answered = new Set(input.checklistResults.map((r) => r.task));
      const missing = template.filter((t) => !answered.has(t));
      if (missing.length > 0) {
        throw new BadRequestException({
          code: "HK_CHECKLIST_INCOMPLETE",
          message: `Checklist missing ${missing.length} required item(s): ${missing.slice(0, 5).join(", ")}`,
        });
      }
      const allDone = input.checklistResults.every((r) => r.completed);

      return tx.housekeepingLog.create({
        data: {
          tenantId,
          zoneId: zone.id,
          staffId: ctx.userId,
          checklistResultsJson: input.checklistResults as unknown as Prisma.InputJsonValue,
          status: allDone ? HousekeepingStatus.COMPLETED : HousekeepingStatus.PENDING,
        },
      });
    });
  }

  async verifyLog(
    ctx: ServerAuthContext,
    logId: string,
    input: VerifyHousekeepingLogInput
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const log = await tx.housekeepingLog.findFirst({
        where: { id: logId, tenantId },
        include: { zone: true },
      });
      if (!log) {
        throw new NotFoundException({ code: "HK_LOG_NOT_FOUND", message: "Housekeeping log not found" });
      }
      assertPropertyAccess(ctx, log.zone.propertyId);

      if (log.status !== HousekeepingStatus.COMPLETED) {
        throw new ConflictException({
          code: "HK_LOG_NOT_COMPLETED",
          message: `Only COMPLETED housekeeping logs can be verified (current status: ${log.status}).`,
        });
      }
      if (log.staffId === ctx.userId) {
        throw new ForbiddenException({
          code: "HK_SELF_VERIFICATION_DENIED",
          message: "Staff members cannot verify their own housekeeping logs.",
        });
      }

      return tx.housekeepingLog.update({
        where: { id: logId },
        data: {
          status: HousekeepingStatus.VERIFIED,
          qualityScore: input.qualityScore,
          notes: input.notes ?? null,
          supervisorId: ctx.userId,
          verifiedAt: new Date(),
        },
      });
    });
  }
}
