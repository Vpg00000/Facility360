import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

function escapeText(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderTemplateText(template: string, variables: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) =>
    key in variables ? escapeText(variables[key]) : "",
  );
}

@Injectable()
export class CommunicationService {
  constructor(private readonly prisma: PrismaService) {}

  getChannelStatuses() {
    return [
      { channel: "IN_APP", status: "CONNECTED", provider: "PostgreSQL + Notification Inbox" },
      { channel: "REALTIME", status: "CONNECTED", provider: "RealtimeGateway (Redis Pub/Sub)" },
      {
        channel: "EMAIL",
        status: process.env.SMTP_HOST ? "CONNECTED" : "CONFIGURATION_REQUIRED",
        provider: process.env.SMTP_HOST ?? "SMTP / SendGrid / SES",
      },
      {
        channel: "SMS",
        status: process.env.SMS_PROVIDER_URL ? "CONNECTED" : "CONFIGURATION_REQUIRED",
        provider: process.env.SMS_PROVIDER_URL ? "Configured DLT SMS Gateway" : "DLT SMS Provider",
      },
      {
        channel: "WHATSAPP",
        status: process.env.WHATSAPP_TOKEN ? "CONNECTED" : "CONFIGURATION_REQUIRED",
        provider: process.env.WHATSAPP_TOKEN ? "WhatsApp Business Cloud API" : "WhatsApp Business API",
      },
      {
        channel: "PUSH",
        status: process.env.FCM_SERVER_KEY ? "CONNECTED" : "CONFIGURATION_REQUIRED",
        provider: process.env.FCM_SERVER_KEY ? "FCM / Expo Push" : "FCM / APNs / Web Push",
      },
    ];
  }

  async getUnreadCount(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    const unread = await this.prisma.withTenant(tenantId, (tx) =>
      tx.notification.count({ where: { tenantId, userId: ctx.userId, isRead: false } }),
    );
    return { unread };
  }

