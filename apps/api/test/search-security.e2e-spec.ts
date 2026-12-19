/**
 * FACILITY360 — Global Search Security E2E
 *
 * Verifies tenant/property scoping and permission enforcement in
 * GET /api/v1/search for every entity group, plus event visibility lifecycle.
 */

import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { withPlatformContext } from "@facility360/database";
import { AppModule } from "../src/app.module";

type SearchItem = { id: string; title: string; subtitle?: string; meta?: string };
type SearchGroup = { type: string; label: string; items: SearchItem[] };

describe("Global Search — security & scoping", () => {
  let app: INestApplication;

  const sessionCache = new Map<string, { token: string; tenantId: string }>();
  async function login(email: string, password = "Facility360@Demo!") {
    const cached = sessionCache.get(email);
    if (cached) return cached;
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    const d = res.body.data;
    const session = { token: d.accessToken, tenantId: d.organisations[0].id as string };
    sessionCache.set(email, session);
    return session;
  }

  async function search(token: string, tenantId: string, q: string): Promise<SearchGroup[]> {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/search?q=${encodeURIComponent(q)}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    return res.body.data.groups as SearchGroup[];
  }

  const groupOf = (groups: SearchGroup[], type: string) =>
    groups.find((g) => g.type === type);

  // Fixture ids resolved lazily
  let uvgTenantId = "";
  let businessParkId = "";
  let emeraldId = "";
  let horizonTenantId = "";
  let pendingEventTitle = "";
  let publishedEventTitle = "";
  let emeraldInvoiceNumber = "";

  beforeAll(async () => {
    const ref = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = ref.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();

    await withPlatformContext(async (tx) => {
      const orgs = await tx.organisation.findMany({
        where: { slug: { in: ["uvg", "horizon"] } },
        select: { id: true, slug: true },
      });
      uvgTenantId = orgs.find((o) => o.slug === "uvg")!.id;
      horizonTenantId = orgs.find((o) => o.slug === "horizon")!.id;

      const props = await tx.property.findMany({
        where: { tenantId: uvgTenantId },
        select: { id: true, name: true },
      });
      businessParkId = props.find((p) => p.name.includes("Business Park"))!.id;
      emeraldId = props.find((p) => p.name.includes("Emerald"))!.id;

      // Events: one pending-approval, one published — unique titles per run.
      const stamp = Date.now();
      // Organiser is the PM, not the resident — ordinary users may always see
      // their OWN submissions regardless of status, which would defeat the test.
      const organiser = await tx.user.findUnique({
        where: { email: "pm@uvg.example" },
        select: { id: true },
      });
      const base = {
        tenantId: uvgTenantId,
        propertyId: emeraldId,
        organiserId: organiser!.id,
        description: "search security fixture",
        category: "COMMUNITY",
        location: "Clubhouse",
        startsAt: new Date(Date.now() + 7 * 864e5),
        endsAt: new Date(Date.now() + 7 * 864e5 + 3600e3),
        maxCapacity: 50,
      };
      pendingEventTitle = `ZZPendingEvt${stamp}`;
      publishedEventTitle = `ZZPubEvt${stamp}`;
      await tx.communityEvent.create({
        data: { ...base, title: pendingEventTitle, status: "PENDING_APPROVAL" },
      });
      await tx.communityEvent.create({
        data: { ...base, title: publishedEventTitle, status: "PUBLISHED" },
      });

      // Invoice in Emerald only — unique number per run.
      emeraldInvoiceNumber = `SRCH-EMR-${stamp}`;
      await tx.invoice.create({
        data: {
          tenantId: uvgTenantId,
          invoiceNumber: emeraldInvoiceNumber,
          propertyId: emeraldId,
          customerName: `Emerald Search Fixture ${stamp}`,
          supplierState: "Karnataka",
          placeOfSupplyState: "Karnataka",
          subtotalInr: 1000,
          cgstTotalInr: 90,
          sgstTotalInr: 90,
          igstTotalInr: 0,
          taxTotalInr: 180,
          totalInr: 1180,
          status: "ISSUED",
        },
      });
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it("property-scoped PM cannot find another property's employee", async () => {
    const pm = await login("pm@uvg.example"); // scoped to Apex Tech Business Park
    // UVG-EMP-104 (Security Guard) belongs to Emerald Greens.
    const groups = await search(pm.token, pm.tenantId, "EMP-104");
    const emp = groupOf(groups, "employee");
    expect(emp?.items.some((i) => i.title.includes("Suresh") || i.subtitle?.includes("EMP-104"))).not.toBe(true);
    // Sanity: PM CAN find own-property employee UVG-EMP-101.
    const own = await search(pm.token, pm.tenantId, "EMP-101");
    expect(groupOf(own, "employee")?.items.length).toBeGreaterThan(0);
  });

  it("org-wide owner can find employees in any property", async () => {
    const owner = await login("owner@uvg.example");
    const groups = await search(owner.token, owner.tenantId, "EMP-104");
    expect(groupOf(groups, "employee")?.items.length).toBeGreaterThan(0);
  });

  it("property-scoped PM cannot find another property's invoice", async () => {
    const pm = await login("pm@uvg.example");
    const groups = await search(pm.token, pm.tenantId, emeraldInvoiceNumber);
    const inv = groupOf(groups, "invoice");
    expect(inv?.items.some((i) => i.title.includes(emeraldInvoiceNumber))).not.toBe(true);
  });

  it("property-scoped finance staff CAN find own-property invoice, while cross-property staff and PROPERTY_OWNER cannot", async () => {
    const societyAdmin = await login("societyadmin@uvg.example"); // SOCIETY_ADMIN scoped to Emerald
    const own = await search(societyAdmin.token, societyAdmin.tenantId, emeraldInvoiceNumber);
    expect(groupOf(own, "invoice")?.items.some((i) => i.title.includes(emeraldInvoiceNumber))).toBe(true);

    const pm = await login("pm@uvg.example"); // Business Park scope — reciprocal check
    const cross = await search(pm.token, pm.tenantId, emeraldInvoiceNumber);
    expect(groupOf(cross, "invoice")?.items.some((i) => i.title.includes(emeraldInvoiceNumber))).not.toBe(true);

    const resident = await login("resident@uvg.example"); // PROPERTY_OWNER — no FINANCE_VIEW
    const resGroups = await search(resident.token, resident.tenantId, emeraldInvoiceNumber);
    expect(groupOf(resGroups, "invoice")).toBeUndefined();
  });

  it("user without finance permission gets no invoice group", async () => {
    const tech = await login("tech@uvg.example"); // TECHNICIAN — no FINANCE_VIEW
    const groups = await search(tech.token, tech.tenantId, emeraldInvoiceNumber);
    expect(groupOf(groups, "invoice")).toBeUndefined();
  });

  it("user without workforce permission gets no employee group", async () => {
    const resident = await login("resident@uvg.example"); // PROPERTY_OWNER — no WORKFORCE_READ
    const groups = await search(resident.token, resident.tenantId, "EMP-101");
    expect(groupOf(groups, "employee")).toBeUndefined();
  });

  it("tenant isolation — Horizon cannot discover UVG records", async () => {
    const horizon = await login("owner@horizon.example");
    const groups = await search(horizon.token, horizon.tenantId, emeraldInvoiceNumber);
    expect(groupOf(groups, "invoice")).toBeUndefined();
    const empGroups = await search(horizon.token, horizon.tenantId, "EMP-101");
    expect(groupOf(empGroups, "employee")).toBeUndefined();
  });

  it("ordinary user cannot discover pending-approval events; published events are visible", async () => {
    const resident = await login("resident@uvg.example");

    const pending = await search(resident.token, resident.tenantId, pendingEventTitle);
    const pendingGroup = groupOf(pending, "event");
    expect(pendingGroup?.items.some((i) => i.title === pendingEventTitle)).not.toBe(true);

    const published = await search(resident.token, resident.tenantId, publishedEventTitle);
    expect(groupOf(published, "event")?.items.some((i) => i.title === publishedEventTitle)).toBe(true);
  });

  it("event approver sees pending events within their property scope", async () => {
    const pm = await login("pm@uvg.example"); // EVENT_APPROVE, scoped to Business Park
    // Fixture event is in Emerald — PM must NOT see it even as approver.
    const groups = await search(pm.token, pm.tenantId, pendingEventTitle);
    expect(groupOf(groups, "event")?.items.some((i) => i.title === pendingEventTitle)).not.toBe(true);

    const owner = await login("owner@uvg.example"); // org-wide approver
    const ownerGroups = await search(owner.token, owner.tenantId, pendingEventTitle);
    expect(groupOf(ownerGroups, "event")?.items.some((i) => i.title === pendingEventTitle)).toBe(true);
  });

  it("search rejects queries shorter than 2 chars and caps length", async () => {
    const owner = await login("owner@uvg.example");
    const short = await request(app.getHttpServer())
      .get("/api/v1/search?q=a")
      .set("Authorization", `Bearer ${owner.token}`)
      .set("X-Tenant-Id", owner.tenantId)
      .expect(200);
    expect(short.body.data.groups).toEqual([]);

    const long = await request(app.getHttpServer())
      .get(`/api/v1/search?q=${"x".repeat(500)}`)
      .set("Authorization", `Bearer ${owner.token}`)
      .set("X-Tenant-Id", owner.tenantId)
      .expect(200);
    expect(long.body.data.groups).toEqual([]);
  });
});
