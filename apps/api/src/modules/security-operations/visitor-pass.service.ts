import crypto from "crypto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  DeliveryCategory,
  DeliveryStatus,
  HandoverMethod,
  Prisma,
  SecurityAuditEventType,
  ServiceVisitStatus,
  ServiceVisitType,
  VisitorCategory,
  VisitorStatus,
  WalkInApprovalStatus,
} from "@facility360/database";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
import {
  CreateDeliveryInput,
  CreateServiceVisitInput,
  CreateVisitorPassInput,
  CreateWalkInVisitorInput,
  DeliveryActionInput,
  ServiceVisitTransitionInput,
  VerifyPassScanInput,
  VisitorDecisionInput,
  WalkInDecisionInput,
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
export class VisitorPassService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secHelper: SecurityAuditHelper
  ) {}

  // ── 1. PRE-REGISTERED VISITOR PASSES ─────────────────────────────────────

  async createVisitorPass(ctx: ServerAuthContext, input: CreateVisitorPassInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const validFrom = new Date(input.validFrom);
    const validTo = new Date(input.validTo);
    if (validTo <= validFrom) {
      throw new BadRequestException({
        code: "INVALID_TIME_WINDOW",
        message: "validTo must be strictly after validFrom",
      });
    }

    const qrToken = this.secHelper.mintSecurePassToken(tenantId, input.propertyId);
    const canPreApprove = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.VISITOR_APPROVE,
      PERMISSIONS.PROPERTY_UPDATE,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const prop = await tx.property.findFirst({
        where: { id: input.propertyId, tenantId, deletedAt: null },
      });
      if (!prop) {
        throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Property not found" });
      }

      if (input.unitId) {
        const unit = await tx.unit.findFirst({
          where: { id: input.unitId, tenantId, floor: { building: { propertyId: input.propertyId } } },
        });
        if (!unit) {
          throw new NotFoundException({ code: "UNIT_NOT_FOUND", message: "Unit not found in property" });
        }
      }

      if (input.gateId) {
        const gate = await tx.gate.findFirst({
          where: { id: input.gateId, tenantId, propertyId: input.propertyId, deletedAt: null },
        });
        if (!gate) {
          throw new NotFoundException({ code: "GATE_NOT_FOUND", message: "Gate not found in property" });
        }
      }

      const policy = await tx.propertySecurityPolicy.findFirst({
        where: { tenantId, OR: [{ propertyId: input.propertyId }, { propertyId: null }] },
        orderBy: { propertyId: "desc" },
      });
      const visitorCfg = (policy?.visitorPolicyJson as Record<string, unknown> | null) ?? {};
      const requiresSupervisorApproval = Boolean(visitorCfg.requireSupervisorApproval);

      const initialStatus: VisitorStatus = input.saveAsDraft
        ? VisitorStatus.DRAFT
        : requiresSupervisorApproval && !canPreApprove
          ? VisitorStatus.PENDING_APPROVAL
          : VisitorStatus.APPROVED;

      const pass = await tx.visitorPass.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId ?? null,
          gateId: input.gateId ?? null,
          visitorName: input.visitorName,
          visitorPhone: input.visitorPhone ?? null,
          visitorEmail: input.visitorEmail ?? null,
          visitorCategory: input.visitorCategory as VisitorCategory,
          purpose: input.purpose,
          hostPersonId: input.hostPersonId ?? null,
          hostUserId: ctx.userId,
          qrToken,
          status: initialStatus,
          approvalStatus:
            initialStatus === VisitorStatus.APPROVED
              ? WalkInApprovalStatus.APPROVED
              : WalkInApprovalStatus.PENDING,
          approvalRequestedAt:
            initialStatus === VisitorStatus.PENDING_APPROVAL ? new Date() : null,
          approvedBy: initialStatus === VisitorStatus.APPROVED ? ctx.userId : null,
          approvedAt: initialStatus === VisitorStatus.APPROVED ? new Date() : null,
          validFrom,
          validTo,
          maxEntries: input.maxEntries,
          vehicleNumber: input.vehicleNumber ?? null,
          notes: input.notes ?? null,
          createdBy: ctx.userId,
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: input.propertyId,
        eventType: SecurityAuditEventType.VISITOR_APPROVAL,
        description: `Visitor pass created (${initialStatus}) for ${pass.visitorName}`,
        actorId: ctx.userId,
        actorRole: ctx.roles[0],
        targetEntityType: "VisitorPass",
        targetEntityId: pass.id,
        newValues: { status: pass.status, maxEntries: pass.maxEntries, category: pass.visitorCategory },
      });

      this.secHelper.publishPropertySecurityEvent(tenantId, input.propertyId, "security:visitor_pass_created", {
        passId: pass.id,
        status: pass.status,
        visitorName: pass.visitorName,
      });

      return pass;
    });
  }

  async listVisitorPasses(
    ctx: ServerAuthContext,
    filters: { propertyId?: string; status?: string }
  ) {
    const tenantId = requireTenantId(ctx);
    if (filters.propertyId) assertPropertyAccess(ctx, filters.propertyId);

    const isGateOrAdmin = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.VISITOR_CHECKIN,
      PERMISSIONS.VISITOR_APPROVE,
      PERMISSIONS.OCCUPANT_READ,
    ]);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.visitorPass.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(filters.propertyId ? { propertyId: filters.propertyId } : propertyScopeWhere(ctx)),
          ...(filters.status ? { status: filters.status as VisitorStatus } : {}),
          ...(isGateOrAdmin ? {} : { hostUserId: ctx.userId }),
        },
        include: {
          property: { select: { id: true, name: true, code: true } },
          unit: { select: { id: true, unitNumber: true } },
          gate: { select: { id: true, name: true, code: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  async decideVisitorPass(
    ctx: ServerAuthContext,
    passId: string,
    input: VisitorDecisionInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const pass = await tx.visitorPass.findFirst({
        where: { id: passId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!pass) {
        throw new NotFoundException({ code: "PASS_NOT_FOUND", message: "Visitor pass not found" });
      }
      assertPropertyAccess(ctx, pass.propertyId);

      const isPropertySupervisor = hasAnyPermission(ctx.permissions, [
        PERMISSIONS.SECURITY_GATE_MANAGE,
        PERMISSIONS.SECURITY_ROSTER_MANAGE,
        PERMISSIONS.PROPERTY_UPDATE,
      ]);
      const isUnitHost =
        pass.unitId && hasAnyPermission(ctx.permissions, [PERMISSIONS.VISITOR_APPROVE])
          ? Boolean(
              await tx.propertyOccupancy.findFirst({
                where: { tenantId, unitId: pass.unitId, userId: ctx.userId, isActive: true },
                select: { id: true },
              })
            )
          : false;
      const isApprover =
        isPropertySupervisor || pass.hostUserId === ctx.userId || isUnitHost;
      if (!isApprover) {
        throw new ForbiddenException({
          code: "VISITOR_DECISION_FORBIDDEN",
          message: "You are not authorised to approve or reject this visitor pass",
        });
      }

      if (pass.status === VisitorStatus.CHECKED_OUT || pass.status === VisitorStatus.CANCELLED) {
        throw new BadRequestException({
          code: "INVALID_PASS_STATE",
          message: `Cannot change approval on pass in state ${pass.status}`,
        });
      }

      if (input.decision === "REJECTED" && !input.reason?.trim()) {
        throw new BadRequestException({
          code: "REJECTION_REASON_REQUIRED",
          message: "Rejection reason is required",
        });
      }

      const nextStatus =
        input.decision === "APPROVED" ? VisitorStatus.APPROVED : VisitorStatus.REJECTED;

      const updated = await tx.visitorPass.update({
        where: { id: passId },
        data: {
          status: nextStatus,
          approvalStatus:
            input.decision === "APPROVED"
              ? WalkInApprovalStatus.APPROVED
              : WalkInApprovalStatus.REJECTED,
          approvedBy: ctx.userId,
          approvedAt: new Date(),
          rejectionReason: input.reason ?? null,
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: pass.propertyId,
        eventType: SecurityAuditEventType.VISITOR_APPROVAL,
        description: `Visitor pass ${input.decision} for ${pass.visitorName}`,
        actorId: ctx.userId,
        actorRole: ctx.roles[0],
        targetEntityType: "VisitorPass",
        targetEntityId: pass.id,
        oldValues: { status: pass.status },
        newValues: { status: nextStatus, reason: input.reason ?? null },
      });

      if (pass.hostUserId) {
        await this.secHelper.notifyUsersInApp(tx, {
          tenantId,
          propertyId: pass.propertyId,
          userIds: [pass.hostUserId],
          title: `Visitor pass ${input.decision.toLowerCase()}: ${pass.visitorName}`,
          body: input.reason ? `Reason: ${input.reason}` : `Visitor pass status updated to ${nextStatus}`,
          eventType: "security:visitor_decision",
          payload: { passId: pass.id, status: nextStatus },
        });
      }

      return updated;
    });
  }

  async cancelVisitorPass(ctx: ServerAuthContext, passId: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const pass = await tx.visitorPass.findFirst({
        where: { id: passId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!pass) {
        throw new NotFoundException({ code: "PASS_NOT_FOUND", message: "Visitor pass not found" });
      }
      const canCancel =
        pass.hostUserId === ctx.userId ||
        hasAnyPermission(ctx.permissions, [PERMISSIONS.VISITOR_APPROVE, PERMISSIONS.PROPERTY_UPDATE]);
      if (!canCancel) {
        throw new ForbiddenException({
          code: "PASS_CANCEL_FORBIDDEN",
          message: "Not permitted to cancel this visitor pass",
        });
      }
      if (pass.status === VisitorStatus.CHECKED_IN || pass.status === VisitorStatus.CHECKED_OUT) {
        throw new BadRequestException({
          code: "CANNOT_CANCEL_ACTIVE_OR_COMPLETED",
          message: "Cannot cancel a visitor who has already checked in",
        });
      }

      const updated = await tx.visitorPass.update({
        where: { id: passId },
        data: { status: VisitorStatus.CANCELLED },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: pass.propertyId,
        eventType: SecurityAuditEventType.VISITOR_APPROVAL,
        description: `Visitor pass cancelled/revoked for ${pass.visitorName}`,
        actorId: ctx.userId,
        targetEntityType: "VisitorPass",
        targetEntityId: pass.id,
      });

      return updated;
    });
  }

  /**
   * Authoritative server-side QR Pass validation and atomic CHECK_IN / CHECK_OUT.
   * Rejects expired, rejected, cancelled, wrong-property, tampered, or exhausted single-use tokens.
   */
  async verifyOrProcessQrPass(ctx: ServerAuthContext, input: VerifyPassScanInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const token = input.qrToken.trim();
    if (
      token.startsWith("F360P-") &&
      !this.secHelper.verifySignedPassFormat(tenantId, input.propertyId, token)
    ) {
      throw new ForbiddenException({
        code: "INVALID_OR_FORGED_QR_SIGNATURE",
        message: "QR pass cryptographic signature does not match this tenant and property",
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Check both new VisitorPass and legacy VisitorInvitation safely
      const pass = await tx.visitorPass.findFirst({
        where: { tenantId, qrToken: token, deletedAt: null },
        include: {
          property: { select: { id: true, name: true } },
          unit: { select: { id: true, unitNumber: true } },
        },
      });

      if (!pass) {
        throw new NotFoundException({
          code: "PASS_NOT_FOUND",
          message: "Visitor pass not found or revoked",
        });
      }

      if (pass.propertyId !== input.propertyId) {
        throw new ForbiddenException({
          code: "WRONG_PROPERTY_PASS",
          message: "Visitor pass is not valid for this property",
        });
      }

      if (
        pass.status === VisitorStatus.REJECTED ||
        pass.status === VisitorStatus.CANCELLED ||
        pass.status === VisitorStatus.DENIED_ENTRY ||
        pass.status === VisitorStatus.DRAFT
      ) {
        throw new ForbiddenException({
          code: "PASS_REVOKED_OR_NOT_APPROVED",
          message: `Visitor pass cannot be used in state ${pass.status}`,
        });
      }

      const now = new Date();
      if (now < pass.validFrom || now > pass.validTo) {
        if (now > pass.validTo && pass.status !== VisitorStatus.EXPIRED) {
          await tx.visitorPass.update({
            where: { id: pass.id },
            data: { status: VisitorStatus.EXPIRED },
          });
        }
        throw new BadRequestException({
          code: "PASS_EXPIRED_OR_OUTSIDE_WINDOW",
          message: "Visitor pass has expired or is outside permitted time window",
        });
      }

      if (input.gateId) {
        const gate = await tx.gate.findFirst({
          where: { id: input.gateId, tenantId, propertyId: input.propertyId, deletedAt: null },
        });
        if (!gate) {
          throw new ForbiddenException({
            code: "UNAUTHORISED_GATE",
            message: "Gate does not belong to this property",
          });
        }
      }

      if (input.action === "VERIFY_ONLY") {
        if (pass.entryCount >= pass.maxEntries && pass.status !== VisitorStatus.CHECKED_IN) {
          throw new BadRequestException({
            code: "PASS_ENTRY_LIMIT_EXCEEDED",
            message: "Single-use or max-entry visitor pass has already been used",
          });
        }
        return { valid: true, pass };
      }

      if (input.action === "CHECK_IN") {
        // Atomic compare-and-increment check prevents concurrent replay bypassing single-use limit
        const updatedRows = await tx.visitorPass.updateMany({
          where: {
            id: pass.id,
            tenantId,
            status: { in: [VisitorStatus.APPROVED, VisitorStatus.INVITED, VisitorStatus.ARRIVED, VisitorStatus.CHECKED_OUT] },
            entryCount: { lt: pass.maxEntries },
          },
          data: {
            status: VisitorStatus.CHECKED_IN,
            entryCount: { increment: 1 },
            entryAt: now,
            checkedInBy: ctx.userId,
            ...(input.gateId ? { gateId: input.gateId } : {}),
          },
        });

        if (updatedRows.count === 0) {
          throw new ConflictException({
            code: "PASS_REPLAY_OR_EXHAUSTED",
            message:
              pass.status === VisitorStatus.CHECKED_IN
                ? "Visitor is already checked in"
                : "Single-use or maximum pass entries have been exhausted",
          });
        }

        const updated = await tx.visitorPass.findUniqueOrThrow({ where: { id: pass.id } });
        await this.secHelper.writeAudit(tx, {
          tenantId,
          propertyId: pass.propertyId,
          eventType: SecurityAuditEventType.ENTRY_EXIT,
          description: `Visitor ${pass.visitorName} checked in (entry ${updated.entryCount}/${updated.maxEntries})`,
          actorId: ctx.userId,
          targetEntityType: "VisitorPass",
          targetEntityId: pass.id,
        });

        if (pass.hostUserId) {
          await this.secHelper.notifyUsersInApp(tx, {
            tenantId,
            propertyId: pass.propertyId,
            userIds: [pass.hostUserId],
            title: `Visitor arrived: ${pass.visitorName}`,
            body: `Checked in at gate (${pass.purpose}).`,
            eventType: "security:visitor_checkin",
            payload: { passId: pass.id, visitorName: pass.visitorName },
          });
        }

        return { valid: true, pass: updated };
      }

      // CHECK_OUT
      const checkedOutRows = await tx.visitorPass.updateMany({
        where: { id: pass.id, tenantId, status: VisitorStatus.CHECKED_IN },
        data: {
          status: VisitorStatus.CHECKED_OUT,
          exitAt: now,
          checkedOutBy: ctx.userId,
        },
      });
      if (checkedOutRows.count === 0) {
        throw new BadRequestException({
          code: "NOT_CHECKED_IN",
          message: "Visitor must be CHECKED_IN before check-out",
        });
      }

      const checkedOut = await tx.visitorPass.findUniqueOrThrow({ where: { id: pass.id } });
      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: pass.propertyId,
        eventType: SecurityAuditEventType.ENTRY_EXIT,
        description: `Visitor ${pass.visitorName} checked out`,
        actorId: ctx.userId,
        targetEntityType: "VisitorPass",
        targetEntityId: pass.id,
      });

      return { valid: true, pass: checkedOut };
    });
  }

  // ── 2. WALK-IN VISITORS & HOST APPROVAL ──────────────────────────────────

  async registerWalkIn(ctx: ServerAuthContext, input: CreateWalkInVisitorInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const gate = await tx.gate.findFirst({
        where: { id: input.gateId, tenantId, propertyId: input.propertyId, deletedAt: null },
      });
      if (!gate) {
        throw new NotFoundException({ code: "GATE_NOT_FOUND", message: "Gate not found in property" });
      }

      let resolvedHostUserId = input.hostUserId ?? null;
      if (!resolvedHostUserId && input.unitId) {
        const activeOcc = await tx.propertyOccupancy.findFirst({
          where: { tenantId, unitId: input.unitId, isActive: true },
          select: { userId: true },
        });
        resolvedHostUserId = activeOcc?.userId ?? null;
      }

      const walkIn = await tx.walkInVisitor.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId ?? null,
          gateId: input.gateId,
          visitorName: input.visitorName,
          visitorPhone: input.visitorPhone,
          visitorCategory: input.visitorCategory as VisitorCategory,
          purpose: input.purpose,
          hostPersonId: input.hostPersonId ?? null,
          hostUserId: resolvedHostUserId,
          vehicleNumber: input.vehicleNumber ?? null,
          approvalStatus: WalkInApprovalStatus.PENDING,
          notes: input.notes ?? null,
          createdBy: ctx.userId,
        },
      });

      if (resolvedHostUserId) {
        await this.secHelper.notifyUsersInApp(tx, {
          tenantId,
          propertyId: input.propertyId,
          userIds: [resolvedHostUserId],
          title: `Walk-in approval required: ${walkIn.visitorName}`,
          body: `${walkIn.purpose} at ${gate.name}. Please approve or reject entry.`,
          eventType: "security:walkin_approval_required",
          payload: { walkInId: walkIn.id, gateName: gate.name },
        });
      }

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: input.propertyId,
        eventType: SecurityAuditEventType.VISITOR_APPROVAL,
        description: `Walk-in visitor ${walkIn.visitorName} registered at gate ${gate.code} (PENDING)`,
        actorId: ctx.userId,
        targetEntityType: "WalkInVisitor",
        targetEntityId: walkIn.id,
      });

      return walkIn;
    });
  }

  async listWalkIns(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const isSecurityOrAdmin = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.VISITOR_CHECKIN,
      PERMISSIONS.VISITOR_APPROVE,
    ]);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.walkInVisitor.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(isSecurityOrAdmin ? {} : { hostUserId: ctx.userId }),
        },
        include: {
          gate: { select: { id: true, name: true, code: true } },
          unit: { select: { id: true, unitNumber: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  async decideWalkIn(
    ctx: ServerAuthContext,
    walkInId: string,
    input: WalkInDecisionInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const walkIn = await tx.walkInVisitor.findFirst({
        where: { id: walkInId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!walkIn) {
        throw new NotFoundException({ code: "WALKIN_NOT_FOUND", message: "Walk-in visitor not found" });
      }
      assertPropertyAccess(ctx, walkIn.propertyId);

      const isUnitOccupantHost =
        walkIn.unitId && hasAnyPermission(ctx.permissions, [PERMISSIONS.VISITOR_APPROVE])
          ? Boolean(
              await tx.propertyOccupancy.findFirst({
                where: { tenantId, unitId: walkIn.unitId, userId: ctx.userId, isActive: true },
                select: { id: true },
              })
            )
          : false;
      const isHost = walkIn.hostUserId === ctx.userId || isUnitOccupantHost;
      const isSupervisor = hasAnyPermission(ctx.permissions, [
        PERMISSIONS.SECURITY_GATE_MANAGE,
        PERMISSIONS.SECURITY_ROSTER_MANAGE,
        PERMISSIONS.PROPERTY_UPDATE,
      ]);

      // Guards CANNOT silently approve a walk-in without host consent unless supervisor exception with reason
      if (!isHost && !isSupervisor) {
        throw new ForbiddenException({
          code: "HOST_OR_SUPERVISOR_REQUIRED",
          message: "Walk-in entry requires host approval or authorised security supervisor decision",
        });
      }
      if (!isHost && isSupervisor && input.decision === "APPROVED" && !input.reason?.trim()) {
        throw new BadRequestException({
          code: "SUPERVISOR_OVERRIDE_REASON_REQUIRED",
          message: "Authorised supervisor approval without direct host sign-off requires an audit reason",
        });
      }

      if (walkIn.approvalStatus !== WalkInApprovalStatus.PENDING) {
        throw new BadRequestException({
          code: "ALREADY_DECIDED",
          message: `Walk-in already decided (${walkIn.approvalStatus})`,
        });
      }

      let passId: string | null = walkIn.passId;
      if (input.decision === "APPROVED") {
        const now = new Date();
        const pass = await tx.visitorPass.create({
          data: {
            tenantId,
            propertyId: walkIn.propertyId,
            unitId: walkIn.unitId,
            gateId: walkIn.gateId,
            visitorName: walkIn.visitorName,
            visitorPhone: walkIn.visitorPhone,
            visitorCategory: walkIn.visitorCategory,
            purpose: walkIn.purpose,
            hostUserId: walkIn.hostUserId,
            qrToken: this.secHelper.mintSecurePassToken(tenantId, walkIn.propertyId),
            status: VisitorStatus.APPROVED,
            approvalStatus: WalkInApprovalStatus.APPROVED,
            approvedBy: ctx.userId,
            approvedAt: now,
            validFrom: now,
            validTo: new Date(now.getTime() + 8 * 3600 * 1000),
            maxEntries: 1,
            createdBy: ctx.userId,
          },
        });
        passId = pass.id;
      }

      const updated = await tx.walkInVisitor.update({
        where: { id: walkInId },
        data: {
          approvalStatus:
            input.decision === "APPROVED"
              ? WalkInApprovalStatus.APPROVED
              : WalkInApprovalStatus.REJECTED,
          approvedBy: ctx.userId,
          approvedAt: new Date(),
          rejectionReason: input.reason ?? null,
          passId,
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: walkIn.propertyId,
        eventType: !isHost && isSupervisor ? SecurityAuditEventType.SECURITY_EXCEPTION : SecurityAuditEventType.VISITOR_APPROVAL,
        description: `Walk-in ${input.decision} by ${isHost ? "host" : "supervisor"} for ${walkIn.visitorName}`,
        actorId: ctx.userId,
        targetEntityType: "WalkInVisitor",
        targetEntityId: walkInId,
        newValues: { approvalStatus: updated.approvalStatus, reason: input.reason ?? null },
      });

      return updated;
    });
  }

  async checkInWalkIn(ctx: ServerAuthContext, walkInId: string) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const walkIn = await tx.walkInVisitor.findFirst({
        where: { id: walkInId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!walkIn) {
        throw new NotFoundException({ code: "WALKIN_NOT_FOUND", message: "Walk-in visitor not found" });
      }
      if (walkIn.approvalStatus !== WalkInApprovalStatus.APPROVED) {
        throw new ForbiddenException({
          code: "WALKIN_NOT_APPROVED",
          message: `Cannot check in walk-in visitor in state ${walkIn.approvalStatus}`,
        });
      }
      if (walkIn.entryAt) {
        throw new ConflictException({
          code: "ALREADY_CHECKED_IN",
          message: "Walk-in visitor already checked in",
        });
      }

      const now = new Date();
      if (walkIn.passId) {
        await tx.visitorPass.update({
          where: { id: walkIn.passId },
          data: { status: VisitorStatus.CHECKED_IN, entryCount: 1, entryAt: now, checkedInBy: ctx.userId },
        });
      }

      return tx.walkInVisitor.update({
        where: { id: walkInId },
        data: { entryAt: now, checkedInBy: ctx.userId },
      });
    });
  }

  // ── 3. DELIVERIES & COURIER HANDOVER ──────────────────────────────────────

  async registerDelivery(ctx: ServerAuthContext, input: CreateDeliveryInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const handoverOtp = input.requireOtp
      ? String(crypto.randomInt(100000, 999999))
      : null;

    return this.prisma.withTenant(tenantId, async (tx) => {
      let resolvedRecipientUserId = input.recipientUserId ?? null;
      if (!resolvedRecipientUserId && input.unitId) {
        const occ = await tx.propertyOccupancy.findFirst({
          where: { tenantId, unitId: input.unitId, isActive: true },
          select: { userId: true },
        });
        resolvedRecipientUserId = occ?.userId ?? null;
      }

      const delivery = await tx.delivery.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId ?? null,
          gateId: input.gateId ?? null,
          deliveryCategory: input.deliveryCategory as DeliveryCategory,
          recipientPersonId: input.recipientPersonId ?? null,
          recipientUserId: resolvedRecipientUserId,
          deliveryPersonName: input.deliveryPersonName ?? null,
          deliveryCompany: input.deliveryCompany ?? null,
          referenceNumber: input.referenceNumber ?? null,
          vehicleNumber: input.vehicleNumber ?? null,
          handoverOtp,
          status: DeliveryStatus.NOTIFIED,
          notifiedAt: resolvedRecipientUserId ? new Date() : null,
          notes: input.notes ?? null,
          createdBy: ctx.userId,
        },
      });

      if (resolvedRecipientUserId) {
        await this.secHelper.notifyUsersInApp(tx, {
          tenantId,
          propertyId: input.propertyId,
          userIds: [resolvedRecipientUserId],
          title: `Delivery arrived (${delivery.deliveryCompany ?? delivery.deliveryCategory})`,
          body: handoverOtp
            ? `Your handover OTP is ${handoverOtp}.`
            : "Please approve direct handover or request reception hold.",
          eventType: "security:delivery_arrived",
          payload: { deliveryId: delivery.id, category: delivery.deliveryCategory },
        });
      }

      // Redact OTP from guard response unless creator is recipient
      const showOtp = resolvedRecipientUserId === ctx.userId;
      return {
        ...delivery,
        handoverOtp: showOtp ? delivery.handoverOtp : delivery.handoverOtp ? "REQUIRED" : null,
      };
    });
  }

  async listDeliveries(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const isGateOrAdmin = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.VISITOR_CHECKIN,
      PERMISSIONS.VISITOR_APPROVE,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const rows = await tx.delivery.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(isGateOrAdmin ? {} : { recipientUserId: ctx.userId }),
        },
        include: {
          unit: { select: { id: true, unitNumber: true } },
          gate: { select: { id: true, name: true } },
        },
        orderBy: { arrivalAt: "desc" },
        take: 100,
      });

      return rows.map((d) => ({
        ...d,
        handoverOtp: d.recipientUserId === ctx.userId ? d.handoverOtp : d.handoverOtp ? "OTP_PROTECTED" : null,
      }));
    });
  }

  async transitionDelivery(
    ctx: ServerAuthContext,
    deliveryId: string,
    input: DeliveryActionInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const d = await tx.delivery.findFirst({
        where: { id: deliveryId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!d) {
        throw new NotFoundException({ code: "DELIVERY_NOT_FOUND", message: "Delivery record not found" });
      }
      assertPropertyAccess(ctx, d.propertyId);

      const isRecipient = d.recipientUserId === ctx.userId;
      const isGateStaff = hasAnyPermission(ctx.permissions, [
        PERMISSIONS.VISITOR_CHECKIN,
        PERMISSIONS.VISITOR_APPROVE,
      ]);

      if (!isRecipient && !isGateStaff) {
        throw new ForbiddenException({
          code: "DELIVERY_ACCESS_DENIED",
          message: "Not authorised to update this delivery",
        });
      }

      let nextStatus: DeliveryStatus = d.status;
      if (input.action === "NOTIFY") nextStatus = DeliveryStatus.NOTIFIED;
      else if (input.action === "APPROVE_HANDOVER") nextStatus = DeliveryStatus.APPROVED_HANDOVER;
      else if (input.action === "HOLD_AT_RECEPTION") {
        if (!isGateStaff) throw new ForbiddenException({ code: "STAFF_ONLY", message: "Staff required for holding area" });
        nextStatus = DeliveryStatus.IN_HOLDING;
      } else if (input.action === "HANDOVER") {
        if (!isGateStaff && !isRecipient) throw new ForbiddenException({ code: "FORBIDDEN", message: "Not authorised" });
        if (d.handoverOtp && input.otp !== d.handoverOtp && !isRecipient) {
          throw new ForbiddenException({
            code: "INVALID_HANDOVER_OTP",
            message: "Invalid delivery handover OTP",
          });
        }
        nextStatus = DeliveryStatus.HANDED_OVER;
      } else if (input.action === "REFUSE") {
        nextStatus = DeliveryStatus.REFUSED;
      } else if (input.action === "RETURN") {
        if (!isGateStaff) throw new ForbiddenException({ code: "STAFF_ONLY", message: "Gate staff required" });
        nextStatus = DeliveryStatus.RETURNED;
      }

      const updated = await tx.delivery.update({
        where: { id: deliveryId },
        data: {
          status: nextStatus,
          handoverMethod: (input.handoverMethod as HandoverMethod) ?? d.handoverMethod,
          ...(nextStatus === DeliveryStatus.HANDED_OVER
            ? { handoverAt: new Date(), handedOverBy: ctx.userId }
            : {}),
          ...(nextStatus === DeliveryStatus.REFUSED ? { refusalReason: input.reason ?? null } : {}),
          ...(nextStatus === DeliveryStatus.RETURNED ? { returnReason: input.reason ?? null } : {}),
          ...(input.notes ? { notes: input.notes } : {}),
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: d.propertyId,
        eventType: SecurityAuditEventType.ENTRY_EXIT,
        description: `Delivery ${d.id} transitioned ${d.status} -> ${nextStatus}`,
        actorId: ctx.userId,
        targetEntityType: "Delivery",
        targetEntityId: d.id,
      });

      return {
        ...updated,
        handoverOtp: isRecipient ? updated.handoverOtp : updated.handoverOtp ? "OTP_PROTECTED" : null,
      };
    });
  }

  // ── 4. CONTRACTOR & SERVICE VISITS ────────────────────────────────────────

  async createServiceVisit(ctx: ServerAuthContext, input: CreateServiceVisitInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const start = new Date(input.entryWindowStart);
    const end = new Date(input.entryWindowEnd);
    if (end <= start) {
      throw new BadRequestException({
        code: "INVALID_ACCESS_WINDOW",
        message: "entryWindowEnd must be after entryWindowStart",
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      if (input.vendorId) {
        const vendor = await tx.vendor.findFirst({
          where: { id: input.vendorId, tenantId, isActive: true },
        });
        if (!vendor) {
          throw new ForbiddenException({
            code: "VENDOR_INACTIVE_OR_NOT_FOUND",
            message: "Vendor must belong to this organisation and remain active",
          });
        }
      }

      if (input.workOrderId) {
        const wo = await tx.workOrder.findFirst({
          where: { id: input.workOrderId, tenantId, propertyId: input.propertyId },
        });
        if (!wo) {
          throw new NotFoundException({
            code: "WORK_ORDER_NOT_FOUND",
            message: "Referenced work order not found in this property",
          });
        }
      }

      const canPreApprove = hasAnyPermission(ctx.permissions, [
        PERMISSIONS.VISITOR_APPROVE,
        PERMISSIONS.WORK_ORDER_MANAGE,
      ]);

      return tx.serviceVisit.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          unitId: input.unitId ?? null,
          serviceType: input.serviceType as ServiceVisitType,
          vendorId: input.vendorId ?? null,
          vendorName: input.vendorName ?? null,
          workOrderId: input.workOrderId ?? null,
          purpose: input.purpose,
          permittedArea: input.permittedArea ?? null,
          entryWindowStart: start,
          entryWindowEnd: end,
          expectedDurationMinutes: input.expectedDurationMinutes ?? null,
          workerNames: input.workerNames,
          gateId: input.gateId ?? null,
          vehicleNumber: input.vehicleNumber ?? null,
          status: canPreApprove ? ServiceVisitStatus.APPROVED : ServiceVisitStatus.REQUESTED,
          notes: input.notes ?? null,
          createdBy: ctx.userId,
        },
      });
    });
  }

  async listServiceVisits(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.serviceVisit.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: {
          vendor: { select: { id: true, name: true, isActive: true } },
          workOrder: { select: { id: true, woNumber: true, title: true } },
          gate: { select: { id: true, name: true, code: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  async transitionServiceVisit(
    ctx: ServerAuthContext,
    visitId: string,
    input: ServiceVisitTransitionInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const visit = await tx.serviceVisit.findFirst({
        where: { id: visitId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
        include: { vendor: { select: { isActive: true } } },
      });
      if (!visit) {
        throw new NotFoundException({ code: "SERVICE_VISIT_NOT_FOUND", message: "Service visit not found" });
      }
      assertPropertyAccess(ctx, visit.propertyId);

      const now = new Date();
      let nextStatus: ServiceVisitStatus = visit.status;

      if (input.action === "APPROVE") {
        nextStatus = ServiceVisitStatus.APPROVED;
      } else if (input.action === "REJECT") {
        nextStatus = ServiceVisitStatus.REJECTED;
      } else if (input.action === "CANCEL") {
        nextStatus = ServiceVisitStatus.CANCELLED;
      } else if (input.action === "CHECK_IN") {
        if (visit.status !== ServiceVisitStatus.APPROVED && visit.status !== ServiceVisitStatus.SCHEDULED) {
          throw new ForbiddenException({
            code: "CONTRACTOR_NOT_APPROVED",
            message: `Contractor visit in status ${visit.status} cannot check in`,
          });
        }
        if (visit.vendor && !visit.vendor.isActive) {
          throw new ForbiddenException({
            code: "CONTRACTOR_VENDOR_SUSPENDED",
            message: "Associated vendor contract/account is inactive",
          });
        }
        if (visit.entryWindowEnd && now > visit.entryWindowEnd) {
          throw new BadRequestException({
            code: "CONTRACTOR_WINDOW_EXPIRED",
            message: "Permitted contractor access window has expired",
          });
        }
        nextStatus = ServiceVisitStatus.IN_PROGRESS;
      } else if (input.action === "CHECK_OUT") {
        if (visit.status !== ServiceVisitStatus.IN_PROGRESS) {
          throw new BadRequestException({
            code: "INVALID_STATE",
            message: "Service visit must be IN_PROGRESS before check-out",
          });
        }
        nextStatus = ServiceVisitStatus.COMPLETED;
      }

      const updated = await tx.serviceVisit.update({
        where: { id: visitId },
        data: {
          status: nextStatus,
          ...(input.gateId ? { gateId: input.gateId } : {}),
          ...(nextStatus === ServiceVisitStatus.IN_PROGRESS
            ? { checkInAt: now, checkedInBy: ctx.userId }
            : {}),
          ...(nextStatus === ServiceVisitStatus.COMPLETED
            ? { checkOutAt: now, checkedOutBy: ctx.userId }
            : {}),
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: visit.propertyId,
        eventType: SecurityAuditEventType.ENTRY_EXIT,
        description: `Service/Contractor visit ${visit.id} -> ${nextStatus}`,
        actorId: ctx.userId,
        targetEntityType: "ServiceVisit",
        targetEntityId: visit.id,
        newValues: { status: nextStatus, reason: input.reason ?? null },
      });

      return updated;
    });
  }
}
