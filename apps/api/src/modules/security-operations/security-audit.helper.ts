import crypto from "crypto";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  PersonStatus,
  Prisma,
  SecurityAuditEventType,
} from "@facility360/database";
import { RealtimePublisher } from "../../common/realtime.publisher";

@Injectable()
export class SecurityAuditHelper {
  constructor(
    private readonly config: ConfigService,
    private readonly realtime: RealtimePublisher
  ) {}

  getPassSigningSecret(): string {
    return (
      this.config.get<string>("JWT_ACCESS_SECRET") ??
      "facility360-dev-pass-hmac-key"
    );
  }

  mintSecurePassToken(tenantId: string, propertyId: string): string {
    const nonce = crypto.randomBytes(12).toString("hex").toUpperCase();
    const sig = crypto
      .createHmac("sha256", this.getPassSigningSecret())
      .update(`${tenantId}:${propertyId}:${nonce}`)
      .digest("hex")
      .slice(0, 16)
      .toUpperCase();
    return `F360P-${nonce}.${sig}`;
  }

  encryptWebhookSecret(rawSecret: string): string {
    const key = crypto
      .createHash("sha256")
      .update(this.getPassSigningSecret())
      .digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(rawSecret, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `enc:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
  }

  decryptWebhookSecret(stored: string): string {
    if (!stored.startsWith("enc:")) return stored;
    const [, ivHex, tagHex, dataHex] = stored.split(":");
    if (!ivHex || !tagHex || !dataHex) return stored;
    const key = crypto
      .createHash("sha256")
      .update(this.getPassSigningSecret())
      .digest();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  }

  verifySignedPassFormat(
    tenantId: string,
    propertyId: string,
    token: string
  ): boolean {
    if (!token.startsWith("F360P-")) return false;
    const body = token.slice(6);
    const parts = body.split(".");
    if (parts.length !== 2) return false;
    const [nonce, providedSig] = parts;
    if (!nonce || !providedSig || providedSig.length !== 16) return false;
    const expectedSig = crypto
      .createHmac("sha256", this.getPassSigningSecret())
      .update(`${tenantId}:${propertyId}:${nonce}`)
      .digest("hex")
      .slice(0, 16)
      .toUpperCase();
    try {
      return crypto.timingSafeEqual(
        Buffer.from(providedSig, "utf8"),
        Buffer.from(expectedSig, "utf8")
      );
    } catch {
      return false;
    }
  }

  /**
   * Resolves a tenant-scoped Person record for an authenticated User.
   * Reuses Prompt 07 PersonUserAccount link, or creates one atomically when
   * an operational user has not yet been profiled in Prompt 07.
   */
  async resolveOrEnsurePersonId(
    tx: Prisma.TransactionClient,
    tenantId: string,
    userId: string
  ): Promise<string> {
    const existingLink = await tx.personUserAccount.findUnique({
      where: { userId },
      include: { person: { select: { id: true, tenantId: true } } },
    });
    if (existingLink && existingLink.person.tenantId === tenantId) {
      return existingLink.personId;
    }

    const user = await tx.user.findUnique({
      where: { id: userId },
      include: { profile: { select: { fullName: true } } },
    });
    const person = await tx.person.create({
      data: {
        tenantId,
        fullName: user?.profile?.fullName ?? user?.displayName ?? user?.email ?? "Facility User",
        status: PersonStatus.ACTIVE,
        createdBy: userId,
      },
    });
    if (!existingLink) {
      await tx.personUserAccount.create({
        data: {
          personId: person.id,
          userId,
          linkedBy: userId,
          isPrimary: true,
        },
      });
    }
    return person.id;
  }

  async writeAudit(
    tx: Prisma.TransactionClient,
    params: {
      tenantId: string;
      propertyId?: string | null;
      eventType: SecurityAuditEventType;
      description: string;
      actorId: string;
      actorRole?: string | null;
      targetEntityType?: string | null;
      targetEntityId?: string | null;
      oldValues?: Record<string, unknown> | null;
      newValues?: Record<string, unknown> | null;
    }
  ) {
    return tx.securityAuditEvent.create({
      data: {
        tenantId: params.tenantId,
        propertyId: params.propertyId ?? null,
        eventType: params.eventType,
        description: params.description,
        actorId: params.actorId,
        actorRole: params.actorRole ?? null,
        targetEntityType: params.targetEntityType ?? null,
        targetEntityId: params.targetEntityId ?? null,
        oldValuesJson: (params.oldValues ?? undefined) as Prisma.InputJsonValue | undefined,
        newValuesJson: (params.newValues ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async notifyUsersInApp(
    tx: Prisma.TransactionClient,
    params: {
      tenantId: string;
      propertyId?: string | null;
      userIds: string[];
      title: string;
      body: string;
      category?: string;
      eventType: string;
      payload?: Record<string, unknown>;
    }
  ) {
    const uniqueIds = Array.from(new Set(params.userIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;

    await tx.notification.createMany({
      data: uniqueIds.map((userId) => ({
        tenantId: params.tenantId,
        userId,
        channel: "IN_APP",
        category: params.category ?? "SECURITY",
        title: params.title,
        body: params.body,
        entityType: params.eventType,
        deliveryStatus: "DELIVERED",
      })),
    });

    this.realtime.publish({
      type: params.eventType,
      tenantId: params.tenantId,
      propertyId: params.propertyId ?? undefined,
      userIds: uniqueIds,
      payload: params.payload,
    });
  }

  publishPropertySecurityEvent(
    tenantId: string,
    propertyId: string,
    type: string,
    payload: Record<string, unknown>
  ) {
    this.realtime.publish({
      type,
      tenantId,
      propertyId,
      payload,
    });
  }
}
