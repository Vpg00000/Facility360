import crypto from "crypto";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { VisitorInviteStatus } from "@facility360/database";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
import { CreateVisitorInviteInput } from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class VisitorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService
  ) {}

  async createInvitation(ctx: ServerAuthContext, input: CreateVisitorInviteInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const validFrom = new Date(input.validFrom);
    const validTo = new Date(input.validTo);
    if (validTo <= validFrom) {
      throw new BadRequestException({
        code: "INVALID_TIME_WINDOW",
        message: "validTo must be after validFrom",
      });
    }

    const qrToken = `F360-VIS-${crypto.randomBytes(8).toString("hex").toUpperCase()}`;

    const invite = await this.prisma.withTenant(tenantId, async (tx) => {
      const prop = await tx.property.findFirst({
        where: { id: input.propertyId, tenantId, deletedAt: null },
      });
      if (!prop) {
        throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Property not found" });
      }

      return tx.visitorInvitation.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId ?? null,
          hostUserId: ctx.userId,
          visitorName: input.visitorName,
          visitorPhone: input.visitorPhone,
          purpose: input.purpose,
          vehicleNumber: input.vehicleNumber ?? null,
          qrToken,
          validFrom,
          validTo,
          status: VisitorInviteStatus.EXPECTED,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "VISITOR_INVITED",
      entityType: "VisitorInvitation",
      entityId: invite.id,
      metadata: { propertyId: input.propertyId },
    });

    return invite;
  }

  async listInvitations(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const isGateOrAdmin = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.VISITOR_CHECKIN,
      PERMISSIONS.OCCUPANT_READ,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.visitorInvitation.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(isGateOrAdmin ? {} : { hostUserId: ctx.userId }),
        },
        include: {
          property: { select: { id: true, name: true, code: true } },
          unit: { select: { id: true, unitNumber: true } },
          host: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
        orderBy: { createdAt: "desc" },
      })
    );
  }

  async verifyQrPass(ctx: ServerAuthContext, qrToken: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const invite = await tx.visitorInvitation.findFirst({
        where: { tenantId, qrToken, ...propertyScopeWhere(ctx) },
        include: {
          property: { select: { id: true, name: true } },
          unit: { select: { id: true, unitNumber: true } },
          host: { select: { id: true, profile: { select: { fullName: true } } } },
        },
      });
      if (!invite) {
        throw new NotFoundException({ code: "PASS_NOT_FOUND", message: "Visitor pass not found" });
      }
      const now = new Date();
      const isWithinWindow = now >= invite.validFrom && now <= invite.validTo;
      return { ...invite, isWithinWindow };
    });
  }

  async checkIn(ctx: ServerAuthContext, id: string) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const invite = await tx.visitorInvitation.findFirst({
        where: { id, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!invite) {
        throw new NotFoundException({ code: "VISITOR_NOT_FOUND", message: "Visitor invite not found" });
      }
      if (invite.status !== VisitorInviteStatus.EXPECTED) {
        throw new BadRequestException({
          code: "INVALID_VISITOR_STATE",
          message: `Cannot check in visitor with status ${invite.status}`,
        });
      }
      return tx.visitorInvitation.update({
        where: { id },
        data: {
          status: VisitorInviteStatus.CHECKED_IN,
          entryAt: new Date(),
          checkedInBy: ctx.userId,
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "VISITOR_CHECKED_IN",
      entityType: "VisitorInvitation",
      entityId: updated.id,
    });
    return updated;
  }

  async checkOut(ctx: ServerAuthContext, id: string) {
    const tenantId = requireTenantId(ctx);
    const updated = await this.prisma.withTenant(tenantId, async (tx) => {
      const invite = await tx.visitorInvitation.findFirst({
        where: { id, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!invite) {
        throw new NotFoundException({ code: "VISITOR_NOT_FOUND", message: "Visitor invite not found" });
      }
      if (invite.status !== VisitorInviteStatus.CHECKED_IN) {
        throw new BadRequestException({
          code: "INVALID_VISITOR_STATE",
          message: "Visitor must be CHECKED_IN before check-out",
        });
      }
      return tx.visitorInvitation.update({
        where: { id },
        data: {
          status: VisitorInviteStatus.CHECKED_OUT,
          exitAt: new Date(),
        },
      });
    });

    await this.auditService.record({
      tenantId,
      actorId: ctx.userId,
      action: "VISITOR_CHECKED_OUT",
      entityType: "VisitorInvitation",
      entityId: updated.id,
    });
    return updated;
  }
}
