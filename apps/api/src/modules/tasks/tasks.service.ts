import { Injectable } from "@nestjs/common";
import { ComplaintStatus, WorkOrderStatus } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import { PrismaService } from "../../common/prisma.service";
import { propertyScopeWhere, requireTenantId } from "../../common/scope.helper";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";

export interface TaskItem {
  id: string;
  title: string;
  subtitle: string;
  dueAt?: string;
  kind: "complaint" | "work_order" | "event_approval" | "pm_due" | "event" | "booking";
}

export interface TaskSection {
  key: string;
  label: string;
  items: TaskItem[];
}

const OPEN_COMPLAINT = [
  ComplaintStatus.OPEN,
  ComplaintStatus.ACKNOWLEDGED,
  ComplaintStatus.IN_PROGRESS,
  ComplaintStatus.PENDING_VERIFICATION,
  ComplaintStatus.REOPENED,
];
const OPEN_WORK_ORDER = [
  WorkOrderStatus.SUBMITTED,
  WorkOrderStatus.READY_FOR_DISPATCH,
  WorkOrderStatus.ASSIGNED,
  WorkOrderStatus.ACCEPTED,
  WorkOrderStatus.IN_PROGRESS,
  WorkOrderStatus.ON_HOLD,
  WorkOrderStatus.WAITING_FOR_PARTS,
  WorkOrderStatus.WAITING_FOR_VENDOR,
  WorkOrderStatus.WAITING_FOR_ACCESS,
  WorkOrderStatus.WAITING_FOR_APPROVAL,
  WorkOrderStatus.COMPLETION_SUBMITTED,
  WorkOrderStatus.PENDING_VERIFICATION,
  WorkOrderStatus.VERIFICATION_REJECTED,
];

/**
 * Aggregates the caller's actionable work queue and upcoming agenda.
 * Every section is permission-gated and property-scope filtered.
 */
