import crypto from "crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  AccessDecision,
  EmergencyStatus,
  EmergencyType,
  EvidenceType,
  IncidentCategory,
  IncidentPriority,
  IncidentStatus,
  Prisma,
  SecurityAuditEventType,
} from "@facility360/database";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
import {
  AccessDeviceWebhookInput,
  AttachIncidentEvidenceInput,
  CreateRestrictedAreaInput,
  CreateSecurityIncidentInput,
  RegisterAccessDeviceInput,
  TransitionEmergencyAlertInput,
  TransitionSecurityIncidentInput,
  TriggerEmergencyAlertInput,
  UpsertSecurityPolicyInput,
} from "@facility360/validation";
import { PrismaService } from "../../common/prisma.service";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import {
  assertPropertyAccess,
  propertyScopeWhere,
  requireTenantId,
} from "../../common/scope.helper";
import { SecurityAuditHelper } from "./security-audit.helper";

const INCIDENT_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  REPORTED: [
    IncidentStatus.ACKNOWLEDGED,
    IncidentStatus.TRIAGED,
    IncidentStatus.ASSIGNED,
    IncidentStatus.ESCALATED,
    IncidentStatus.CANCELLED,
  ],
  ACKNOWLEDGED: [
    IncidentStatus.TRIAGED,
    IncidentStatus.ASSIGNED,
    IncidentStatus.INVESTIGATION_IN_PROGRESS,
    IncidentStatus.ESCALATED,
    IncidentStatus.RESOLVED,
    IncidentStatus.CANCELLED,
  ],
  TRIAGED: [
    IncidentStatus.ASSIGNED,
    IncidentStatus.INVESTIGATION_IN_PROGRESS,
    IncidentStatus.ESCALATED,
    IncidentStatus.RESOLVED,
  ],
  ASSIGNED: [
    IncidentStatus.INVESTIGATION_IN_PROGRESS,
    IncidentStatus.ACTION_REQUIRED,
    IncidentStatus.ESCALATED,
    IncidentStatus.RESOLVED,
  ],
  INVESTIGATION_IN_PROGRESS: [
    IncidentStatus.ACTION_REQUIRED,
    IncidentStatus.ESCALATED,
    IncidentStatus.RESOLVED,
  ],
  ACTION_REQUIRED: [
    IncidentStatus.INVESTIGATION_IN_PROGRESS,
    IncidentStatus.ESCALATED,
    IncidentStatus.RESOLVED,
  ],
  ESCALATED: [
    IncidentStatus.ASSIGNED,
    IncidentStatus.INVESTIGATION_IN_PROGRESS,
    IncidentStatus.RESOLVED,
  ],
  RESOLVED: [IncidentStatus.CLOSED, IncidentStatus.REOPENED],
  CLOSED: [IncidentStatus.REOPENED],
  REOPENED: [
    IncidentStatus.ACKNOWLEDGED,
    IncidentStatus.ASSIGNED,
    IncidentStatus.INVESTIGATION_IN_PROGRESS,
    IncidentStatus.RESOLVED,
  ],
  CANCELLED: [],
};

