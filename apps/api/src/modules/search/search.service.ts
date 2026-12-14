import { Injectable } from "@nestjs/common";
import { Prisma } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import { PrismaService } from "../../common/prisma.service";
import { requireTenantId } from "../../common/scope.helper";
import { ServerAuthContext } from "../../common/guards/jwt-auth.guard";

export interface SearchItem {
  id: string;
  title: string;
  subtitle: string;
  meta?: string;
}

export interface SearchGroup {
  type: string;
  label: string;
  items: SearchItem[];
}

const MAX_PER_GROUP = 6;

/**
 * Tenant-scoped global search. Each entity group is only queried when the
 * caller holds the matching read permission, and property-scoped users are
 * restricted to their allowed properties.
 */
@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(ctx: ServerAuthContext, rawQuery: string): Promise<{ groups: SearchGroup[] }> {
    const tenantId = requireTenantId(ctx);
    const q = (rawQuery ?? "").trim();
    if (q.length < 2) return { groups: [] };

    const contains = { contains: q, mode: "insensitive" as const };
    const scopedProps = ctx.allowedPropertyIds; // null = org-wide
    const propFilter =
      scopedProps === null ? {} : { propertyId: { in: scopedProps } };
    const has = (p: string) => ctx.permissions.includes(p);

    const groups: SearchGroup[] = [];

    const run = async (
      type: string,
      label: string,
      permission: string | null,
      fn: (tx: Prisma.TransactionClient) => Promise<SearchItem[]>
    ) => {
      if (permission && !has(permission)) return;
      try {
        const items = await this.prisma.withTenant(tenantId, fn);
        if (items.length > 0) groups.push({ type, label, items });
      } catch {
        // A single failing entity must not break the whole search.
      }
    };

    await run("property", "Properties", PERMISSIONS.PROPERTY_READ, async (tx) => {
      const where = {
        ...(scopedProps === null ? {} : { id: { in: scopedProps } }),
        OR: [{ name: contains }, { code: contains }],
      };
      const rows = await tx.property.findMany({ where, take: MAX_PER_GROUP });
      return rows.map((p) => ({
        id: p.id,
        title: p.name,
        subtitle: `${p.code} · ${p.category}`,
      }));
    });

    await run("complaint", "Complaints", PERMISSIONS.COMPLAINT_READ, async (tx) => {
      const rows = await tx.complaint.findMany({
        where: {
          ...propFilter,
          OR: [{ ticketNumber: contains }, { title: contains }],
        },
        take: MAX_PER_GROUP,
        orderBy: { createdAt: "desc" },
      });
      return rows.map((c) => ({
        id: c.id,
        title: c.title,
        subtitle: `${c.ticketNumber} · ${c.status}`,
        meta: c.priority,
      }));
    });

    await run("work_order", "Work Orders", PERMISSIONS.WORK_ORDER_READ, async (tx) => {
      const rows = await tx.workOrder.findMany({
        where: {
          ...propFilter,
          OR: [{ woNumber: contains }, { title: contains }],
        },
        take: MAX_PER_GROUP,
        orderBy: { createdAt: "desc" },
      });
      return rows.map((w) => ({
        id: w.id,
        title: w.title,
        subtitle: `${w.woNumber} · ${w.status}`,
        meta: w.priority,
      }));
    });

    await run("event", "Events", PERMISSIONS.EVENT_READ, async (tx) => {
      const rows = await tx.communityEvent.findMany({
        where: { ...propFilter, title: contains },
        take: MAX_PER_GROUP,
        orderBy: { startsAt: "desc" },
      });
      return rows.map((e) => ({
        id: e.id,
        title: e.title,
        subtitle: `${e.category} · ${new Date(e.startsAt).toLocaleDateString("en-IN")}`,
        meta: e.status ?? undefined,
      }));
    });

    await run("announcement", "Announcements", PERMISSIONS.NOTICE_READ, async (tx) => {
      const rows = await tx.announcementPost.findMany({
        where: { ...propFilter, title: contains },
        take: MAX_PER_GROUP,
        orderBy: { publishedAt: "desc" },
      });
      return rows.map((a) => ({
        id: a.id,
        title: a.title,
        subtitle: a.category,
        meta: a.isPinned ? "PINNED" : undefined,
      }));
    });

    await run("amenity", "Amenities", PERMISSIONS.AMENITY_READ, async (tx) => {
      const rows = await tx.amenity.findMany({
        where: { ...propFilter, name: contains },
        take: MAX_PER_GROUP,
      });
      return rows.map((a) => ({
        id: a.id,
        title: a.name,
        subtitle: a.category,
        meta: `Capacity ${a.capacity}`,
      }));
    });

    await run("asset", "Assets", PERMISSIONS.ASSET_READ, async (tx) => {
      const rows = await tx.asset.findMany({
        where: {
          ...propFilter,
          OR: [{ name: contains }, { serialNumber: contains }, { locationLabel: contains }],
        },
        take: MAX_PER_GROUP,
      });
      return rows.map((a) => ({
        id: a.id,
        title: a.name,
        subtitle: `${a.category} · ${a.locationLabel}`,
        meta: a.serialNumber ?? undefined,
      }));
    });

    await run("visitor", "Visitors", PERMISSIONS.VISITOR_READ, async (tx) => {
      const rows = await tx.visitorInvitation.findMany({
        where: {
          ...propFilter,
          OR: [{ visitorName: contains }, { visitorPhone: contains }, { purpose: contains }],
        },
        take: MAX_PER_GROUP,
        orderBy: { createdAt: "desc" },
      });
      return rows.map((v) => ({
        id: v.id,
        title: v.visitorName,
        subtitle: `${v.purpose} · ${v.status}`,
        meta: v.visitorPhone,
      }));
    });

    await run("occupant", "Residents & Occupants", PERMISSIONS.OCCUPANT_READ, async (tx) => {
      const rows = await tx.propertyOccupancy.findMany({
        where: {
          ...propFilter,
          isActive: true,
          user: {
            OR: [
              { email: contains },
              { profile: { fullName: contains } },
            ],
          },
        },
        take: MAX_PER_GROUP,
        include: {
          user: { select: { email: true, profile: { select: { fullName: true } } } },
          unit: { select: { unitNumber: true } },
        },
      });
      return rows.map((o) => ({
        id: o.id,
        title: o.user.profile?.fullName ?? o.user.email,
        subtitle: `Unit ${o.unit.unitNumber} · ${o.occupancyRole}`,
        meta: o.user.email,
      }));
    });

    await run("employee", "Employees", PERMISSIONS.WORKFORCE_READ, async (tx) => {
      const rows = await tx.employee.findMany({
        where: {
          ...(scopedProps === null
            ? {}
            : {
                OR: [
                  { primaryPropertyId: { in: scopedProps } },
                  { primaryPropertyId: null },
                ],
              }),
          OR: [
            { employeeCode: contains },
            { department: contains },
            { designation: contains },
            { user: { OR: [{ email: contains }, { profile: { fullName: contains } }] } },
          ],
        },
        take: MAX_PER_GROUP,
        include: {
          user: { select: { email: true, profile: { select: { fullName: true } } } },
        },
      });
      return rows.map((e) => ({
        id: e.id,
        title: e.user.profile?.fullName ?? e.user.email,
        subtitle: `${e.employeeCode} · ${e.department} · ${e.designation}`,
      }));
    });

    await run("vendor", "Vendors", PERMISSIONS.ORG_CONTRACTS_READ, async (tx) => {
      const rows = await tx.vendor.findMany({
        where: {
          OR: [{ name: contains }, { contactName: contains }, { contactEmail: contains }],
        },
        take: MAX_PER_GROUP,
      });
      return rows.map((v) => ({
        id: v.id,
        title: v.name,
        subtitle: `${v.category} · ${v.contactName}`,
        meta: v.contactEmail,
      }));
    });

    await run("invoice", "Invoices", PERMISSIONS.FINANCE_VIEW, async (tx) => {
      const rows = await tx.invoice.findMany({
        where: {
          OR: [
            { invoiceNumber: contains },
            { customerName: contains },
          ],
        },
        take: MAX_PER_GROUP,
        orderBy: { createdAt: "desc" },
      });
      return rows.map((i) => ({
        id: i.id,
        title: `${i.invoiceNumber} — ${i.customerName}`,
        subtitle: `₹${Number(i.totalInr).toLocaleString("en-IN")} · ${i.status}`,
      }));
    });

    return { groups };
  }
}