@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(ctx: ServerAuthContext): Promise<{ sections: TaskSection[] }> {
    const tenantId = requireTenantId(ctx);
    const has = (p: string) => ctx.permissions.includes(p);
    const sections: TaskSection[] = [];

    await this.prisma.withTenant(tenantId, async (tx) => {
      if (has(PERMISSIONS.COMPLAINT_READ)) {
        const rows = await tx.complaint.findMany({
          where: {
            tenantId,
            assignedToId: ctx.userId,
            status: { in: OPEN_COMPLAINT },
            ...propertyScopeWhere(ctx),
          },
          take: 8,
          orderBy: { slaDueAt: "asc" },
          include: { property: { select: { name: true } } },
        });
        if (rows.length) {
          sections.push({
            key: "my_complaints",
            label: "Complaints assigned to me",
            items: rows.map((c) => ({
              id: c.id,
              kind: "complaint",
              title: c.title,
              subtitle: `${c.ticketNumber} · ${c.property.name} · ${c.status}`,
              dueAt: c.slaDueAt?.toISOString(),
            })),
          });
        }
      }

      if (has(PERMISSIONS.WORK_ORDER_READ)) {
        const rows = await tx.workOrder.findMany({
          where: {
            tenantId,
            assignedToId: ctx.userId,
            status: { in: OPEN_WORK_ORDER },
            ...propertyScopeWhere(ctx),
          },
          take: 8,
          orderBy: { createdAt: "desc" },
          include: { property: { select: { name: true } } },
        });
        if (rows.length) {
          sections.push({
            key: "my_work_orders",
            label: "Work orders assigned to me",
            items: rows.map((w) => ({
              id: w.id,
              kind: "work_order",
              title: w.title,
              subtitle: `${w.woNumber} · ${w.property.name} · ${w.status}`,
            })),
          });
        }
      }

      if (has(PERMISSIONS.EVENT_APPROVE)) {
        const rows = await tx.communityEvent.findMany({
          where: {
            tenantId,
            status: "PENDING_APPROVAL",
            ...propertyScopeWhere(ctx),
          },
          take: 8,
          orderBy: { startsAt: "asc" },
          include: { property: { select: { name: true } } },
        });
        if (rows.length) {
          sections.push({
            key: "event_approvals",
            label: "Events awaiting approval",
            items: rows.map((e) => ({
              id: e.id,
              kind: "event_approval",
              title: e.title,
              subtitle: `${e.property.name} · ${e.category} · ${new Date(e.startsAt).toLocaleDateString("en-IN")}`,
              dueAt: e.startsAt.toISOString(),
            })),
          });
        }
      }

      if (has(PERMISSIONS.WORK_ORDER_READ)) {
        const horizon = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        const rows = await tx.maintenanceSchedule.findMany({
          where: {
            tenantId,
            isActive: true,
            nextDueAt: { lte: horizon },
            ...propertyScopeWhere(ctx),
          },
          take: 8,
          orderBy: { nextDueAt: "asc" },
          include: {
            asset: { select: { name: true } },
            property: { select: { name: true } },
          },
        });
        if (rows.length) {
          sections.push({
            key: "pm_due",
            label: "Preventive maintenance due (7 days)",
            items: rows.map((s) => ({
              id: s.id,
              kind: "pm_due",
              title: s.title,
              subtitle: `${s.asset.name} · ${s.property.name} · ${s.frequency}`,
              dueAt: s.nextDueAt.toISOString(),
            })),
          });
        }
      }
    });

    return { sections };
  }

  /** Unified agenda: published events, my amenity bookings, PM due dates. */
  async calendar(ctx: ServerAuthContext, days = 30): Promise<{ items: TaskItem[] }> {
    const tenantId = requireTenantId(ctx);
    const has = (p: string) => ctx.permissions.includes(p);
    const from = new Date();
    const to = new Date(Date.now() + Math.min(Math.max(days, 1), 90) * 24 * 60 * 60 * 1000);
    const items: TaskItem[] = [];

    await this.prisma.withTenant(tenantId, async (tx) => {
      if (has(PERMISSIONS.EVENT_READ)) {
        const events = await tx.communityEvent.findMany({
          where: {
            tenantId,
            status: "PUBLISHED",
            startsAt: { gte: from, lte: to },
            ...propertyScopeWhere(ctx),
          },
          take: 50,
          orderBy: { startsAt: "asc" },
          include: { property: { select: { name: true } } },
        });
        for (const e of events) {
          items.push({
            id: `event-${e.id}`,
            kind: "event",
            title: e.title,
            subtitle: `${e.property.name} · ${e.location}`,
            dueAt: e.startsAt.toISOString(),
          });
        }
      }

      if (has(PERMISSIONS.AMENITY_READ)) {
        const bookings = await tx.amenityBooking.findMany({
          where: {
            tenantId,
            userId: ctx.userId,
            status: { not: "CANCELLED" },
            startsAt: { gte: from, lte: to },
            ...propertyScopeWhere(ctx),
          },
          take: 50,
          orderBy: { startsAt: "asc" },
          include: {
            amenity: { select: { name: true } },
            property: { select: { name: true } },
          },
        });
        for (const b of bookings) {
          items.push({
            id: `booking-${b.id}`,
            kind: "booking",
            title: `Amenity: ${b.amenity.name}`,
            subtitle: `${b.property.name} · ${b.purpose ?? b.status}`,
            dueAt: b.startsAt.toISOString(),
          });
        }
      }

      if (has(PERMISSIONS.WORK_ORDER_READ)) {
        const pms = await tx.maintenanceSchedule.findMany({
          where: {
            tenantId,
            isActive: true,
            nextDueAt: { gte: from, lte: to },
            ...propertyScopeWhere(ctx),
          },
          take: 50,
          orderBy: { nextDueAt: "asc" },
          include: {
            asset: { select: { name: true } },
            property: { select: { name: true } },
          },
        });
        for (const s of pms) {
          items.push({
            id: `pm-${s.id}`,
            kind: "pm_due",
            title: `PM: ${s.title}`,
            subtitle: `${s.asset.name} · ${s.property.name}`,
            dueAt: s.nextDueAt.toISOString(),
          });
        }
      }
    });

    items.sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
    return { items: items.slice(0, 100) };
  }
}
