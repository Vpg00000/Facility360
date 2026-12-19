import { Injectable, Logger } from "@nestjs/common";
import { EventStatus, Prisma } from "@facility360/database";
import { PERMISSIONS, hasAnyPermission } from "@facility360/permissions";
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
const MAX_QUERY_LENGTH = 100;

/**
 * Tenant-scoped global search. Each entity group is only queried when the
 * caller holds the matching read permission, and property-scoped users are
 * restricted to their allowed properties.
 */
@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(private readonly prisma: PrismaService) {}

  async search(ctx: ServerAuthContext, rawQuery: string): Promise<{ groups: SearchGroup[] }> {
    const tenantId = requireTenantId(ctx);
    const q = (rawQuery ?? "").trim().slice(0, MAX_QUERY_LENGTH);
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
      } catch (err) {
        // A single failing entity must not break the whole search. Log the
        // entity type and error name only — never query text or DB details.
        this.logger.warn(
          `search group "${type}" failed: ${err instanceof Error ? err.name : "unknown"}`
        );
      }
    };

    await run("property", "Properties", PERMISSIONS.PROPERTY_READ, async (tx) => {
      const where = {
        tenantId,
        ...(scopedProps === null ? {} : { id: { in: scopedProps } }),
        OR: [{ name: contains }, { code: contains }],
      };
      const rows = await tx.property.findMany({ where, take: MAX_PER_GROUP, orderBy: [{ name: "asc" }, { id: "asc" }] });
      return rows.map((p) => ({
        id: p.id,
        title: p.name,
        subtitle: `${p.code} · ${p.category}`,
      }));
    });

    await run("complaint", "Complaints", PERMISSIONS.COMPLAINT_READ, async (tx) => {
      const canTriage = hasAnyPermission(ctx.permissions, [
        PERMISSIONS.COMPLAINT_ASSIGN,
        PERMISSIONS.COMPLAINT_APPROVE,
      ]);
      const rows = await tx.complaint.findMany({
        where: {
          AND: [
            { tenantId },
            propFilter,
            { OR: [{ ticketNumber: contains }, { title: contains }] },
            ...(canTriage
              ? []
              : [
                  {
                    OR: [
                      { reportedById: ctx.userId },
                      ...(ctx.allowedUnitIds && ctx.allowedUnitIds.length > 0
                        ? [{ unitId: { in: ctx.allowedUnitIds } }]
                        : []),
                    ],
                  },
                ]),
          ],
        },
        take: MAX_PER_GROUP,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      });
      return rows.map((c) => ({
        id: c.id,
        title: c.title,
        subtitle: `${c.ticketNumber} · ${c.status}`,
        meta: c.priority,
      }));
    });

    await run("work_order", "Work Orders", PERMISSIONS.WORK_ORDER_READ, async (tx) => {
      if (ctx.allowedUnitIds !== null && ctx.allowedUnitIds.length === 0) {
        return [];
      }
      const rows = await tx.workOrder.findMany({
        where: {
          tenantId,
          ...propFilter,
          ...(ctx.allowedUnitIds !== null ? { unitId: { in: ctx.allowedUnitIds } } : {}),
          OR: [{ woNumber: contains }, { title: contains }],
        },
        take: MAX_PER_GROUP,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      });
      return rows.map((w) => ({
        id: w.id,
        title: w.title,
        subtitle: `${w.woNumber} · ${w.status}`,
        meta: w.priority,
      }));
    });

    await run("event", "Events", PERMISSIONS.EVENT_READ, async (tx) => {
      // Same visibility policy as CommunityService.listEvents: ordinary users
      // only see PUBLISHED/COMPLETED events plus their own submissions;
      // approvers see the full pipeline.
      const canApprove = has(PERMISSIONS.EVENT_APPROVE);
      const rows = await tx.communityEvent.findMany({
        where: {
          tenantId,
          ...propFilter,
          AND: [
            { title: contains },
            ...(canApprove
              ? []
              : [
                  {
                    OR: [
                      { status: { in: [EventStatus.PUBLISHED, EventStatus.COMPLETED] } },
                      { organiserId: ctx.userId },
                    ],
                  },
                ]),
          ],
        },
        take: MAX_PER_GROUP,
        orderBy: [{ startsAt: "desc" }, { id: "asc" }],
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
        where: { tenantId, ...propFilter, title: contains },
        take: MAX_PER_GROUP,
        orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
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
        where: { tenantId, ...propFilter, name: contains },
        take: MAX_PER_GROUP,
        orderBy: [{ name: "asc" }, { id: "asc" }],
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
          tenantId,
          ...propFilter,
          OR: [{ name: contains }, { serialNumber: contains }, { locationLabel: contains }],
        },
        take: MAX_PER_GROUP,
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });
      return rows.map((a) => ({
        id: a.id,
        title: a.name,
        subtitle: `${a.category} · ${a.locationLabel}`,
        meta: a.serialNumber ?? undefined,
      }));
    });

    await run("visitor", "Visitors", PERMISSIONS.VISITOR_READ, async (tx) => {
      const canSeeAllVisitors = hasAnyPermission(ctx.permissions, [
        PERMISSIONS.VISITOR_CHECKIN,
        PERMISSIONS.OCCUPANT_MANAGE,
      ]);
      const rows = await tx.visitorInvitation.findMany({
        where: {
          AND: [
            { tenantId },
            propFilter,
            ...(canSeeAllVisitors
              ? []
              : [
                  {
                    OR: [
                      { hostUserId: ctx.userId },
                      ...(ctx.allowedUnitIds && ctx.allowedUnitIds.length > 0
                        ? [{ unitId: { in: ctx.allowedUnitIds } }]
                        : []),
                    ],
                  },
                ]),
            { OR: [{ visitorName: contains }, { visitorPhone: contains }, { purpose: contains }] },
          ],
        },
        take: MAX_PER_GROUP,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      });
      return rows.map((v) => ({
        id: v.id,
        title: v.visitorName,
        subtitle: `${v.purpose} · ${v.status}`,
        meta: canSeeAllVisitors || v.hostUserId === ctx.userId ? v.visitorPhone : undefined,
      }));
    });

    await run("occupant", "Residents & Occupants", PERMISSIONS.OCCUPANT_READ, async (tx) => {
      const canManageOcc = has(PERMISSIONS.OCCUPANT_MANAGE);
      const rows = await tx.propertyOccupancy.findMany({
        where: {
          tenantId,
          ...propFilter,
          ...(!canManageOcc
            ? ctx.allowedUnitIds !== null
              ? { unitId: { in: ctx.allowedUnitIds } }
              : { userId: ctx.userId }
            : {}),
          isActive: true,
          user: {
            OR: [
              { email: contains },
              { profile: { fullName: contains } },
            ],
          },
        },
        take: MAX_PER_GROUP,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        include: {
          user: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
          unit: { select: { unitNumber: true } },
        },
      });
      return rows.map((o) => ({
        id: o.id,
        title: o.user.profile?.fullName ?? o.user.email,
        subtitle: `Unit ${o.unit.unitNumber} · ${o.occupancyRole}`,
        meta: canManageOcc || o.user.id === ctx.userId ? o.user.email : undefined,
      }));
    });

    await run("employee", "Employees", PERMISSIONS.WORKFORCE_READ, async (tx) => {
      // Property-scoped users see employees whose primary property is in
      // their scope, plus org-level employees (primaryPropertyId null).
      // Search terms and scope are separate AND clauses — never two `OR`
      // keys in one object literal (the second silently overwrites the first).
      const rows = await tx.employee.findMany({
        where: {
          AND: [
            { tenantId },
            { status: "ACTIVE" },
            ...(scopedProps === null
              ? []
              : [
                  {
                    OR: [
                      { primaryPropertyId: { in: scopedProps } },
                      { primaryPropertyId: null },
                    ],
                  },
                ]),
            {
              OR: [
                { employeeCode: contains },
                { department: contains },
                { designation: contains },
                { user: { OR: [{ email: contains }, { profile: { fullName: contains } }] } },
              ],
            },
          ],
        },
        take: MAX_PER_GROUP,
        orderBy: [{ employeeCode: "asc" }],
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
          tenantId,
          OR: [{ name: contains }, { contactName: contains }, { contactEmail: contains }],
        },
        take: MAX_PER_GROUP,
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });
      return rows.map((v) => ({
        id: v.id,
        title: v.name,
        subtitle: `${v.category} · ${v.contactName}`,
        meta: v.contactEmail,
      }));
    });

    await run("invoice", "Invoices", PERMISSIONS.FINANCE_VIEW, async (tx) => {
      // Property-scoped finance users only see invoices for their properties;
      // org-level invoices (propertyId null) are excluded for scoped users.
      const rows = await tx.invoice.findMany({
        where: {
          tenantId,
          ...propFilter,
          OR: [
            { invoiceNumber: contains },
            { customerName: contains },
          ],
        },
        take: MAX_PER_GROUP,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      });
      return rows.map((i) => ({
        id: i.id,
        title: `${i.invoiceNumber} — ${i.customerName}`,
        subtitle: `₹${Number(i.totalInr).toLocaleString("en-IN")} · ${i.status}`,
      }));
    });

    if (
      has(PERMISSIONS.DOCUMENTS_VIEW) ||
      has(PERMISSIONS.DOCUMENTS_MANAGE) ||
      has(PERMISSIONS.STORAGE_ADMIN) ||
      has(PERMISSIONS.PROPERTY_DOCS_MANAGE)
    ) {
      await run("document", "Documents", PERMISSIONS.DOCUMENTS_VIEW, async (tx) => {
        const canSeeRestricted = has(PERMISSIONS.STORAGE_ADMIN);
        const rows = await tx.documentRecord.findMany({
          where: {
            tenantId,
            ...propFilter,
            ...(canSeeRestricted ? {} : { securityClassification: { not: "RESTRICTED" } }),
            OR: [{ title: contains }, { documentNumber: contains }, { fileName: contains }],
          },
          take: MAX_PER_GROUP,
          orderBy: [{ updatedAt: "desc" }],
        });
        return rows.map((d) => ({
          id: d.id,
          title: `${d.documentNumber} — ${d.title}`,
          subtitle: `${d.categoryCode} · v${d.currentVersion} · ${d.status}`,
        }));
      });
    }

    await run("contract", "Contracts", PERMISSIONS.ORG_CONTRACTS_READ, async (tx) => {
      const rows = await tx.contractLifecycle.findMany({
        where: {
          tenantId,
          OR: [{ title: contains }, { contractNumber: contains }, { counterpartyName: contains }],
        },
        take: MAX_PER_GROUP,
        orderBy: [{ updatedAt: "desc" }],
      });
      return rows.map((c) => ({
        id: c.id,
        title: `${c.contractNumber} — ${c.title}`,
        subtitle: `${c.counterpartyName} · ${c.status}`,
      }));
    });

    if (
      has(PERMISSIONS.UTILITIES_VIEW) ||
      has(PERMISSIONS.UTILITIES_MANAGE) ||
      has(PERMISSIONS.PROPERTY_UPDATE) ||
      has(PERMISSIONS.ORG_PROFILE_READ)
    ) {
      await run("utility_meter", "Utility Meters", PERMISSIONS.PROPERTY_READ, async (tx) => {
        const rows = await tx.utilityMeter.findMany({
          where: {
            tenantId,
            ...propFilter,
            OR: [{ meterCode: contains }, { utilityCategory: contains }],
          },
          take: MAX_PER_GROUP,
          orderBy: [{ meterCode: "asc" }],
        });
        return rows.map((m) => ({
          id: m.id,
          title: `${m.meterCode} (${m.utilityCategory})`,
          subtitle: `${m.meterType} · ${m.unitOfMeasure} · ${m.status}`,
        }));
      });
    }

    if (
      has(PERMISSIONS.FINANCE_INVOICE_CREATE) ||
      has(PERMISSIONS.FINANCE_EXPORT) ||
      has(PERMISSIONS.ORG_PROFILE_READ)
    ) {
      await run("report", "Saved Reports", PERMISSIONS.FINANCE_VIEW, async (tx) => {
        const rows = await tx.reportDefinition.findMany({
          where: {
            tenantId,
            AND: [
              { OR: [{ ownerId: ctx.userId }, { isShared: true }] },
              { OR: [{ name: contains }, { dataSource: contains }] },
            ],
          },
          take: MAX_PER_GROUP,
          orderBy: [{ updatedAt: "desc" }],
        });
        return rows.map((r) => ({
          id: r.id,
          title: r.name,
          subtitle: `${r.dataSource} · ${r.chartType}`,
        }));
      });
    }

    const totalCount = groups.reduce((acc, g) => acc + g.items.length, 0);
    await this.prisma
      .withTenant(tenantId, (tx) =>
        tx.searchHistory.create({
          data: { tenantId, userId: ctx.userId, queryText: q, resultCount: totalCount },
        }),
      )
      .catch(() => undefined);

    return { groups };
  }

  async getRecentSearches(ctx: ServerAuthContext) {
    const tenantId = requireTenantId(ctx);
    return this.prisma.withTenant(tenantId, (tx) =>
      tx.searchHistory.findMany({
        where: { tenantId, userId: ctx.userId },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    );
  }

  async getSuggestions(ctx: ServerAuthContext, rawQuery: string) {
    const res = await this.search(ctx, rawQuery);
    return res.groups.flatMap((g) =>
      g.items.slice(0, 3).map((item) => ({ type: g.type, label: g.label, id: item.id, title: item.title })),
    );
  }
}
