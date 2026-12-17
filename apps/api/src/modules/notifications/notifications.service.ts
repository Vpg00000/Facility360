import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PERMISSIONS } from "@facility360/permissions";
import {
  BroadcastNotificationInput,
  CategoryNotificationPrefsInput,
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
    private readonly realtime: RealtimePublisher,
    private readonly config: ConfigService
  ) {}

  /**
   * Honest delivery status. IN_APP is delivered to the platform inbox.
   * External channels require a configured provider adapter; none are
   * configured by default, so they are marked SKIPPED_UNCONFIGURED rather
   * than falsely claiming delivery.
   */
  private channelDeliveryStatus(channel: string): string {
    if (channel === "IN_APP") return "DELIVERED";
    const providerKey: Record<string, string> = {
      EMAIL: "SMTP_URL",
      SMS: "SMS_PROVIDER_KEY",
      WHATSAPP: "WHATSAPP_PROVIDER_KEY",
      PUSH: "PUSH_PROVIDER_KEY",
    };
    const key = providerKey[channel];
    return key && this.config.get<string>(key) ? "QUEUED" : "SKIPPED_UNCONFIGURED";
  }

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

    // Sending to another user requires the dedicated send permission;
    // users may always notify themselves.
    if (
      targetUserId !== ctx.userId &&
      !ctx.permissions.includes(PERMISSIONS.NOTIFICATIONS_SEND) &&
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
          where: { tenantId, userId: targetUserId, status: "ACTIVE" },
        });
        if (!member) {
          throw new NotFoundException("Target recipient is not an active member of this organisation.");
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
      const categoryPref = await tx.notificationCategoryPreference.findUnique({
        where: {
          tenantId_userId_category: {
            tenantId,
            userId: targetUserId,
            category: dto.category,
          },
        },
      });

      // Emergency policy: IN_APP emergency alerts are never suppressed by
      // preferences; other channels still honour them.
      const isEmergency = dto.category === "EMERGENCY";
      const channelAllowed =
        dto.channel === "IN_APP"
          ? isEmergency || (categoryPref?.inAppEnabled ?? prefs?.inAppEnabled ?? true)
          : dto.channel === "EMAIL"
          ? (categoryPref?.emailEnabled ?? prefs?.emailEnabled ?? true)
          : dto.channel === "PUSH"
          ? (categoryPref?.pushEnabled ?? prefs?.pushEnabled ?? true)
          : dto.channel === "SMS"
          ? (categoryPref?.smsEnabled ?? prefs?.smsEnabled ?? false)
          : (categoryPref?.whatsappEnabled ?? prefs?.whatsappEnabled ?? false);

      const deliveryStatus = channelAllowed
        ? this.channelDeliveryStatus(dto.channel)
        : "SKIPPED_BY_PREFERENCE";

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
          deliveryStatus,
        },
      });

      if (deliveryStatus === "DELIVERED" || deliveryStatus === "QUEUED") {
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
   * Broadcast a notification to organisation members. Audience is resolved
   * entirely server-side: org-wide, a single in-scope property, or members
   * holding approved role codes. Requires NOTIFICATIONS_BROADCAST; emergency
   * broadcasts additionally require SOS_MANAGE.
   */
  async broadcastNotification(ctx: ServerAuthContext, dto: BroadcastNotificationInput) {
    const tenantId = requireTenantId(ctx);
    const isEmergency = dto.category === "EMERGENCY";
    const canBroadcast =
      ctx.permissions.includes(PERMISSIONS.NOTIFICATIONS_BROADCAST) ||
      ctx.isPlatformUser;
    if (!canBroadcast) {
      throw new ForbiddenException({
        code: "BROADCAST_FORBIDDEN",
        message: "You do not have permission to broadcast notifications.",
      });
    }
    if (isEmergency && !ctx.permissions.includes(PERMISSIONS.SOS_MANAGE) && !ctx.isPlatformUser) {
      throw new ForbiddenException({
        code: "EMERGENCY_BROADCAST_FORBIDDEN",
        message: "Emergency broadcasts require the security-operations permission.",
      });
    }

    return this.prisma.withTenant(tenantId, async (tx) => {
      // Property-targeted broadcasts must reference a real property in this
      // tenant that the sender is actually allowed to access.
      if (dto.propertyId) {
        const property = await tx.property.findFirst({
          where: { id: dto.propertyId, tenantId },
          select: { id: true },
        });
        if (!property) {
          throw new NotFoundException("Property not found in this organisation.");
        }
        if (
          ctx.allowedPropertyIds !== null &&
          !ctx.allowedPropertyIds.includes(dto.propertyId)
        ) {
          throw new ForbiddenException({
            code: "PROPERTY_SCOPE_DENIED",
            message: "You cannot broadcast to a property outside your scope.",
          });
        }
      } else if (ctx.allowedPropertyIds !== null && ctx.allowedPropertyIds.length > 0) {
        // Property-scoped users must target a property — no org-wide blast.
        throw new ForbiddenException({
          code: "PROPERTY_SCOPE_REQUIRED",
          message: "Organisation-wide broadcast requires organisation-level scope.",
        });
      }

      // Resolve the recipient set server-side.
      const memberRows = await tx.organisationMember.findMany({
        where: { tenantId, status: "ACTIVE" },
        select: { userId: true },
      });
      let recipientIds = new Set(memberRows.map((m) => m.userId));

      if (dto.roleCodes && dto.roleCodes.length > 0) {
        const assignments = await tx.userRoleAssignment.findMany({
          where: {
            tenantId,
            role: { code: { in: dto.roleCodes } },
          },
          select: { userId: true },
          distinct: ["userId"],
        });
        const roleUsers = new Set(assignments.map((a) => a.userId));
        recipientIds = new Set([...recipientIds].filter((id) => roleUsers.has(id)));
      }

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

      // Apply per-user channel + per-category preferences.
      const userIds = [...recipientIds];
      const [prefs, categoryPrefs] = await Promise.all([
        tx.notificationPreference.findMany({
          where: { tenantId, userId: { in: userIds } },
        }),
        tx.notificationCategoryPreference.findMany({
          where: { tenantId, userId: { in: userIds }, category: dto.category },
        }),
      ]);
      const prefByUser = new Map(prefs.map((p) => [p.userId, p]));
      const catByUser = new Map(categoryPrefs.map((p) => [p.userId, p]));

      const channelAllowed = (userId: string) => {
        const p = prefByUser.get(userId);
        const c = catByUser.get(userId);
        const pick = (global: boolean | undefined, override: boolean | undefined, fallback: boolean) =>
          override ?? global ?? fallback;
        // Emergency IN_APP is never suppressed.
        if (isEmergency && dto.channel === "IN_APP") return true;
        switch (dto.channel) {
          case "EMAIL": return pick(p?.emailEnabled, c?.emailEnabled, true);
          case "SMS": return pick(p?.smsEnabled, c?.smsEnabled, false);
          case "WHATSAPP": return pick(p?.whatsappEnabled, c?.whatsappEnabled, false);
          case "PUSH": return pick(p?.pushEnabled, c?.pushEnabled, true);
          default: return pick(p?.inAppEnabled, c?.inAppEnabled, true);
        }
      };

      const targets = userIds.filter(channelAllowed);
      const skipped = userIds.length - targets.length;
      const deliveryStatus = this.channelDeliveryStatus(dto.channel);
      const audience = dto.propertyId
        ? "PROPERTY"
        : dto.roleCodes?.length
        ? "ROLE"
        : "ORGANISATION";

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
            deliveryStatus,
          })),
          skipDuplicates: true,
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

      // Broadcast audit record — recipient count + audience, never the body.
      await tx.notificationBroadcast.create({
        data: {
          tenantId,
          actorId: ctx.userId,
          channel: dto.channel,
          category: dto.category,
          title: dto.title.slice(0, 160),
          audience,
          propertyId: dto.propertyId ?? null,
          roleCodes: dto.roleCodes ?? [],
          recipientCount: targets.length,
          skippedCount: skipped,
          emergency: isEmergency,
        },
      });

      return {
        recipientCount: targets.length,
        skippedByPreference: skipped,
        scopedToProperty: dto.propertyId ?? null,
        audience,
        deliveryStatus,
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

  /**
   * Per-category channel overrides. Returns stored overrides merged over the
   * global defaults so the UI can render effective values per category.
   */
  async listCategoryPreferences(ctx: ServerAuthContext) {
    if (!ctx.activeTenantId) return { categories: [] };
    const tenantId = ctx.activeTenantId;
    return this.prisma.withTenant(tenantId, async (tx) => {
      const [global, overrides] = await Promise.all([
        tx.notificationPreference.findUnique({
          where: { tenantId_userId: { tenantId, userId: ctx.userId } },
        }),
        tx.notificationCategoryPreference.findMany({
          where: { tenantId, userId: ctx.userId },
        }),
      ]);
      const defaults = {
        inAppEnabled: global?.inAppEnabled ?? true,
        emailEnabled: global?.emailEnabled ?? true,
        smsEnabled: global?.smsEnabled ?? false,
        whatsappEnabled: global?.whatsappEnabled ?? false,
        pushEnabled: global?.pushEnabled ?? true,
      };
      const byCategory = new Map(overrides.map((o) => [o.category, o]));
      const categories = [
        "COMPLAINT", "WORK_ORDER", "SLA", "VISITOR", "PAYMENT",
        "EVENT", "EMERGENCY", "GENERAL", "STORAGE",
      ].map((category) => {
        const o = byCategory.get(category);
        return {
          category,
          overridden: Boolean(o),
          inAppEnabled: o?.inAppEnabled ?? defaults.inAppEnabled,
          emailEnabled: o?.emailEnabled ?? defaults.emailEnabled,
          smsEnabled: o?.smsEnabled ?? defaults.smsEnabled,
          whatsappEnabled: o?.whatsappEnabled ?? defaults.whatsappEnabled,
          pushEnabled: o?.pushEnabled ?? defaults.pushEnabled,
        };
      });
      return { categories };
    });
  }

  async upsertCategoryPreference(
    ctx: ServerAuthContext,
    dto: CategoryNotificationPrefsInput
  ) {
    const tenantId = requireTenantId(ctx);
    const { category, ...channels } = dto;
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.notificationCategoryPreference.upsert({
        where: {
          tenantId_userId_category: { tenantId, userId: ctx.userId, category },
        },
        update: channels,
        create: { tenantId, userId: ctx.userId, category, ...channels },
      })
    );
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
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.userProfile.upsert({
        where: { userId: ctx.userId },
        update: { preferredLocale: dto.preferredLocale },
        create: {
          userId: ctx.userId,
          fullName: ctx.email,
          preferredLocale: dto.preferredLocale,
          timezone: "Asia/Kolkata",
        },
      })
    );
  }
}