@Injectable()
export class IncidentEmergencyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secHelper: SecurityAuditHelper
  ) {}

  // ── 1. CONFIGURABLE ORGANISATION & PROPERTY SECURITY POLICIES ─────────────

  async getEffectivePolicy(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [orgDefault, propOverride] = await Promise.all([
        tx.propertySecurityPolicy.findFirst({ where: { tenantId, propertyId: null } }),
        propertyId
          ? tx.propertySecurityPolicy.findFirst({ where: { tenantId, propertyId } })
          : Promise.resolve(null),
      ]);

      return {
        source: propOverride ? "PROPERTY_OVERRIDE" : orgDefault ? "ORG_DEFAULT" : "SYSTEM_FALLBACK",
        orgDefault,
        propertyOverride: propOverride,
        effective: propOverride ?? orgDefault ?? {
          visitorPolicyJson: { allowWalkIns: true, requireHostConfirmation: true, defaultMaxHours: 8 },
          gatePolicyJson: { allowExceptionWithReason: true },
          patrolPolicyJson: { requireQrForVerification: true, offlineReconciliationRequired: true },
          incidentPolicyJson: { closureRequiresNotes: true },
          emergencyPolicyJson: { notifyPropertyResponders: true },
        },
      };
    });
  }

  async upsertSecurityPolicy(ctx: ServerAuthContext, input: UpsertSecurityPolicyInput) {
    const tenantId = requireTenantId(ctx);
    if (input.propertyId) assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      if (input.propertyId) {
        const prop = await tx.property.findFirst({
          where: { id: input.propertyId, tenantId, deletedAt: null },
        });
        if (!prop) {
          throw new NotFoundException({ code: "PROPERTY_NOT_FOUND", message: "Property not found" });
        }
      }

      const existing = await tx.propertySecurityPolicy.findFirst({
        where: { tenantId, propertyId: input.propertyId ?? null },
      });

      const saved = existing
        ? await tx.propertySecurityPolicy.update({
            where: { id: existing.id },
            data: {
              visitorPolicyJson: input.visitorPolicyJson as Prisma.InputJsonValue,
              gatePolicyJson: input.gatePolicyJson as Prisma.InputJsonValue,
              patrolPolicyJson: input.patrolPolicyJson as Prisma.InputJsonValue,
              incidentPolicyJson: input.incidentPolicyJson as Prisma.InputJsonValue,
              emergencyPolicyJson: input.emergencyPolicyJson as Prisma.InputJsonValue,
              effectiveFrom: new Date(),
              updatedBy: ctx.userId,
            },
          })
        : await tx.propertySecurityPolicy.create({
            data: {
              tenantId,
              propertyId: input.propertyId ?? null,
              visitorPolicyJson: input.visitorPolicyJson as Prisma.InputJsonValue,
              gatePolicyJson: input.gatePolicyJson as Prisma.InputJsonValue,
              patrolPolicyJson: input.patrolPolicyJson as Prisma.InputJsonValue,
              incidentPolicyJson: input.incidentPolicyJson as Prisma.InputJsonValue,
              emergencyPolicyJson: input.emergencyPolicyJson as Prisma.InputJsonValue,
              updatedBy: ctx.userId,
            },
          });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: input.propertyId ?? null,
        eventType: SecurityAuditEventType.SECURITY_EXCEPTION,
        description: `Security policy updated (${input.propertyId ? "property override" : "organisation default"})`,
        actorId: ctx.userId,
        targetEntityType: "PropertySecurityPolicy",
        targetEntityId: saved.id,
      });

      return saved;
    });
  }

  // ── 2. ACCESS DEVICES, WEBHOOK VERIFICATION & RESTRICTED AREAS ───────────

  async registerDevice(ctx: ServerAuthContext, input: RegisterAccessDeviceInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    const rawSecret = input.webhookSecret ?? crypto.randomBytes(24).toString("hex");
    const webhookSecretHash = crypto.createHash("sha256").update(rawSecret).digest("hex");
    const encryptedSecret = this.secHelper.encryptWebhookSecret(rawSecret);

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Honest connectivity status: ALWAYS starts DISCONNECTED until verified heartbeat arrives
      const device = await tx.accessDevice.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          gateId: input.gateId ?? null,
          name: input.name,
          deviceType: input.deviceType,
          provider: input.provider ?? "GENERIC_WEBHOOK",
          deviceIdentifier: input.deviceIdentifier,
          webhookSecretHash,
          credentialsEncrypted: { webhookHmacEnc: encryptedSecret } as Prisma.InputJsonValue,
          status: "DISCONNECTED",
          createdBy: ctx.userId,
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: input.propertyId,
        eventType: SecurityAuditEventType.INTEGRATION_CONFIG,
        description: `Access/security device registered (${device.deviceType}: ${device.name}, status=DISCONNECTED)`,
        actorId: ctx.userId,
        targetEntityType: "AccessDevice",
        targetEntityId: device.id,
      });

      return {
        ...device,
        webhookSecretHash: undefined,
        provisioningSecretOnce: rawSecret,
      };
    });
  }

  async listDevices(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const devices = await tx.accessDevice.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        include: { gate: { select: { id: true, name: true, code: true } } },
        orderBy: { createdAt: "desc" },
      });
      return devices.map((d) => ({ ...d, webhookSecretHash: undefined }));
    });
  }

  /**
   * Public hardware/ANPR/CCTV callback endpoint authenticated strictly via
   * X-Device-Signature (HMAC-SHA256 over `${timestamp}:${deviceId}:${eventType}`)
   * and bounded 5-minute replay window.
   */
  async processDeviceWebhook(
    deviceId: string,
    signatureHeader: string | undefined,
    body: AccessDeviceWebhookInput
  ) {
    if (!signatureHeader || !signatureHeader.trim()) {
      throw new UnauthorizedException({
        code: "DEVICE_SIGNATURE_MISSING",
        message: "X-Device-Signature header is required",
      });
    }
    if (body.deviceId !== deviceId) {
      throw new BadRequestException({
        code: "DEVICE_ID_MISMATCH",
        message: "Path deviceId does not match payload deviceId",
      });
    }

    const eventTs = new Date(body.timestamp).getTime();
    if (Number.isNaN(eventTs) || Math.abs(Date.now() - eventTs) > 5 * 60 * 1000) {
      throw new UnauthorizedException({
        code: "WEBHOOK_TIMESTAMP_STALE",
        message: "Webhook timestamp expired or outside 5-minute replay tolerance",
      });
    }

    const deviceMeta = await this.prisma.withPlatform((tx) =>
      tx.accessDevice.findFirst({
        where: { id: deviceId, deletedAt: null },
        select: {
          id: true,
          tenantId: true,
          propertyId: true,
          gateId: true,
          webhookSecretHash: true,
          credentialsEncrypted: true,
        },
      })
    );
    const credsObj =
      deviceMeta?.credentialsEncrypted &&
      typeof deviceMeta.credentialsEncrypted === "object" &&
      !Array.isArray(deviceMeta.credentialsEncrypted)
        ? (deviceMeta.credentialsEncrypted as Record<string, unknown>)
        : null;
    const encryptedHmac =
      typeof credsObj?.webhookHmacEnc === "string"
        ? credsObj.webhookHmacEnc
        : deviceMeta?.webhookSecretHash;

    if (!deviceMeta || !encryptedHmac) {
      throw new UnauthorizedException({
        code: "UNKNOWN_OR_UNPROVISIONED_DEVICE",
        message: "Access device not found or lacks webhook credentials",
      });
    }

    const hmacKey = this.secHelper.decryptWebhookSecret(encryptedHmac);
    const expectedSig = crypto
      .createHmac("sha256", hmacKey)
      .update(`${body.timestamp}:${body.deviceId}:${body.eventType}`)
      .digest("hex");

    const provided = signatureHeader.trim().replace(/^sha256=/i, "");
    const sigMatches =
      provided.length === expectedSig.length &&
      crypto.timingSafeEqual(Buffer.from(provided, "utf8"), Buffer.from(expectedSig, "utf8"));

    if (!sigMatches) {
      throw new UnauthorizedException({
        code: "INVALID_DEVICE_SIGNATURE",
        message: "Webhook HMAC signature verification failed",
      });
    }

    return this.prisma.withTenant(deviceMeta.tenantId, async (tx) => {
      await tx.accessDevice.update({
        where: { id: deviceId },
        data: { status: "CONNECTED", lastHeartbeatAt: new Date(), verifiedAt: new Date() },
      });

      const event = await tx.accessEvent.create({
        data: {
          tenantId: deviceMeta.tenantId,
          propertyId: deviceMeta.propertyId,
          gateId: deviceMeta.gateId,
          deviceId,
          personId: body.personId ?? null,
          visitorPassId: body.visitorPassId ?? null,
          decision: (body.decisionHint as AccessDecision) ?? AccessDecision.GRANTED,
          reasonCode: body.reasonCode ?? body.eventType,
          rawEventJson: body as unknown as Prisma.InputJsonValue,
        },
      });

      return { accepted: true, deviceStatus: "CONNECTED", accessEventId: event.id };
    });
  }

  async createRestrictedArea(ctx: ServerAuthContext, input: CreateRestrictedAreaInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) =>
      tx.restrictedArea.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          buildingId: input.buildingId ?? null,
          floorId: input.floorId ?? null,
          zoneId: input.zoneId ?? null,
          name: input.name,
          areaType: `${input.restrictionLevel}:${input.code}`,
          description: input.instructions ?? null,
          createdBy: ctx.userId,
        },
      })
    );
  }

  async listRestrictedAreas(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.restrictedArea.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
        },
        orderBy: { name: "asc" },
      })
    );
  }

  // ── 3. SECURITY INCIDENTS, TIMELINE & EVIDENCE ────────────────────────────

  async createIncident(ctx: ServerAuthContext, input: CreateSecurityIncidentInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const personId = await this.secHelper.resolveOrEnsurePersonId(tx, tenantId, ctx.userId);
      const docRows = await tx.$queryRaw<Array<{ num: string }>>`
        SELECT next_doc_number(${tenantId}::uuid, 'INC') AS num
      `;
      const incidentNumber = docRows[0]?.num ?? `INC-${Date.now()}`;

      const incident = await tx.securityIncident.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          siteId: input.siteId ?? null,
          buildingId: input.buildingId ?? null,
          floorId: input.floorId ?? null,
          unitId: input.unitId ?? null,
          incidentNumber,
          incidentCategory: input.incidentCategory as IncidentCategory,
          description: input.description,
          priority: input.priority as IncidentPriority,
          reportedById: personId,
          occurrenceTime: input.occurrenceTime ? new Date(input.occurrenceTime) : new Date(),
          status: IncidentStatus.REPORTED,
          createdBy: ctx.userId,
        },
      });

      await tx.incidentTimelineEvent.create({
        data: {
          tenantId,
          incidentId: incident.id,
          eventType: "REPORTED",
          description: `Incident ${incident.incidentNumber} reported (${incident.incidentCategory})`,
          actorId: ctx.userId,
          actorRole: ctx.roles[0] ?? null,
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: input.propertyId,
        eventType: SecurityAuditEventType.INCIDENT_UPDATE,
        description: `Security incident ${incident.incidentNumber} reported`,
        actorId: ctx.userId,
        targetEntityType: "SecurityIncident",
        targetEntityId: incident.id,
      });

      this.secHelper.publishPropertySecurityEvent(tenantId, input.propertyId, "security:incident_created", {
        incidentId: incident.id,
        incidentNumber: incident.incidentNumber,
        priority: incident.priority,
      });

      return incident;
    });
  }

  async listIncidents(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const canViewAll = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.INCIDENT_READ,
      PERMISSIONS.INCIDENT_INVESTIGATE,
    ]);

    return this.prisma.withTenant(tenantId, (tx) =>
      tx.securityIncident.findMany({
        where: {
          tenantId,
          deletedAt: null,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(canViewAll ? {} : { createdBy: ctx.userId }),
        },
        include: {
          property: { select: { id: true, name: true, code: true } },
          _count: { select: { timeline: true, evidence: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
    );
  }

  async getIncidentDetail(ctx: ServerAuthContext, incidentId: string) {
    const tenantId = requireTenantId(ctx);
    const canViewAll = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.INCIDENT_READ,
      PERMISSIONS.INCIDENT_INVESTIGATE,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const inc = await tx.securityIncident.findFirst({
        where: { id: incidentId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
        include: {
          timeline: { orderBy: { createdAt: "asc" } },
          evidence: { orderBy: { createdAt: "desc" } },
        },
      });
      if (!inc) {
        throw new NotFoundException({ code: "INCIDENT_NOT_FOUND", message: "Security incident not found" });
      }
      if (!canViewAll && inc.createdBy !== ctx.userId) {
        throw new ForbiddenException({
          code: "INCIDENT_ACCESS_DENIED",
          message: "You may view only your own submitted incident reports",
        });
      }
      return inc;
    });
  }

  async transitionIncident(
    ctx: ServerAuthContext,
    incidentId: string,
    input: TransitionSecurityIncidentInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const inc = await tx.securityIncident.findFirst({
        where: { id: incidentId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!inc) {
        throw new NotFoundException({ code: "INCIDENT_NOT_FOUND", message: "Security incident not found" });
      }
      assertPropertyAccess(ctx, inc.propertyId);

      const allowedNext = INCIDENT_TRANSITIONS[inc.status] ?? [];
      if (!allowedNext.includes(input.toStatus as IncidentStatus)) {
        throw new BadRequestException({
          code: "INVALID_INCIDENT_TRANSITION",
          message: `Cannot transition incident from ${inc.status} to ${input.toStatus}`,
        });
      }

      if (input.toStatus === "CLOSED" && !ctx.permissions.includes(PERMISSIONS.INCIDENT_CLOSE)) {
        throw new ForbiddenException({
          code: "INCIDENT_CLOSE_FORBIDDEN",
          message: "Closing a security incident requires sec:incidents:close permission",
        });
      }

      if (input.toStatus === "CLOSED" && !input.closureNotes?.trim()) {
        throw new BadRequestException({
          code: "CLOSURE_NOTES_REQUIRED",
          message: "Closure notes are required before closing a security incident",
        });
      }

      const now = new Date();
      const updated = await tx.securityIncident.update({
        where: { id: incidentId },
        data: {
          status: input.toStatus as IncidentStatus,
          ...(input.assignedResponderId ? { assignedResponderId: input.assignedResponderId } : {}),
          ...(input.investigationNotes
            ? {
                investigationNotes: inc.investigationNotes
                  ? `${inc.investigationNotes}\n[${now.toISOString()}]: ${input.investigationNotes}`
                  : input.investigationNotes,
              }
            : {}),
          ...(input.closureNotes ? { closureNotes: input.closureNotes } : {}),
          ...(input.toStatus === "RESOLVED" ? { resolvedAt: now } : {}),
          ...(input.toStatus === "CLOSED" ? { closedAt: now, closedBy: ctx.userId } : {}),
          ...(input.toStatus === "REOPENED" ? { reopenedAt: now, reopenedBy: ctx.userId } : {}),
        },
      });

      await tx.incidentTimelineEvent.create({
        data: {
          tenantId,
          incidentId,
          eventType: `STATUS_${input.toStatus}`,
          description:
            input.amendmentReason ??
            input.closureNotes ??
            input.investigationNotes ??
            `Status transitioned ${inc.status} -> ${input.toStatus}`,
          actorId: ctx.userId,
          actorRole: ctx.roles[0] ?? null,
          metadataJson: { fromStatus: inc.status, toStatus: input.toStatus },
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: inc.propertyId,
        eventType: SecurityAuditEventType.INCIDENT_UPDATE,
        description: `Incident ${inc.incidentNumber} transitioned ${inc.status} -> ${input.toStatus}`,
        actorId: ctx.userId,
        targetEntityType: "SecurityIncident",
        targetEntityId: inc.id,
      });

      return updated;
    });
  }

  async attachEvidence(
    ctx: ServerAuthContext,
    incidentId: string,
    input: AttachIncidentEvidenceInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const inc = await tx.securityIncident.findFirst({
        where: { id: incidentId, tenantId, deletedAt: null, ...propertyScopeWhere(ctx) },
      });
      if (!inc) {
        throw new NotFoundException({ code: "INCIDENT_NOT_FOUND", message: "Security incident not found" });
      }
      assertPropertyAccess(ctx, inc.propertyId);

      if (input.mediaAttachmentId) {
        const media = await tx.mediaAttachment.findFirst({
          where: { id: input.mediaAttachmentId, tenantId, deletedAt: null },
        });
        if (!media) {
          throw new NotFoundException({
            code: "EVIDENCE_MEDIA_NOT_FOUND",
            message: "Private media attachment not found in organisation",
          });
        }
      }

      const ev = await tx.incidentEvidence.create({
        data: {
          tenantId,
          incidentId,
          evidenceType: input.evidenceType as EvidenceType,
          mediaAttachmentId: input.mediaAttachmentId ?? null,
          fileHash: input.fileHash ?? null,
          description: input.description,
          uploadedById: ctx.userId,
          classification: input.classification,
          retentionCategory: input.retentionCategory ?? null,
        },
      });

      await tx.incidentTimelineEvent.create({
        data: {
          tenantId,
          incidentId,
          eventType: "EVIDENCE_ATTACHED",
          description: `Evidence (${input.evidenceType}, classification=${input.classification}) attached`,
          actorId: ctx.userId,
          actorRole: ctx.roles[0] ?? null,
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: inc.propertyId,
        eventType: SecurityAuditEventType.EVIDENCE_ACCESS,
        description: `Evidence ${ev.id} added to incident ${inc.incidentNumber}`,
        actorId: ctx.userId,
        targetEntityType: "IncidentEvidence",
        targetEntityId: ev.id,
      });

      return ev;
    });
  }

  // ── 4. EMERGENCY / SOS ALERTS & ESCALATION ────────────────────────────────

  async triggerEmergency(ctx: ServerAuthContext, input: TriggerEmergencyAlertInput) {
    const tenantId = requireTenantId(ctx);
    assertPropertyAccess(ctx, input.propertyId);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const personId = await this.secHelper.resolveOrEnsurePersonId(tx, tenantId, ctx.userId);

      const alert = await tx.emergencyAlert.create({
        data: {
          tenantId,
          propertyId: input.propertyId,
          siteId: input.siteId ?? null,
          emergencyType: input.emergencyType as EmergencyType,
          triggeredById: personId,
          locationLabel: input.locationLabel,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          message: input.message,
          priority: input.priority as IncidentPriority,
          status: EmergencyStatus.TRIGGERED,
        },
      });

      // Notify assigned property responders + guards/supervisors scoped to property or org-wide
      const responders = await tx.userRoleAssignment.findMany({
        where: {
          tenantId,
          isActive: true,
          revokedAt: null,
          role: {
            code: { in: ["SECURITY_SUPERVISOR", "SECURITY_GUARD", "PROPERTY_MANAGER", "FACILITY_MANAGER", "SITE_SUPERVISOR"] },
          },
        },
        include: { scopes: true },
      });

      const targetIds = responders
        .filter(
          (r) =>
            r.userId !== ctx.userId &&
            (r.scopes.length === 0 ||
              r.scopes.some(
                (s) =>
                  s.scopeType === "ORGANISATION" ||
                  (s.scopeType === "PROPERTY" && s.scopeEntityId === input.propertyId)
              ))
        )
        .map((r) => r.userId);

      await this.secHelper.notifyUsersInApp(tx, {
        tenantId,
        propertyId: input.propertyId,
        userIds: targetIds,
        title: `EMERGENCY SOS (${alert.emergencyType}): ${input.locationLabel}`,
        body: alert.message,
        category: "EMERGENCY",
        eventType: "security:emergency_sos",
        payload: { alertId: alert.id, emergencyType: alert.emergencyType, locationLabel: input.locationLabel },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: input.propertyId,
        eventType: SecurityAuditEventType.EMERGENCY_RESPONSE,
        description: `Emergency alert triggered (${alert.emergencyType}) at ${input.locationLabel}`,
        actorId: ctx.userId,
        targetEntityType: "EmergencyAlert",
        targetEntityId: alert.id,
      });

      return alert;
    });
  }

  async listEmergencies(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);

    const canMonitorAll = hasAnyPermission(ctx.permissions, [
      PERMISSIONS.SOS_MANAGE,
      PERMISSIONS.INCIDENT_READ,
    ]);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const person = await tx.personUserAccount.findUnique({ where: { userId: ctx.userId } });
      return tx.emergencyAlert.findMany({
        where: {
          tenantId,
          ...(propertyId ? { propertyId } : propertyScopeWhere(ctx)),
          ...(canMonitorAll ? {} : person ? { triggeredById: person.personId } : { id: "00000000-0000-0000-0000-000000000000" }),
        },
        include: { property: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
    });
  }

  async transitionEmergency(
    ctx: ServerAuthContext,
    alertId: string,
    input: TransitionEmergencyAlertInput
  ) {
    const tenantId = requireTenantId(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const alert = await tx.emergencyAlert.findFirst({
        where: { id: alertId, tenantId, ...propertyScopeWhere(ctx) },
      });
      if (!alert) {
        throw new NotFoundException({ code: "EMERGENCY_NOT_FOUND", message: "Emergency alert not found" });
      }
      assertPropertyAccess(ctx, alert.propertyId);

      const now = new Date();
      const updated = await tx.emergencyAlert.update({
        where: { id: alertId },
        data: {
          status: input.toStatus as EmergencyStatus,
          ...(input.toStatus === "ACKNOWLEDGED" ? { acknowledgedById: ctx.userId, acknowledgedAt: now } : {}),
          ...(input.assignedResponderId ? { assignedResponderId: input.assignedResponderId, assignedAt: now } : {}),
          ...(input.toStatus === "ESCALATED" ? { escalationLevel: { increment: 1 }, escalatedAt: now } : {}),
          ...(input.toStatus === "RESOLVED" || input.toStatus === "FALSE_ALARM"
            ? { resolvedById: ctx.userId, resolvedAt: now }
            : {}),
          ...(input.falseAlarmReason ? { falseAlarmReason: input.falseAlarmReason } : {}),
        },
      });

      await this.secHelper.writeAudit(tx, {
        tenantId,
        propertyId: alert.propertyId,
        eventType: SecurityAuditEventType.EMERGENCY_RESPONSE,
        description: `Emergency ${alert.id} updated ${alert.status} -> ${input.toStatus}`,
        actorId: ctx.userId,
        targetEntityType: "EmergencyAlert",
        targetEntityId: alert.id,
      });

      return updated;
    });
  }

  // ── 5. LIVE CONTROL ROOM & SCOPED SECURITY REPORTS ────────────────────────

  async getControlRoomDashboard(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    const propWhere = propertyId ? { propertyId } : propertyScopeWhere(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [
        visitorsInside,
        pendingVisitorApprovals,
        pendingWalkIns,
        pendingDeliveries,
        contractorsOnsite,
        guardsOnDuty,
        patrolsInProgress,
        openIncidents,
        criticalIncidents,
        openEmergencies,
        connectedDevices,
        totalDevices,
      ] = await Promise.all([
        tx.visitorPass.count({ where: { tenantId, ...propWhere, status: "CHECKED_IN", deletedAt: null } }),
        tx.visitorPass.count({ where: { tenantId, ...propWhere, status: "PENDING_APPROVAL", deletedAt: null } }),
        tx.walkInVisitor.count({ where: { tenantId, ...propWhere, approvalStatus: "PENDING", deletedAt: null } }),
        tx.delivery.count({ where: { tenantId, ...propWhere, status: { in: ["ARRIVED", "NOTIFIED", "IN_HOLDING"] }, deletedAt: null } }),
        tx.serviceVisit.count({ where: { tenantId, ...propWhere, status: "IN_PROGRESS", deletedAt: null } }),
        tx.guardShift.count({ where: { tenantId, ...propWhere, status: "IN_PROGRESS", deletedAt: null } }),
        tx.patrolExecution.count({ where: { tenantId, ...propWhere, status: "IN_PROGRESS" } }),
        tx.securityIncident.count({ where: { tenantId, ...propWhere, status: { notIn: ["CLOSED", "CANCELLED"] }, deletedAt: null } }),
        tx.securityIncident.count({ where: { tenantId, ...propWhere, priority: "CRITICAL", status: { notIn: ["CLOSED", "CANCELLED"] }, deletedAt: null } }),
        tx.emergencyAlert.count({ where: { tenantId, ...propWhere, status: { notIn: ["RESOLVED", "FALSE_ALARM"] } } }),
        tx.accessDevice.count({ where: { tenantId, ...propWhere, status: "CONNECTED", deletedAt: null } }),
        tx.accessDevice.count({ where: { tenantId, ...propWhere, deletedAt: null } }),
      ]);

      return {
        kpis: {
          visitorsInside,
          pendingVisitorApprovals,
          pendingWalkIns,
          pendingDeliveries,
          contractorsOnsite,
          guardsOnDuty,
          patrolsInProgress,
          openIncidents,
          criticalIncidents,
          openEmergencies,
          connectedDevices,
          totalDevices,
        },
      };
    });
  }

  async getSecurityReports(ctx: ServerAuthContext, propertyId?: string) {
    const tenantId = requireTenantId(ctx);
    if (propertyId) assertPropertyAccess(ctx, propertyId);
    const propWhere = propertyId ? { propertyId } : propertyScopeWhere(ctx);

    return this.prisma.withTenant(tenantId, async (tx) => {
      const [visitorsByCategory, deliveriesByStatus, incidentsByCategory, patrolsByStatus] =
        await Promise.all([
          tx.visitorPass.groupBy({
            by: ["visitorCategory"],
            where: { tenantId, ...propWhere, deletedAt: null },
            _count: { _all: true },
          }),
          tx.delivery.groupBy({
            by: ["status"],
            where: { tenantId, ...propWhere, deletedAt: null },
            _count: { _all: true },
          }),
          tx.securityIncident.groupBy({
            by: ["incidentCategory", "priority"],
            where: { tenantId, ...propWhere, deletedAt: null },
            _count: { _all: true },
          }),
          tx.patrolExecution.groupBy({
            by: ["status"],
            where: { tenantId, ...propWhere },
            _count: { _all: true },
          }),
        ]);

      return {
        visitorsByCategory: visitorsByCategory.map((r) => ({ category: r.visitorCategory, count: r._count._all })),
        deliveriesByStatus: deliveriesByStatus.map((r) => ({ status: r.status, count: r._count._all })),
        incidentsByCategory: incidentsByCategory.map((r) => ({
          category: r.incidentCategory,
          priority: r.priority,
          count: r._count._all,
        })),
        patrolsByStatus: patrolsByStatus.map((r) => ({ status: r.status, count: r._count._all })),
      };
    });
  }
}
