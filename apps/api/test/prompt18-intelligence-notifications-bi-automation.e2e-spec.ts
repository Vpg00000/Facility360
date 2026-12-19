import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { AppModule } from "../src/app.module";

async function loginSeedUser(app: INestApplication, email: string, password: string) {
  const res = await request(app.getHttpServer())
    .post("/api/v1/auth/login")
    .send({ email, password })
    .expect(200);
  return { accessToken: res.body.data.accessToken as string };
}

describe("Phase 18 — Notifications, Universal Search, BI Analytics, Report Builder & Automation Engine (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("verifies multilingual templates, outbox idempotency, consent, universal search isolation, BI metrics, custom reports, scheduled revalidation & automation governance", async () => {
    const owner = await loginSeedUser(app, "owner@uvg.example", "Facility360@Demo!");
    const horizon = await loginSeedUser(app, "owner@horizon.example", "Facility360@Demo!");
    const suffix = Date.now().toString().slice(-6);

    // ==========================================
    // 1. COMMUNICATION, TEMPLATES (EN/HI), OUTBOX & CONSENT
    // ==========================================
    const chRes = await request(app.getHttpServer())
      .get("/api/v1/communication/channels")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(chRes.body.data.some((c: any) => c.channel === "IN_APP" && c.status === "CONNECTED")).toBe(true);

    // Hindi template
    await request(app.getHttpServer())
      .post("/api/v1/communication/templates")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        code: `WO_HI_${suffix}`,
        name: "Hindi Work Order Alert",
        notificationType: "MAINTENANCE",
        channel: "IN_APP",
        language: "hi",
        subject: "कार्य आदेश {{woNumber}}",
        body: "नमस्ते {{userName}}, कार्य आदेश {{woNumber}} तैयार है।",
      })
      .expect(201);

    const dedupeKey = `wo-alert-${suffix}`;
    const outboxRes = await request(app.getHttpServer())
      .post("/api/v1/communication/outbox")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        channel: "IN_APP",
        category: "MAINTENANCE",
        language: "hi",
        templateCode: `WO_HI_${suffix}`,
        variables: { woNumber: `WO-${suffix}`, userName: "Ramesh" },
        sourceModule: "WORK_ORDERS",
        dedupeKey,
      })
      .expect(201);
    expect(outboxRes.body.data.duplicate).toBe(false);
    expect(outboxRes.body.data.event.deliveryStatus).toBe("DELIVERED");
    expect(outboxRes.body.data.event.title).toContain(`WO-${suffix}`);

    // Deduplication check
    const dupRes = await request(app.getHttpServer())
      .post("/api/v1/communication/outbox")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        channel: "IN_APP",
        category: "MAINTENANCE",
        sourceModule: "WORK_ORDERS",
        dedupeKey,
      })
      .expect(201);
    expect(dupRes.body.data.duplicate).toBe(true);

    // Consent withdrawal blocks non-emergency WhatsApp
    await request(app.getHttpServer())
      .post("/api/v1/communication/consents")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ channel: "WHATSAPP", granted: false })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/communication/outbox")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        channel: "WHATSAPP",
        category: "COMMUNITY",
        title: "Event Update",
        body: "Community event",
        sourceModule: "COMMUNITY",
        dedupeKey: `wa-blocked-${suffix}`,
      })
      .expect(400);

    // Device registration & revocation
    const devRes = await request(app.getHttpServer())
      .post("/api/v1/communication/devices")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ platform: "WEB", deviceToken: `web-tok-${suffix}` })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/communication/devices/${devRes.body.data.id}/revoke`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    // ==========================================
    // 2. BI ANALYTICS, REPORT BUILDER & SCHEDULED REPORTS
    // ==========================================
    const ovRes = await request(app.getHttpServer())
      .get("/api/v1/analytics/overview")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(ovRes.body.data.freshness).toBe("LIVE_QUERY");
    expect(ovRes.body.data.financial).toHaveProperty("invoicedAccrualInr");
    expect(ovRes.body.data.financial).toHaveProperty("cashCollectedInr");

    // Non-platform owner cannot access platform-health
    await request(app.getHttpServer())
      .get("/api/v1/analytics/platform-health")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(403);

    const rptRes = await request(app.getHttpServer())
      .post("/api/v1/analytics/reports")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        name: `WO Summary ${suffix}`,
        dataSource: "WORK_ORDERS",
        fields: ["id", "status"],
        groupByField: "status",
        chartType: "BAR",
      })
      .expect(201);
    const reportId = rptRes.body.data.id as string;

    const runRes = await request(app.getHttpServer())
      .post(`/api/v1/analytics/reports/${reportId}/run`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(runRes.body.data.execution.freshness).toBe("LIVE_QUERY");

    const schedRes = await request(app.getHttpServer())
      .post(`/api/v1/analytics/reports/${reportId}/schedule`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ frequency: "WEEKLY" })
      .expect(201);
    const execSchedRes = await request(app.getHttpServer())
      .post(`/api/v1/analytics/report-schedules/${schedRes.body.data.id}/execute`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(execSchedRes.body.data.deliveredRecipients.length).toBeGreaterThanOrEqual(1);

    // ==========================================
    // 3. PERMISSION-AWARE UNIVERSAL SEARCH
    // ==========================================
    const searchRes = await request(app.getHttpServer())
      .get(`/api/v1/search?q=${encodeURIComponent(`WO Summary ${suffix}`)}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(searchRes.body.data.groups.some((g: any) => g.type === "report")).toBe(true);

    // Cross-tenant isolation: Horizon cannot see UVG's report in search
    const crossSearch = await request(app.getHttpServer())
      .get(`/api/v1/search?q=${encodeURIComponent(`WO Summary ${suffix}`)}`)
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(200);
    expect(crossSearch.body.data.groups.some((g: any) => g.type === "report")).toBe(false);

    // ==========================================
    // 4. AUTOMATION ENGINE & GOVERNANCE
    // ==========================================
    // Reject unapproved action type
    await request(app.getHttpServer())
      .post("/api/v1/automations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        name: "Unsafe SQL",
        triggerEvent: "MANUAL",
        sourceModule: "FINANCE",
        actionsJson: [{ type: "RAW_SQL" }],
      })
      .expect(400);

    const autoRes = await request(app.getHttpServer())
      .post("/api/v1/automations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        name: `SLA Escalation ${suffix}`,
        triggerEvent: "WORK_ORDER_SLA_AT_RISK",
        sourceModule: "MAINTENANCE",
        conditionsJson: { logic: "AND", rules: [{ field: "priority", op: "eq", value: "CRITICAL" }] },
        actionsJson: [{ type: "ESCALATE_RECORD", title: `SLA Alert ${suffix}` }],
        maxDepth: 2,
      })
      .expect(201);
    const autoId = autoRes.body.data.id as string;

    // Dry-run does not mutate executionCount
    const dryRes = await request(app.getHttpServer())
      .post(`/api/v1/automations/${autoId}/execute`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ idempotencyKey: `dry-${suffix}`, dryRun: true, payload: { priority: "CRITICAL" } })
      .expect(201);
    expect(dryRes.body.data.isDryRun).toBe(true);
    expect(dryRes.body.data.matched).toBe(true);

    // Loop depth guard
    await request(app.getHttpServer())
      .post(`/api/v1/automations/${autoId}/execute`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ idempotencyKey: `loop-${suffix}`, depth: 3, payload: { priority: "CRITICAL" } })
      .expect(400);

    // Real execution + idempotency
    const exec1 = await request(app.getHttpServer())
      .post(`/api/v1/automations/${autoId}/execute`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ idempotencyKey: `exec-${suffix}`, payload: { priority: "CRITICAL" } })
      .expect(201);
    expect(exec1.body.data.execution.status).toBe("COMPLETED");

    const exec2 = await request(app.getHttpServer())
      .post(`/api/v1/automations/${autoId}/execute`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ idempotencyKey: `exec-${suffix}`, payload: { priority: "CRITICAL" } })
      .expect(201);
    expect(exec2.body.data.duplicate).toBe(true);

    // High-impact action enters WAITING_APPROVAL and enforces SoD
    const finAuto = await request(app.getHttpServer())
      .post("/api/v1/automations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        name: `Fin Adj ${suffix}`,
        triggerEvent: "INVOICE_OVERDUE",
        sourceModule: "FINANCE",
        actionsJson: [{ type: "FINANCIAL_ADJUSTMENT", amount: 500 }],
      })
      .expect(201);
    expect(finAuto.body.data.requiresApproval).toBe(true);

    const finExec = await request(app.getHttpServer())
      .post(`/api/v1/automations/${finAuto.body.data.id}/execute`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ idempotencyKey: `fin-${suffix}`, payload: {} })
      .expect(201);
    expect(finExec.body.data.execution.status).toBe("WAITING_APPROVAL");

    const apprsRes = await request(app.getHttpServer())
      .get("/api/v1/automations/approvals")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    const pendingAppr = apprsRes.body.data.find((a: any) => a.automationId === finAuto.body.data.id);
    expect(pendingAppr).toBeTruthy();

    // Creator cannot self-approve high-impact FINANCIAL_ADJUSTMENT
    await request(app.getHttpServer())
      .post(`/api/v1/automations/approvals/${pendingAppr.id}/decide`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ decision: "APPROVED" })
      .expect(403);
  });
});
