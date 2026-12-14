import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";

describe("Phase 8 Intelligence, Utilities IoT, Integrations & DPDP Privacy (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string) {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: "Facility360@Demo!" })
      .expect(200);
    return res.body.data as { accessToken: string };
  }

  it("detects smart meter consumption anomalies, enforces RBAC & entitlement boundaries in AI Assistant, and executes DPDP export & anonymisation", async () => {
    const owner = await login("owner@uvg.example");
    const supervisor = await login("supervisor@uvg.example");
    const horizon = await login("owner@horizon.example");

    const propsRes = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    const apexId = propsRes.body.data.find((p: { code: string }) => p.code === "UVG-APEX-BLR").id as string;

    // 1. Smart Utility Meter baseline vs spike anomaly detection
    const meterCode = `MTR-E2E-${Date.now().toString().slice(-4)}`;
    const base1 = await request(app.getHttpServer())
      .post("/api/v1/enterprise/utilities/readings")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId: apexId,
        meterCode,
        utilityType: "ELECTRICITY",
        readingValue: 100,
        unit: "KWH",
        source: "SMART_METER_IOT",
      })
      .expect(201);
    expect(base1.body.data.isAnomaly).toBe(false);

    const spike = await request(app.getHttpServer())
      .post("/api/v1/enterprise/utilities/readings")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId: apexId,
        meterCode,
        utilityType: "ELECTRICITY",
        readingValue: 450,
        unit: "KWH",
        source: "SMART_METER_IOT",
      })
      .expect(201);
    expect(spike.body.data.isAnomaly).toBe(true);
    expect(spike.body.data.anomalyNote).toMatch(/Abnormal consumption spike/);

    // 2. Integration connector config
    await request(app.getHttpServer())
      .put("/api/v1/enterprise/integrations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        providerKey: "WHATSAPP_CLOUD",
        displayName: "UVG WhatsApp Alerts",
        endpointUrl: "https://graph.facebook.com/v20.0",
        apiKeyHint: "****99e1",
        isEnabled: true,
      })
      .expect(200);

    // 3. AI Assistant RBAC & Entitlement Red-Team Matrix
    // 3a: UVG Org Owner (has FINANCE_VIEW) sees financialSummary & utilityAnomalies
    const ownerAi = await request(app.getHttpServer())
      .post("/api/v1/enterprise/ai/ask")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ question: "Give me an executive operational and financial summary." })
      .expect(201);
    expect(ownerAi.body.data.financeRedacted).toBe(false);
    expect(ownerAi.body.data.verifiedRecords.financialSummary).not.toBeNull();
    expect(ownerAi.body.data.verifiedRecords.utilityAnomalies.length).toBeGreaterThanOrEqual(1);
    expect(ownerAi.body.data.advisoryDisclaimer).toMatch(/authorised human action/);

    // 3b: Site Supervisor (NO FINANCE_VIEW) receives redacted financialSummary = null
    const supAi = await request(app.getHttpServer())
      .post("/api/v1/enterprise/ai/ask")
      .set("Authorization", `Bearer ${supervisor.accessToken}`)
      .send({ question: "Show me open complaints and revenue." })
      .expect(201);
    expect(supAi.body.data.financeRedacted).toBe(true);
    expect(supAi.body.data.verifiedRecords.financialSummary).toBeNull();

    // 3c: Horizon (lacks mod_ai_assistant unless ADDON_AI_PACK active) is gated with 403 -> unlock via ADDON -> tenant isolated
    await request(app.getHttpServer())
      .delete("/api/v1/subscriptions/addons/ADDON_AI_PACK")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/v1/enterprise/ai/ask")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({ question: "Show UVG anomalies" })
      .expect(403);

    await request(app.getHttpServer())
      .post("/api/v1/subscriptions/addons")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({ addonCode: "ADDON_AI_PACK", quantity: 1 })
      .expect(201);

    const horizonAi = await request(app.getHttpServer())
      .post("/api/v1/enterprise/ai/ask")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({ question: "Check anomalies across my properties" })
      .expect(201);
    expect(
      horizonAi.body.data.verifiedRecords.utilityAnomalies.some(
        (u: { meterCode: string }) => u.meterCode === meterCode
      )
    ).toBe(false);

    // 4. DPDP Personal Data Export + Throwaway Subject Anonymisation
    const exportRes = await request(app.getHttpServer())
      .post("/api/v1/enterprise/dpdp/export-my-data")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(exportRes.body.data.user.email).toBe("owner@uvg.example");

    const ts = Date.now();
    const regRes = await request(app.getHttpServer())
      .post("/api/v1/auth/register-organisation")
      .send({
        organisationName: `DPDP Test Org ${ts}`,
        slug: `dpdp-org-${ts}`,
        orgType: "CORPORATE",
        ownerFullName: "Temporary Subject",
        ownerEmail: `dpdp.subject.${ts}@example.com`,
        password: "Facility360@TestPassword1",
        consentAccepted: true,
      })
      .expect(201);

    const subjectEmail = regRes.body.data.owner.email as string;
    const subjectId = regRes.body.data.owner.id as string;
    const subjectLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: subjectEmail, password: "Facility360@TestPassword1" })
      .expect(200);

    // Tenant-scoped erasure is now an approval workflow: the subject's
    // self-service request creates a PENDING request only.
    const anonRes = await request(app.getHttpServer())
      .post(`/api/v1/enterprise/dpdp/anonymise-user/${subjectId}`)
      .set("Authorization", `Bearer ${subjectLogin.body.data.accessToken}`)
      .send({ reason: "DPDP Right to Erasure request" })
      .expect(201);
    expect(anonRes.body.data.requestType).toBe("ANONYMISE");
    expect(anonRes.body.data.scope).toBe("TENANT");
    expect(anonRes.body.data.status).toBe("PENDING");
    expect(anonRes.body.data.retentionNote).toMatch(/statutory/);

    // Separation of duties: the requester cannot approve their own request.
    await request(app.getHttpServer())
      .post(`/api/v1/enterprise/dpdp/requests/${anonRes.body.data.id}/approve`)
      .set("Authorization", `Bearer ${subjectLogin.body.data.accessToken}`)
      .expect(403);

    // Global anonymisation is platform-only and requires step-up password.
    const superAdmin = await login("superadmin@facility360.in");
    const globalRes = await request(app.getHttpServer())
      .post(`/api/v1/enterprise/platform/dpdp/anonymise-user/${subjectId}`)
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ reason: "DPDP Right to Erasure request", password: "Facility360@Demo!" })
      .expect(201);
    expect(globalRes.body.data.anonymised).toBe(true);

    await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: subjectEmail, password: "Facility360@TestPassword1" })
      .expect(401);
  });
});
