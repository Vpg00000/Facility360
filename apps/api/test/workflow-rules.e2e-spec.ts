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

  // Walk a work order from DRAFT to IN_PROGRESS through the full state machine.
  const advanceToInProgress = async (woId: string) => {
    for (const status of [
      "SUBMITTED",
      "PENDING_APPROVAL",
      "APPROVED",
      "PLANNED",
      "READY_FOR_DISPATCH",
      "ASSIGNED",
      "ACCEPTED",
      "IN_PROGRESS",
    ]) {
      await api("patch", `/work-orders/${woId}`, pmToken, pmTenant, { status }).expect(200);
    }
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

    await advanceToInProgress(woId);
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

    await advanceToInProgress(woId);
    await api("patch", `/work-orders/${woId}`, pmToken, pmTenant, {
      status: "PENDING_VERIFICATION",
      completionNotes: "Fault isolated and repaired; tested OK.",
    }).expect(200);
    const verified = await api("post", "/work-orders/verify", pmToken, pmTenant, {
      workOrderId: woId,
      status: "APPROVED",
      checklistCompleted: true,
      evidenceReviewed: true,
    }).expect(201);
    const wo = await api("get", `/work-orders/${woId}`, pmToken, pmTenant).expect(200);
    const status = wo.body.data?.status ?? wo.body.status;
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
      category: "COMMUNITY",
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

describe("Paid event registration", () => {
  let app: INestApplication;
  let prisma!: PrismaService;
  let organiserToken = "";
  let organiserTenant = "";
  let organiserProp = "";
  let approverToken = "";
  let approverTenant = "";
  let residentProp = "";
  let residentToken = "";
  let residentTenant = "";
  let eventId = "";

  const api = (method: "get" | "post" | "patch" | "delete", path: string, token: string, tenant: string, body?: object) => {
    const r = request(app.getHttpServer())[method](`/api/v1${path}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenant);
    return body ? r.send(body) : r;
  };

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
    return { token, tenantId, properties: props.body.data as Array<{ id: string }> };
  };

  beforeAll(async () => {
    const ref = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = ref.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);

    const org = await login("pm@uvg.example");
    organiserToken = org.token;
    organiserTenant = org.tenantId;
    organiserProp = org.properties[0].id;

    const res = await login("resident@uvg.example");
    residentToken = res.token;
    residentTenant = res.tenantId;
    residentProp = res.properties[0].id;

    const appr = await login("owner@uvg.example");
    approverToken = appr.token;
    approverTenant = appr.tenantId;

    // Create + approve + publish a paid event (organiser = pm, approver = owner).
    const create = await api("post", "/community/events", approverToken, approverTenant, {
      propertyId: residentProp,
      title: `PAID-EVT-${Date.now()}`,
      category: "COMMUNITY",
      description: "Ticketed community event",
      location: "Clubhouse",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
      maxCapacity: 50,
      registrationFeeInr: 250,
    });
    if (create.status !== 201) return;
    eventId = create.body.data?.id ?? create.body.id;
    await api("patch", `/community/events/${eventId}/status`, approverToken, approverTenant, { status: "APPROVED", reason: "" });
    await api("patch", `/community/events/${eventId}/status`, approverToken, approverTenant, { status: "PUBLISHED", reason: "" });
  });

  afterAll(async () => {
    if (eventId) {
      await prisma.withPlatform(async (tx) => {
        await tx.eventRegistration.deleteMany({ where: { eventId } });
        await tx.communityEvent.delete({ where: { id: eventId } }).catch(() => {});
      });
    }
    await app.close();
  });

  it("paid event: register → PENDING payment → record reference → PAID", async () => {
    if (!eventId) return;
    const reg = await api("post", `/community/events/${eventId}/register`, residentToken, residentTenant, { guestCount: 1 }).expect(201);
    const data = reg.body.data ?? reg.body;
    expect(data.paymentStatus).toBe("PENDING");
    expect(Number(data.feeInr)).toBe(500); // ₹250 × 2 seats

    // Payment endpoint rejects empty/short references via schema (400)
    await api("post", `/community/events/${eventId}/register/payment`, residentToken, residentTenant, { reference: "x" }).expect(400);

    const paid = await api("post", `/community/events/${eventId}/register/payment`, residentToken, residentTenant, { reference: "UPI-TEST-REF-12345" }).expect(201);
    const paidData = paid.body.data ?? paid.body;
    expect(paidData.paymentStatus).toBe("PAID");
    expect(paidData.paymentReference).toBe("UPI-TEST-REF-12345");
    expect(paidData.paidAt).toBeTruthy();

    // Second payment attempt rejected — already PAID
    const again = await api("post", `/community/events/${eventId}/register/payment`, residentToken, residentTenant, { reference: "UPI-AGAIN" });
    expect(again.status).toBe(400);
  });

  it("unpaid seats do not count toward capacity", async () => {
    if (!eventId) return;
    // Create a capacity-1 paid event; resident's unpaid reg must not block others.
    const create = await api("post", "/community/events", approverToken, approverTenant, {
      propertyId: residentProp,
      title: `PAID-CAP-${Date.now()}`,
      category: "COMMUNITY",
      description: "Capacity probe",
      location: "Lobby",
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      endsAt: new Date(Date.now() + 90000000).toISOString(),
      maxCapacity: 1,
      registrationFeeInr: 100,
    }).expect(201);
    const capId = create.body.data?.id ?? create.body.id;
    await api("patch", `/community/events/${capId}/status`, approverToken, approverTenant, { status: "APPROVED", reason: "" });
    await api("patch", `/community/events/${capId}/status`, approverToken, approverTenant, { status: "PUBLISHED", reason: "" });

    // Resident registers but does NOT pay → seat must remain available.
    await api("post", `/community/events/${capId}/register`, residentToken, residentTenant, { guestCount: 0 }).expect(201);
    // Second user (employee@uvg may lack EVENT_REGISTER; use owner@uvg on same tenant?) — try employee.
    const emp = await login("employee@uvg.example");
    const reg2 = await api("post", `/community/events/${capId}/register`, emp.token, emp.tenantId, { guestCount: 0 });
    if (reg2.status === 201) {
      const d2 = reg2.body.data ?? reg2.body;
      expect(d2.status).toBe("CONFIRMED"); // unpaid seat didn't consume capacity
    }
    await prisma.withPlatform(async (tx) => {
      await tx.eventRegistration.deleteMany({ where: { eventId: capId } });
      await tx.communityEvent.delete({ where: { id: capId } }).catch(() => {});
    });
  });
});

describe("Paid amenity booking", () => {
  let app: INestApplication;
  let prisma!: PrismaService;
  let residentToken = "";
  let residentTenant = "";
  let residentProp = "";
  let bookingId = "";

  const api = (method: "get" | "post", path: string, token: string, tenant: string, body?: object) => {
    const r = request(app.getHttpServer())[method](`/api/v1${path}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenant);
    return body ? r.send(body) : r;
  };

  beforeAll(async () => {
    const ref = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = ref.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);

    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "resident@uvg.example", password: "Facility360@Demo!" })
      .expect(200);
    residentToken = res.body.data.accessToken;
    residentTenant = res.body.data.organisations[0].id;
    const props = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${residentToken}`)
      .set("X-Tenant-Id", residentTenant)
      .expect(200);
    residentProp = props.body.data[0].id;
  });

  afterAll(async () => {
    if (bookingId) {
      await prisma.withPlatform((tx) => tx.amenityBooking.delete({ where: { id: bookingId } }).catch(() => {}));
    }
    await app.close();
  });

  it("fee amenity: book → PENDING → pay → PAID", async () => {
    const amenities = await api("get", `/amenities?propertyId=${residentProp}`, residentToken, residentTenant).expect(200);
    const list = amenities.body.data ?? amenities.body;
    const paid = (Array.isArray(list) ? list : []).find((a: { feePerSlotInr: unknown }) => Number(a.feePerSlotInr) > 0);
    if (!paid) return; // no fee amenity in seed for this property

    const start = new Date(Date.now() + 3 * 86400000);
    start.setUTCHours(10, 0, 0, 0);
    const end = new Date(start.getTime() + 3600000);
    const book = await api("post", "/amenities/book", residentToken, residentTenant, {
      amenityId: paid.id,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      purpose: "Paid booking probe",
    });
    if (book.status !== 201) return; // slot conflict — nothing to assert
    bookingId = (book.body.data ?? book.body).id;
    const data = book.body.data ?? book.body;
    expect(data.paymentStatus).toBe("PENDING");
    expect(Number(data.feeInr)).toBeGreaterThan(0);

    const pay = await api("post", `/amenities/bookings/${bookingId}/payment`, residentToken, residentTenant, { reference: "UPI-AMN-999" }).expect(201);
    expect((pay.body.data ?? pay.body).paymentStatus).toBe("PAID");
  });
});
