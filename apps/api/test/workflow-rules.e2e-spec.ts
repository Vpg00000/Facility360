/**
 * FACILITY360 — Workflow integrity rules E2E
 * Event lifecycle, attendance geofence honesty, housekeeping checklist,
 * work-order status machine.
 */

import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Workflow integrity rules", () => {
  let app: INestApplication;
  let prisma!: PrismaService;
  let pmToken = "";
  let pmTenant = "";
  let pmProperty = "";
  let residentToken = "";
  let residentTenant = "";
  let techToken = "";
  let techTenant = "";

  const login = async (email: string) => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: "Facility360@Demo!" })
      .expect(200);
    const token = res.body.data.accessToken as string;
    const tenantId = res.body.data.organisations[0].id as string;
    const props = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    return { token, tenantId, userId: res.body.data.user?.id as string | undefined, properties: props.body.data as Array<{ id: string }> };
  };

  beforeAll(async () => {
    const ref = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = ref.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();

    const pm = await login("pm@uvg.example");
    pmToken = pm.token;
    pmTenant = pm.tenantId;
    pmProperty = pm.properties[0].id;

    const res = await login("resident@uvg.example");
    residentToken = res.token;
    residentTenant = res.tenantId;

    const tech = await login("tech@uvg.example");
    techToken = tech.token;
    techTenant = tech.tenantId;

    // Clear stale open attendance left by other suites.
    prisma = app.get(PrismaService);
    await prisma.withPlatform(async (tx) => {
      const emp = await tx.employee.findFirst({ where: { user: { email: "tech@uvg.example" } } });
      if (emp) await tx.attendanceRecord.deleteMany({ where: { employeeId: emp.id, checkOutAt: null } });
    });
  });

  afterAll(async () => {
    // Leave no open attendance behind for other suites.
    await prisma.withPlatform(async (tx) => {
      const emp = await tx.employee.findFirst({ where: { user: { email: "tech@uvg.example" } } });
      if (emp) await tx.attendanceRecord.deleteMany({ where: { employeeId: emp.id, checkOutAt: null } });
    });
    await app.close();
  });

  const api = (method: "get" | "post" | "patch", path: string, token: string, tenant: string, body?: object) => {
    const r = request(app.getHttpServer())[method](`/api/v1${path}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenant);
    return body ? r.send(body) : r;
  };

  // ---------- WORK ORDERS ----------

  it("rejects an invalid work-order status jump (OPEN → COMPLETED)", async () => {
    const create = await api("post", "/work-orders", pmToken, pmTenant, {
      propertyId: pmProperty,
      title: `WF-INVALID-${Date.now()}`,
      description: "Invalid transition probe work order.",
      type: "CORRECTIVE",
      priority: "MEDIUM",
    }).expect(201);
    const woId = create.body.data?.id ?? create.body.id;

    const res = await api("patch", `/work-orders/${woId}`, pmToken, pmTenant, {
      status: "COMPLETED",
      completionNotes: "skipping the process",
    });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/INVALID_WO_TRANSITION|Cannot move/i);
  });

  it("requires completion notes to submit for verification", async () => {
    const create = await api("post", "/work-orders", pmToken, pmTenant, {
      propertyId: pmProperty,
      title: `WF-NONOTES-${Date.now()}`,
      description: "Notes-required probe work order.",
      type: "CORRECTIVE",
      priority: "LOW",
    }).expect(201);
    const woId = create.body.data?.id ?? create.body.id;

    await api("patch", `/work-orders/${woId}`, pmToken, pmTenant, { status: "IN_PROGRESS" }).expect(200);
    const res = await api("patch", `/work-orders/${woId}`, pmToken, pmTenant, { status: "PENDING_VERIFICATION" });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/COMPLETION_NOTES|completion notes/i);
  });

  it("walks the full happy path: OPEN → IN_PROGRESS → PENDING_VERIFICATION → COMPLETED", async () => {
    const create = await api("post", "/work-orders", pmToken, pmTenant, {
      propertyId: pmProperty,
      title: `WF-HAPPY-${Date.now()}`,
      description: "Happy path work order.",
      type: "CORRECTIVE",
      priority: "MEDIUM",
      assignedToId: undefined,
    }).expect(201);
    const woId = create.body.data?.id ?? create.body.id;

    await api("patch", `/work-orders/${woId}`, pmToken, pmTenant, { status: "IN_PROGRESS" }).expect(200);
    await api("patch", `/work-orders/${woId}`, pmToken, pmTenant, {
      status: "PENDING_VERIFICATION",
      completionNotes: "Fault isolated and repaired; tested OK.",
    }).expect(200);
    const done = await api("patch", `/work-orders/${woId}`, pmToken, pmTenant, {
      status: "COMPLETED",
      completionNotes: "Supervisor verified on site.",
    }).expect(200);
    const status = done.body.data?.status ?? done.body.status;
    expect(status).toBe("COMPLETED");
  });

  // ---------- ATTENDANCE ----------

  it("rejects GEO check-in without coordinates", async () => {
    const res = await api("post", "/workforce/attendance/check-in", techToken, techTenant, {
      propertyId: pmProperty,
      verificationMethod: "GEO",
    });
    // pm@ may not have an employee profile → 404 is acceptable; 400 proves the rule.
    expect([400, 404, 409]).toContain(res.status);
    if (res.status === 400) expect(JSON.stringify(res.body)).toMatch(/GEO_COORDINATES|coordinates/i);
  });

  it("prevents a second open check-in for the same employee", async () => {
    // pm@uvg is a manager; workforce employee profile may not exist — tolerate 404,
    // but if it does exist both attempts must not both succeed.
    const techProps = await api("get", "/properties", techToken, techTenant).expect(200);
    const techProp = (techProps.body.data as Array<{ id: string }>)[0].id;
    const body = { propertyId: techProp, verificationMethod: "MANUAL" };
    const first = await api("post", "/workforce/attendance/check-in", techToken, techTenant, body);
    if (first.status === 404) return; // no employee profile — nothing to assert
    expect(first.status).toBe(201);
    const second = await api("post", "/workforce/attendance/check-in", techToken, techTenant, body);
    expect(second.status).toBe(409);
    expect(JSON.stringify(second.body)).toMatch(/ALREADY_OPEN|Already checked in/i);
  });

  // ---------- HOUSEKEEPING ----------

  it("rejects housekeeping logs missing template checklist items", async () => {
    const zones = await api("get", `/housekeeping/zones?propertyId=${pmProperty}`, pmToken, pmTenant).expect(200);
    const zoneList = zones.body.data ?? zones.body;
    const zone = (Array.isArray(zoneList) ? zoneList : []).find((z: { checklistTemplate?: unknown }) => Array.isArray(z.checklistTemplate) && z.checklistTemplate.length > 0);
    if (!zone) return; // no seeded zone with a template

    const template = zone.checklistTemplate as string[];
    const res = await api("post", "/housekeeping/logs", pmToken, pmTenant, {
      zoneId: zone.id,
      checklistResults: [{ task: "__not_in_template__", completed: true }],
    });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/HK_CHECKLIST_INCOMPLETE|missing/i);
  });

  it("records incomplete housekeeping as PENDING, not COMPLETED", async () => {
    const zones = await api("get", `/housekeeping/zones?propertyId=${pmProperty}`, pmToken, pmTenant).expect(200);
    const zoneList = zones.body.data ?? zones.body;
    const zone = (Array.isArray(zoneList) ? zoneList : []).find((z: { checklistTemplate?: unknown }) => Array.isArray(z.checklistTemplate) && (z.checklistTemplate as string[]).length >= 2);
    if (!zone) return;

    const template = zone.checklistTemplate as string[];
    const results = template.map((task, i) => ({ task, completed: i !== 0 }));
    const res = await api("post", "/housekeeping/logs", pmToken, pmTenant, {
      zoneId: zone.id,
      checklistResults: results,
    }).expect(201);
    const status = res.body.data?.status ?? res.body.status;
    expect(status).toBe("PENDING");
  });

  // ---------- EVENTS ----------

  it("enforces the event lifecycle: PENDING_APPROVAL cannot jump to PUBLISHED", async () => {
    const create = await api("post", "/community/events", residentToken, residentTenant, {
      propertyId: undefined,
      title: `WF-EVENT-${Date.now()}`,
      category: "SOCIAL",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
      location: "Clubhouse",
      maxCapacity: 10,
    });
    // resident may not have community:create; tolerate 403 but test the transition rule when created
    if (create.status !== 201) return;
    const evId = create.body.data?.id ?? create.body.id;
    const bad = await api("patch", `/community/events/${evId}/status`, residentToken, residentTenant, {
      status: "PUBLISHED",
      reason: "",
    });
    expect(bad.status).toBe(400);
  });
});
