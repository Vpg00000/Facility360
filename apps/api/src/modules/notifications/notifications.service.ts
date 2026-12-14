import { Injectable, NotFoundException } from "@nestjs/common";
import {
  SendNotificationInput,
  UpdateLocaleInput,
  UpdateNotificationPrefsInput,
} from "@facility360/validation";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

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

      return { notification, deduplicated: false };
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