  async listTemplates(ctx: ServerAuthContext, language?: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationTemplate.findMany({
        where: { tenantId, ...(language ? { language } : {}) },
        orderBy: [{ code: "asc" }, { language: "asc" }, { version: "desc" }],
      }),
    );
  }

  async createTemplate(
    ctx: ServerAuthContext,
    dto: {
      code: string;
      name: string;
      notificationType: string;
      channel?: string;
      language?: string;
      subject: string;
      body: string;
      variables?: string[];
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const code = dto.code.trim().toUpperCase();
    const channel = (dto.channel ?? "IN_APP").toUpperCase();
    const language = (dto.language ?? "en").toLowerCase();

    return this.prisma.withTenant(tenantId, async (tx) => {
      const latest = await tx.notificationTemplate.findFirst({
        where: { tenantId, code, channel, language },
        orderBy: { version: "desc" },
      });
      return tx.notificationTemplate.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          notificationType: dto.notificationType.trim().toUpperCase(),
          channel,
          language,
          subject: dto.subject.trim(),
          body: dto.body,
          variablesJson: (dto.variables ?? []) as any,
          version: (latest?.version ?? 0) + 1,
          updatedById: ctx.userId,
        },
      });
    });
  }

  async enqueueOutboxNotification(
    ctx: ServerAuthContext,
    dto: {
      recipientUserId?: string;
      channel: "IN_APP" | "EMAIL" | "SMS" | "WHATSAPP" | "PUSH";
      category: string;
      priority?: "LOW" | "NORMAL" | "HIGH" | "CRITICAL" | "EMERGENCY";
      language?: string;
      templateCode?: string;
      variables?: Record<string, unknown>;
      title?: string;
      body?: string;
      sourceModule: string;
      sourceRecordId?: string;
      dedupeKey: string;
    },
  ) {
    const tenantId = requireTenantId(ctx);
    const targetUserId = dto.recipientUserId ?? ctx.userId;
    const priority = dto.priority ?? "NORMAL";
    const language = (dto.language ?? "en").toLowerCase();

    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.notificationOutboxEvent.findFirst({
        where: { tenantId, dedupeKey: dto.dedupeKey },
      });
      if (existing) return { duplicate: true, event: existing };

      // Check consent for SMS/WHATSAPP unless EMERGENCY
      if ((dto.channel === "SMS" || dto.channel === "WHATSAPP") && priority !== "EMERGENCY") {
        const consent = await tx.notificationConsent.findFirst({
          where: { tenantId, userId: targetUserId, channel: dto.channel },
        });
        if (consent && !consent.granted) {
          throw new BadRequestException(`User has withdrawn consent for ${dto.channel} notifications`);
        }
      }

      let renderedTitle = dto.title ?? "Facility360 Notification";
      let renderedBody = dto.body ?? "";

      if (dto.templateCode) {
        const tpl =
          (await tx.notificationTemplate.findFirst({
            where: { tenantId, code: dto.templateCode.toUpperCase(), channel: dto.channel, language },
            orderBy: { version: "desc" },
          })) ??
          (await tx.notificationTemplate.findFirst({
            where: { tenantId, code: dto.templateCode.toUpperCase(), language: "en" },
            orderBy: { version: "desc" },
          }));
        if (tpl) {
          renderedTitle = renderTemplateText(tpl.subject, dto.variables ?? {});
          renderedBody = renderTemplateText(tpl.body, dto.variables ?? {});
        }
      }

      let deliveryStatus = "QUEUED";
      let providerMessage = "Queued in transactional outbox";
      let deliveredAt: Date | null = null;

      if (dto.channel === "IN_APP") {
        await tx.notification.upsert({
          where: {
            tenantId_userId_dedupeKey: { tenantId, userId: targetUserId, dedupeKey: dto.dedupeKey },
          },
          create: {
            tenantId,
            userId: targetUserId,
            channel: "IN_APP",
            category: dto.category.toUpperCase(),
            title: renderedTitle.slice(0, 160),
            body: renderedBody,
            entityType: dto.sourceModule,
            entityId: dto.sourceRecordId,
            dedupeKey: dto.dedupeKey,
            deliveryStatus: "DELIVERED",
          },
          update: {},
        });
        deliveryStatus = "DELIVERED";
        providerMessage = "Delivered to in-app notification inbox";
        deliveredAt = new Date();
      } else {
        const chStatus = this.getChannelStatuses().find((c) => c.channel === dto.channel);
        if (chStatus?.status === "CONFIGURATION_REQUIRED") {
          deliveryStatus = "CONFIGURATION_REQUIRED";
          providerMessage = `${dto.channel} provider is not configured`;
        }
      }

      const event = await tx.notificationOutboxEvent.create({
        data: {
          tenantId,
          recipientUserId: targetUserId,
          channel: dto.channel,
          category: dto.category.toUpperCase(),
          priority,
          language,
          title: renderedTitle.slice(0, 180),
          body: renderedBody,
          sourceModule: dto.sourceModule.toUpperCase(),
          sourceRecordId: dto.sourceRecordId,
          dedupeKey: dto.dedupeKey,
          deliveryStatus,
          providerMessage,
          deliveredAt,
        },
      });

      return { duplicate: false, event };
    });
  }

  async listOutboxDeliveries(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationOutboxEvent.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    );
  }

  async registerDevice(
    ctx: ServerAuthContext,
    dto: { platform: "WEB" | "IOS" | "ANDROID"; deviceToken: string },
  ) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationDevice.upsert({
        where: {
          tenantId_userId_deviceToken: { tenantId, userId: ctx.userId, deviceToken: dto.deviceToken.trim() },
        },
        create: {
          tenantId,
          userId: ctx.userId,
          platform: dto.platform,
          deviceToken: dto.deviceToken.trim(),
          isActive: true,
        },
        update: { isActive: true, lastSeenAt: new Date(), revokedAt: null },
      }),
    );
  }

  async revokeDevice(ctx: ServerAuthContext, deviceId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const dev = await tx.notificationDevice.findFirst({ where: { id: deviceId, tenantId, userId: ctx.userId } });
      if (!dev) throw new NotFoundException("Device registration not found");
      return tx.notificationDevice.update({
        where: { id: deviceId },
        data: { isActive: false, revokedAt: new Date() },
      });
    });
  }

  async upsertConsent(
    ctx: ServerAuthContext,
    dto: { channel: "EMAIL" | "SMS" | "WHATSAPP" | "PUSH"; consentType?: string; granted: boolean },
  ) {
    const tenantId = requireTenantId(ctx);
    const consentType = (dto.consentType ?? "TRANSACTIONAL").toUpperCase();
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationConsent.upsert({
        where: {
          tenantId_userId_channel_consentType: { tenantId, userId: ctx.userId, channel: dto.channel, consentType },
        },
        create: {
          tenantId,
          userId: ctx.userId,
          channel: dto.channel,
          consentType,
          granted: dto.granted,
          grantedAt: dto.granted ? new Date() : null,
          withdrawnAt: dto.granted ? null : new Date(),
        },
        update: {
          granted: dto.granted,
          ...(dto.granted ? { grantedAt: new Date(), withdrawnAt: null } : { withdrawnAt: new Date() }),
        },
      }),
    );
  }

  async listMyConsents(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationConsent.findMany({ where: { tenantId, userId: ctx.userId } }),
    );
  }
}
