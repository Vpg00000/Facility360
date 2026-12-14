import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PERMISSIONS } from "@facility360/permissions";
import {
  BroadcastNotificationInput,
  SendNotificationInput,
  UpdateLocaleInput,
  UpdateNotificationPrefsInput,
} from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { RealtimePublisher } from "../../common/realtime.publisher";
import { requireTenantId } from "../../common/scope.helper";

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimePublisher
  ) {}

  async listMyNotifications(ctx: ServerAuthContext) {
    if (!ctx.activeTenantId) {
      return { items: [], unreadCount: 0 };
    }
    const tenantId = ctx.activeTenantId;
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [items, unreadCount] = await Promise.all([
        tx.notification.findMany({
          where: { tenantId, userId: ctx.userId },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        tx.notification.count({
          where: { tenantId, userId: ctx.userId, isRead: false },
        }),
      ]);
      return { items, unreadCount };
    });
  }

  async sendNotification(ctx: ServerAuthContext, dto: SendNotificationInput) {
    const tenantId = requireTenantId(ctx);
    const targetUserId = dto.targetUserId ?? ctx.userId;

    // Sending to another user requires a management-level permission;
    // users may always notify themselves.
    if (
      targetUserId !== ctx.userId &&
      !ctx.permissions.includes(PERMISSIONS.NOTICE_MANAGE) &&
      !ctx.isPlatformUser
    ) {
      throw new ForbiddenException({
        code: "NOTIFICATION_FORBIDDEN",
        message: "You do not have permission to send notifications to other users.",
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      if (targetUserId !== ctx.userId) {
        const member = await tx.organisationMember.findFirst({
          where: { tenantId, userId: targetUserId },
        });
        if (!member) {
          throw new NotFoundException("Target recipient is not a member of this organisation.");
        }
      }

      if (dto.dedupeKey) {
        const existing = await tx.notification.findUnique({
          where: {
            tenantId_userId_dedupeKey: {
              tenantId,
              userId: targetUserId,
              dedupeKey: dto.dedupeKey,
            },
          },
        });
        if (existing) {
          return { notification: existing, deduplicated: true };
        }
      }

      const prefs = await tx.notificationPreference.findUnique({
        where: { tenantId_userId: { tenantId, userId: targetUserId } },
      });

      const channelAllowed =
        dto.channel === "IN_APP"
          ? (prefs?.inAppEnabled ?? true)
          : dto.channel === "EMAIL"
          ? (prefs?.emailEnabled ?? true)
          : dto.channel === "PUSH"
          ? (prefs?.pushEnabled ?? true)
          : dto.channel === "SMS"
          ? (prefs?.smsEnabled ?? false)
          : (prefs?.whatsappEnabled ?? false);

      const notification = await tx.notification.create({
        data: {
          tenantId,
          userId: targetUserId,
          channel: dto.channel,
          category: dto.category,
          title: dto.title,
          body: dto.body,
          entityType: dto.entityType,
          entityId: dto.entityId,
          dedupeKey: dto.dedupeKey,
          deliveryStatus: channelAllowed ? "DELIVERED" : "SKIPPED_BY_PREFERENCE",
        },
      });

      if (channelAllowed) {
        this.realtime.publish({
          type: "notification:new",
          tenantId,
          userId: targetUserId,
          payload: {
            id: notification.id,
            title: notification.title,
            category: notification.category,
            channel: notification.channel,
          },
        });
      }

      return { notification, deduplicated: false };
    });
  }

  /**
   * Broadcast a notification to organisation members, optionally scoped to a
   * single property. Recipients are resolved from active organisation
   * memberships plus active property occupancies. Requires NOTICE_MANAGE.
   */
  async broadcastNotification(ctx: ServerAuthContext, dto: BroadcastNotificationInput) {
    const tenantId = requireTenantId(ctx);
    if (
      !ctx.permissions.includes(PERMISSIONS.NOTICE_MANAGE) &&
      !ctx.isPlatformUser
    ) {
      throw new ForbiddenException({
        code: "BROADCAST_FORBIDDEN",
        message: "You do not have permission to broadcast notifications.",
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Resolve the recipient set.
      const memberRows = await tx.organisationMember.findMany({
        where: { tenantId, status: "ACTIVE" },
        select: { userId: true },
      });
      const recipientIds = new Set(memberRows.map((m) => m.userId));

      if (dto.propertyId) {
        // Narrow to users with an access scope covering this property
        // (property-scoped roles or org-wide scope) plus active occupancies.
        const scoped = await tx.accessScope.findMany({
          where: {
            tenantId,
            OR: [
              { scopeType: "ORGANISATION" },
              { scopeType: "PROPERTY", scopeEntityId: dto.propertyId },
            ],
          },
          select: { assignment: { select: { userId: true } } },
        });
        const occupancyRows = await tx.propertyOccupancy.findMany({
          where: { tenantId, propertyId: dto.propertyId, isActive: true, moveOutDate: null },
          select: { userId: true },
        });
        const allowed = new Set<string>([
          ...scoped.map((s) => s.assignment.userId),
          ...occupancyRows.map((o) => o.userId),
        ]);
        for (const id of [...recipientIds]) {
          if (!allowed.has(id)) recipientIds.delete(id);
        }
      }

      // Apply per-user channel preferences.
      const prefs = await tx.notificationPreference.findMany({
        where: { tenantId, userId: { in: [...recipientIds] } },
      });
      const prefByUser = new Map(prefs.map((p) => [p.userId, p]));

      const channelAllowed = (userId: string) => {
        const p = prefByUser.get(userId);
        switch (dto.channel) {
          case "EMAIL": return p?.emailEnabled ?? true;
          case "SMS": return p?.smsEnabled ?? false;
          case "WHATSAPP": return p?.whatsappEnabled ?? false;
          case "PUSH": return p?.pushEnabled ?? true;
          default: return p?.inAppEnabled ?? true;
        }
      };

      const targets = [...recipientIds].filter(channelAllowed);
      const skipped = recipientIds.size - targets.length;

      if (targets.length > 0) {
        await tx.notification.createMany({
          data: targets.map((userId) => ({
            tenantId,
            userId,
            channel: dto.channel,
            category: dto.category,
            title: dto.title,
            body: dto.body,
            entityType: dto.entityType ?? null,
            entityId: dto.entityId ?? null,
            dedupeKey: dto.dedupeKey ?? null,
            deliveryStatus: "DELIVERED",
          })),
        });

        this.realtime.publish({
          type: "notification:broadcast",
          tenantId,
          userIds: targets,
          payload: {
            title: dto.title,
            category: dto.category,
            channel: dto.channel,
            recipientCount: targets.length,
          },
        });
      }

      return {
        recipientCount: targets.length,
        skippedByPreference: skipped,
        scopedToProperty: dto.propertyId ?? null,
      };
    });
  }

  async markRead(ctx: ServerAuthContext, notificationId: string) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, async (tx) => {
      const existing = await tx.notification.findFirst({
        where: { id: notificationId, tenantId, userId: ctx.userId },
      });
      if (!existing) {
        throw new NotFoundException("Notification not found.");
      }
      return tx.notification.update({
        where: { id: existing.id },
        data: { isRead: true, readAt: existing.readAt ?? new Date() },
      });
    });
  }

  async markAllRead(ctx: ServerAuthContext) {
    if (!ctx.activeTenantId) {
      return { updatedCount: 0 };
    }
    const tenantId = ctx.activeTenantId;
    const res = await this.prisma.withTenant(tenantId, (tx) =>
      tx.notification.updateMany({
        where: { tenantId, userId: ctx.userId, isRead: false },
        data: { isRead: true, readAt: new Date() },
      })
    );
    return { updatedCount: res.count };
  }

  async getPreferences(ctx: ServerAuthContext) {
    if (!ctx.activeTenantId) {
      return {
        inAppEnabled: true,
        emailEnabled: true,
        smsEnabled: false,
        whatsappEnabled: false,
        pushEnabled: true,
      };
    }
    const tenantId = ctx.activeTenantId;
    return this.prisma.withTenant(tenantId, async (tx) => {
      const prefs = await tx.notificationPreference.findUnique({
        where: { tenantId_userId: { tenantId, userId: ctx.userId } },
      });
      return (
        prefs ?? {
          tenantId,
          userId: ctx.userId,
          inAppEnabled: true,
          emailEnabled: true,
          smsEnabled: false,
          whatsappEnabled: false,
          pushEnabled: true,
        }
      );
    });
  }

  async updatePreferences(ctx: ServerAuthContext, dto: UpdateNotificationPrefsInput) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationPreference.upsert({
        where: { tenantId_userId: { tenantId, userId: ctx.userId } },
        update: dto,
        create: { tenantId, userId: ctx.userId, ...dto },
      })
    );
  }

  async updatePreferredLocale(ctx: ServerAuthContext, dto: UpdateLocaleInput) {
    return this.prisma.client.userProfile.upsert({
      where: { userId: ctx.userId },
      update: { preferredLocale: dto.preferredLocale },
      create: {
        userId: ctx.userId,
        fullName: ctx.email,
        preferredLocale: dto.preferredLocale,
        timezone: "Asia/Kolkata",
      },
    });
  }
}
