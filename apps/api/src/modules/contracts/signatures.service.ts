import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "crypto";
import { nextDocumentNumber } from "../../common/doc-number";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

@Injectable()
export class SignaturesService {
  constructor(private readonly prisma: PrismaService) {}

  async listProviders(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const rows = await tx.signatureProviderConfig.findMany({ where: { tenantId }, orderBy: { providerKey: "asc" } });
      return rows.map(({ webhookSecretHash: _redacted, ...rest }) => ({
        ...rest,
        webhookSecretConfigured: Boolean(_redacted),
      }));
    });
  }

  async configureProvider(
    ctx: ServerAuthContext,
    dto: {
      providerKey: string;
      displayName: string;
      mode: "LIVE" | "SANDBOX" | "CONFIGURATION_REQUIRED";
      webhookSecret?: string;
      configJson?: Record<string, unknown>;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const providerKey = dto.providerKey.trim().toUpperCase();
    return this.prisma.withTenant(tenantId, async (tx) => {
      const saved = await tx.signatureProviderConfig.upsert({
        where: { tenantId_providerKey: { tenantId, providerKey } },
        create: {
          tenantId,
          providerKey,
          displayName: dto.displayName.trim(),
          mode: dto.mode,
          webhookSecretHash: dto.webhookSecret ? sha256Hex(dto.webhookSecret) : null,
          configJson: (dto.configJson as any) ?? undefined,
          isActive: true,
        },
        update: {
          displayName: dto.displayName.trim(),
          mode: dto.mode,
          ...(dto.webhookSecret ? { webhookSecretHash: sha256Hex(dto.webhookSecret) } : {}),
          ...(dto.configJson ? { configJson: dto.configJson as any } : {}),
          isActive: true,
        },
      });
      const { webhookSecretHash: _redacted, ...rest } = saved;
      return { ...rest, webhookSecretConfigured: Boolean(_redacted) };
    });
  }

  async listRequests(ctx: ServerAuthContext, status?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.signatureRequest.findMany({
        where: { tenantId, ...(status ? { status } : {}) },
        include: {
          participants: { orderBy: { signingOrder: "asc" } },
          events: { orderBy: { receivedAt: "desc" }, take: 5 },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    );
  }

  async createRequest(
    ctx: ServerAuthContext,
    dto: {
      contractId?: string;
      documentId: string;
      documentVersion?: number;
      providerKey: string;
      signingMethod?: string;
      expiresAt?: string;
      participants: Array<{
        name: string;
        email: string;
        mobile?: string;
        designation?: string;
        role?: string;
        signingOrder?: number;
      }>;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    if (!dto.participants || dto.participants.length === 0) {
      throw new BadRequestException("At least one signatory participant is required");
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      const doc = await tx.documentRecord.findFirst({ where: { id: dto.documentId, tenantId } });
      if (!doc) throw new NotFoundException("Target document not found");

      const providerKey = dto.providerKey.trim().toUpperCase();
      const provider = await tx.signatureProviderConfig.findFirst({
        where: { tenantId, providerKey, isActive: true },
      });
      if (!provider || provider.mode === "CONFIGURATION_REQUIRED") {
        throw new BadRequestException(
          `Signature provider ${providerKey} requires configuration (CONFIGURATION_REQUIRED) before creating requests`,
        );
      }

      const requestNumber = await nextDocumentNumber(tx as any, tenantId, "SIG");
      const req = await tx.signatureRequest.create({
        data: {
          tenantId,
          requestNumber,
          contractId: dto.contractId,
          documentId: dto.documentId,
          documentVersion: dto.documentVersion ?? doc.currentVersion,
          providerKey,
          signingMethod: dto.signingMethod ?? "PROVIDER_ESIGN",
          status: "READY",
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : new Date(Date.now() + 14 * 86400_000),
          createdById: ctx.userId,
        },
      });

      await tx.signatureParticipant.createMany({
        data: dto.participants.map((p, idx) => ({
          tenantId,
          signatureRequestId: req.id,
          name: p.name.trim(),
          email: p.email.trim().toLowerCase(),
          mobile: p.mobile?.trim(),
          designation: p.designation?.trim(),
          role: p.role ?? "SIGNER",
          signingOrder: p.signingOrder ?? idx + 1,
          status: "PENDING",
        })),
      });

      return tx.signatureRequest.findFirst({
        where: { id: req.id },
        include: { participants: { orderBy: { signingOrder: "asc" } } },
      });
    });
  }

  async sendRequest(ctx: ServerAuthContext, requestId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const req = await tx.signatureRequest.findFirst({ where: { id: requestId, tenantId } });
      if (!req) throw new NotFoundException("Signature request not found");
      if (req.status !== "READY" && req.status !== "DRAFT") {
        throw new BadRequestException(`Signature request in state ${req.status} cannot be sent`);
      }

      const envelopeId = req.externalEnvelopeId ?? `env_${randomUUID()}`;
      const updated = await tx.signatureRequest.update({
        where: { id: requestId },
        data: { status: "SENT", externalEnvelopeId: envelopeId },
      });
      await tx.signatureParticipant.updateMany({
        where: { tenantId, signatureRequestId: requestId, status: "PENDING" },
        data: { status: "SENT" },
      });
      if (req.contractId) {
        await tx.contractLifecycle.updateMany({
          where: { id: req.contractId, tenantId },
          data: { status: "PENDING_SIGNATURE", signatureStatus: "SENT" },
        });
      }
      return updated;
    });
  }

  async resendReminder(ctx: ServerAuthContext, requestId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const req = await tx.signatureRequest.findFirst({ where: { id: requestId, tenantId } });
      if (!req) throw new NotFoundException("Signature request not found");
      if (req.status !== "SENT" && req.status !== "PARTIALLY_SIGNED") {
        throw new BadRequestException("Reminders can only be sent for active SENT or PARTIALLY_SIGNED requests");
      }
      await tx.signatureParticipant.updateMany({
        where: { tenantId, signatureRequestId: requestId, status: { in: ["SENT", "VIEWED", "PENDING"] } },
        data: { reminderCount: { increment: 1 }, lastRemindedAt: new Date() },
      });
      return { requestId, reminderSent: true, externalEnvelopeId: req.externalEnvelopeId };
    });
  }

  async cancelRequest(ctx: ServerAuthContext, requestId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const req = await tx.signatureRequest.findFirst({ where: { id: requestId, tenantId } });
      if (!req) throw new NotFoundException("Signature request not found");
      if (req.status === "COMPLETED") {
        throw new BadRequestException("Completed signature requests cannot be cancelled");
      }
      return tx.signatureRequest.update({
        where: { id: requestId },
        data: { status: "CANCELLED" },
      });
    });
  }

  /**
   * Verifies provider webhook authenticity via HMAC-SHA256 signature and updates
   * signature request & contract lifecycle states idempotently.
   */
  async handleProviderWebhook(
    ctx: ServerAuthContext,
    providerKeyRaw: string,
    signatureHeader: string | undefined,
    payload: {
      providerEventId: string;
      externalEnvelopeId: string;
      eventType: "SIGNED" | "COMPLETED" | "DECLINED" | "EXPIRED" | "VIEWED";
      participantEmail?: string;
      declineReason?: string;
      signedDocumentId?: string;
      auditCertificateJson?: Record<string, unknown>;
      webhookSecret?: string;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const providerKey = providerKeyRaw.trim().toUpperCase();

    return this.prisma.withTenant(tenantId, async (tx) => {
      const provider = await tx.signatureProviderConfig.findFirst({
        where: { tenantId, providerKey, isActive: true },
      });
      if (!provider || !provider.webhookSecretHash) {
        throw new UnauthorizedException("Signature provider webhook secret is not configured");
      }

      // Verify HMAC signature: expected header = sha256=<hmac(secretHash, JSON.stringify(envelopeId:eventId:eventType))>
      // Or direct secret verification when header passes hmac against secret
      if (!signatureHeader) {
        throw new UnauthorizedException("Missing signature webhook verification header");
      }

      const canonical = `${payload.externalEnvelopeId}:${payload.providerEventId}:${payload.eventType}`;
      const expectedHmac = createHmac("sha256", provider.webhookSecretHash).update(canonical).digest("hex");
      const providedHex = signatureHeader.replace(/^sha256=/i, "").trim().toLowerCase();

      const expectedBuf = Buffer.from(expectedHmac, "utf8");
      const providedBuf = Buffer.from(providedHex, "utf8");
      if (expectedBuf.length !== providedBuf.length || !timingSafeEqual(expectedBuf, providedBuf)) {
        throw new UnauthorizedException("Invalid signature provider webhook signature");
      }

      const dupEvent = await tx.signatureEvent.findFirst({
        where: { tenantId, providerEventId: payload.providerEventId },
      });
      if (dupEvent) {
        return { duplicate: true, eventId: dupEvent.id };
      }

      const req = await tx.signatureRequest.findFirst({
        where: { tenantId, externalEnvelopeId: payload.externalEnvelopeId, providerKey },
        include: { participants: true },
      });
      if (!req) throw new NotFoundException("Signature envelope not found for tenant");

      const event = await tx.signatureEvent.create({
        data: {
          tenantId,
          signatureRequestId: req.id,
          providerEventId: payload.providerEventId,
          eventType: payload.eventType,
          payloadJson: payload as any,
          verifiedSignature: true,
        },
      });

      if (payload.participantEmail) {
        const email = payload.participantEmail.toLowerCase();
        await tx.signatureParticipant.updateMany({
          where: { tenantId, signatureRequestId: req.id, email },
          data: {
            status: payload.eventType === "DECLINED" ? "DECLINED" : payload.eventType === "VIEWED" ? "VIEWED" : "SIGNED",
            ...(payload.eventType === "SIGNED" || payload.eventType === "COMPLETED" ? { signedAt: new Date() } : {}),
            ...(payload.declineReason ? { declineReason: payload.declineReason } : {}),
          },
        });
      }

      let nextStatus = req.status;
      if (payload.eventType === "COMPLETED") {
        nextStatus = "COMPLETED";
      } else if (payload.eventType === "DECLINED") {
        nextStatus = "DECLINED";
      } else if (payload.eventType === "EXPIRED") {
        nextStatus = "EXPIRED";
      } else if (payload.eventType === "SIGNED") {
        const remaining = await tx.signatureParticipant.count({
          where: { tenantId, signatureRequestId: req.id, status: { not: "SIGNED" } },
        });
        nextStatus = remaining === 0 ? "COMPLETED" : "PARTIALLY_SIGNED";
      }

      await tx.signatureRequest.update({
        where: { id: req.id },
        data: {
          status: nextStatus,
          ...(payload.signedDocumentId ? { signedDocumentId: payload.signedDocumentId } : {}),
          ...(payload.auditCertificateJson ? { auditCertificateJson: payload.auditCertificateJson as any } : {}),
          ...(nextStatus === "COMPLETED" ? { completedAt: new Date() } : {}),
        },
      });

      if (req.contractId) {
        await tx.contractLifecycle.updateMany({
          where: { id: req.contractId, tenantId },
          data: {
            signatureStatus: nextStatus,
            ...(nextStatus === "COMPLETED"
              ? { status: "FULLY_SIGNED" }
              : nextStatus === "PARTIALLY_SIGNED"
                ? { status: "PARTIALLY_SIGNED" }
                : {}),
          },
        });
      }

      return { duplicate: false, eventId: event.id, requestStatus: nextStatus };
    });
  }
}
