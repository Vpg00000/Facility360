import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { createHash, createHmac } from "crypto";
import request from "supertest";
import { AppModule } from "../src/app.module";

async function loginSeedUser(app: INestApplication, email: string, password: string) {
  const res = await request(app.getHttpServer())
    .post("/api/v1/auth/login")
    .send({ email, password })
    .expect(200);
  return { accessToken: res.body.data.accessToken as string };
}

describe("Phase 17 — Documents, Contracts, Signatures, Utilities & Integration Hub (e2e)", () => {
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

  it("verifies document control, versioning, SoD, legal hold, contracts, HMAC signature webhooks, utilities + Phase 14 expense, API keys, SSRF guard, webhooks & cross-tenant isolation", async () => {
    const owner = await loginSeedUser(app, "owner@uvg.example", "Facility360@Demo!");
    const horizon = await loginSeedUser(app, "owner@horizon.example", "Facility360@Demo!");
    const suffix = Date.now().toString().slice(-6);

    const propsRes = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    const propertyId = propsRes.body.data[0].id as string;

    // ==========================================
    // 1. UNIFIED DOCUMENT MANAGEMENT & SECURITY
    // ==========================================
    const catsRes = await request(app.getHttpServer())
      .get("/api/v1/documents/categories")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(catsRes.body.data.length).toBeGreaterThanOrEqual(9);

    // Reject mismatched MIME/extension
    await request(app.getHttpServer())
      .post("/api/v1/documents")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        title: "Invalid Script",
        categoryCode: "ORG_KYC",
        fileName: "malware.exe",
        mimeType: "application/x-msdownload",
        fileSizeBytes: 1024,
      })
      .expect(400);

    // Register confidential document
    const docRes = await request(app.getHttpServer())
      .post("/api/v1/documents")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        title: `Master Facility Agreement ${suffix}`,
        categoryCode: "CONTRACT_AGREEMENT",
        propertyId,
        fileName: "msa_v1.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 20480,
        securityClassification: "CONFIDENTIAL",
        expiryDate: new Date(Date.now() + 20 * 86400_000).toISOString(),
      })
      .expect(201);
    const docId = docRes.body.data.id as string;
    expect(docRes.body.data.scanStatus).toBe("SCAN_NOT_CONFIGURED");

    // Add v2
    await request(app.getHttpServer())
      .post(`/api/v1/documents/${docId}/versions`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        versionTitle: "Redlined v2",
        fileName: "msa_v2.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 22480,
      })
      .expect(201);

    // SoD: uploader cannot self-approve CONFIDENTIAL document
    await request(app.getHttpServer())
      .post(`/api/v1/documents/${docId}/decide`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ decision: "APPROVED", versionNumber: 2 })
      .expect(403);

    // Legal hold blocks deletion
    const holdRes = await request(app.getHttpServer())
      .post(`/api/v1/documents/${docId}/legal-holds`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ reason: "Annual statutory audit hold", matterRef: `AUD-${suffix}` })
      .expect(201);
    expect(holdRes.body.data.status).toBe("ACTIVE");

    await request(app.getHttpServer())
      .delete(`/api/v1/documents/${docId}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(403);

    // Download access
    const dlRes = await request(app.getHttpServer())
      .get(`/api/v1/documents/${docId}/download`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(dlRes.body.data.objectKey).toContain("documents");

    // Cross-tenant isolation on document
    await request(app.getHttpServer())
      .get(`/api/v1/documents/${docId}`)
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(404);

    // ==========================================
    // 2. CONTRACT LIFECYCLE & DIGITAL SIGNATURES
    // ==========================================
    const tplRes = await request(app.getHttpServer())
      .post("/api/v1/contracts/templates")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        code: `TPL-${suffix}`,
        name: "IFM Service Template",
        category: "ORGANISATION_COMMERCIAL",
        bodyTemplate: "Contract between {{orgName}} and {{counterparty}}.",
        variables: ["orgName", "counterparty"],
      })
      .expect(201);
    const templateId = tplRes.body.data.id as string;

    // Unfilled template variables rejected
    await request(app.getHttpServer())
      .post("/api/v1/contracts")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        title: "Incomplete Contract",
        category: "ORGANISATION_COMMERCIAL",
        contractType: "SERVICE_AGREEMENT",
        templateId,
        counterpartyName: "Acme Corp",
        variables: { orgName: "UVG" },
      })
      .expect(400);

    const ctrRes = await request(app.getHttpServer())
      .post("/api/v1/contracts")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        title: `IFM Contract ${suffix}`,
        category: "ORGANISATION_COMMERCIAL",
        contractType: "SERVICE_AGREEMENT",
        templateId,
        propertyId,
        counterpartyName: "Acme Corp",
        counterpartyEmail: "legal@acme.example",
        contractValueInr: 50000,
        variables: { orgName: "UVG", counterparty: "Acme Corp" },
      })
      .expect(201);
    const contractId = ctrRes.body.data.id as string;
    expect(ctrRes.body.data.generatedContent).toBe("Contract between UVG and Acme Corp.");

    // Configure SANDBOX_HMAC signature provider
    const webhookSecret = `secret_${suffix}`;
    await request(app.getHttpServer())
      .post("/api/v1/contracts/signatures/providers")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        providerKey: "SANDBOX_HMAC",
        displayName: "Sandbox HMAC eSign",
        mode: "SANDBOX",
        webhookSecret,
      })
      .expect(201);

    const sigReqRes = await request(app.getHttpServer())
      .post("/api/v1/contracts/signatures/requests")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        contractId,
        documentId: docId,
        providerKey: "SANDBOX_HMAC",
        participants: [{ name: "Acme Signer", email: "legal@acme.example" }],
      })
      .expect(201);
    const sigReqId = sigReqRes.body.data.id as string;

    const sentRes = await request(app.getHttpServer())
      .post(`/api/v1/contracts/signatures/requests/${sigReqId}/send`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    const envelopeId = sentRes.body.data.externalEnvelopeId as string;

    // Invalid webhook signature rejected
    await request(app.getHttpServer())
      .post("/api/v1/contracts/signatures/webhooks/SANDBOX_HMAC")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .set("x-signature-hmac", "sha256=invalid")
      .send({
        providerEventId: `evt-${suffix}`,
        externalEnvelopeId: envelopeId,
        eventType: "COMPLETED",
        participantEmail: "legal@acme.example",
      })
      .expect(401);

    // Valid HMAC webhook updates contract to FULLY_SIGNED
    const secretHash = createHash("sha256").update(webhookSecret).digest("hex");
    const canonical = `${envelopeId}:evt-${suffix}:COMPLETED`;
    const validHmac = createHmac("sha256", secretHash).update(canonical).digest("hex");

    const whCompleteRes = await request(app.getHttpServer())
      .post("/api/v1/contracts/signatures/webhooks/SANDBOX_HMAC")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .set("x-signature-hmac", `sha256=${validHmac}`)
      .send({
        providerEventId: `evt-${suffix}`,
        externalEnvelopeId: envelopeId,
        eventType: "COMPLETED",
        participantEmail: "legal@acme.example",
        signedDocumentId: docId,
      })
      .expect(201);
    expect(whCompleteRes.body.data.requestStatus).toBe("COMPLETED");

    // ==========================================
    // 3. UTILITIES, METERS, TARIFFS & PHASE 14 EXPENSE
    // ==========================================
    const provRes = await request(app.getHttpServer())
      .post("/api/v1/utilities/providers")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ name: `UPPCL ${suffix}`, category: "ELECTRICITY" })
      .expect(201);
    const providerId = provRes.body.data.id as string;

    const tariffRes = await request(app.getHttpServer())
      .post("/api/v1/utilities/tariffs")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        providerId,
        name: `Commercial HT ${suffix}`,
        utilityCategory: "ELECTRICITY",
        unitOfMeasure: "kWh",
        fixedChargeInr: 500,
        taxRatePercent: 5,
        slabs: [
          { upTo: 100, rateInr: 7 },
          { upTo: null, rateInr: 9 },
        ],
        effectiveFrom: "2026-01-01T00:00:00.000Z",
      })
      .expect(201);
    const tariffId = tariffRes.body.data.id as string;

    const accRes = await request(app.getHttpServer())
      .post("/api/v1/utilities/accounts")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        providerId,
        propertyId,
        accountName: "Main HT Connection",
        consumerNumber: `CONS-${suffix}`,
        utilityCategory: "ELECTRICITY",
        tariffId,
      })
      .expect(201);
    const accountId = accRes.body.data.id as string;

    const meterRes = await request(app.getHttpServer())
      .post("/api/v1/utilities/meters")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        accountId,
        propertyId,
        meterCode: `MTR-${suffix}`,
        utilityCategory: "ELECTRICITY",
        unitOfMeasure: "kWh",
      })
      .expect(201);
    const meterId = meterRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/utilities/meters/${meterId}/readings`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ readingValue: 1000 })
      .expect(201);

    // Lower reading without rollover rejected
    await request(app.getHttpServer())
      .post(`/api/v1/utilities/meters/${meterId}/readings`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ readingValue: 900 })
      .expect(400);

    const r2Res = await request(app.getHttpServer())
      .post(`/api/v1/utilities/meters/${meterId}/readings`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ readingValue: 1150 })
      .expect(201);
    expect(r2Res.body.data.consumptionQty).toBe(150);

    const billRes = await request(app.getHttpServer())
      .post("/api/v1/utilities/bills")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        accountId,
        meterId,
        tariffId,
        billingPeriodStart: "2026-11-01T00:00:00.000Z",
        billingPeriodEnd: "2026-11-30T00:00:00.000Z",
        issueDate: "2026-12-01T00:00:00.000Z",
        dueDate: "2026-12-15T00:00:00.000Z",
        consumptionQty: 150,
      })
      .expect(201);
    const billId = billRes.body.data.id as string;
    // 500 fixed + (100*7 + 50*9 = 1150) = 1650 + 5% tax (82.50) = 1732.50
    expect(Number(billRes.body.data.totalAmountInr)).toBe(1732.5);

    const postExpRes = await request(app.getHttpServer())
      .post(`/api/v1/utilities/bills/${billId}/approve-expense`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(postExpRes.body.data.verificationStatus).toBe("EXPENSE_POSTED");
    expect(postExpRes.body.data.expenseId).toBeTruthy();

    // Prevent duplicate expense posting
    await request(app.getHttpServer())
      .post(`/api/v1/utilities/bills/${billId}/approve-expense`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(409);

    // ==========================================
    // 4. INTEGRATION HUB, API KEYS, SSRF & WEBHOOKS
    // ==========================================
    const clientRes = await request(app.getHttpServer())
      .post("/api/v1/integrations/api-clients")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ name: `ERP Sync ${suffix}`, scopes: ["utilities.read"], rateLimitPerMin: 10 })
      .expect(201);
    const clientId = clientRes.body.data.id as string;

    const credRes = await request(app.getHttpServer())
      .post(`/api/v1/integrations/api-clients/${clientId}/credentials`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ expiresInDays: 30 })
      .expect(201);
    const apiKeyOnce = credRes.body.data.apiKeyOnce as string;
    const credentialId = credRes.body.data.credentialId as string;

    await request(app.getHttpServer())
      .post("/api/v1/integrations/api-credentials/verify")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .set("x-api-key", apiKeyOnce)
      .send({ requiredScope: "utilities.read" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/integrations/api-credentials/${credentialId}/revoke`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    // Revoked key rejected
    await request(app.getHttpServer())
      .post("/api/v1/integrations/api-credentials/verify")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .set("x-api-key", apiKeyOnce)
      .send({ requiredScope: "utilities.read" })
      .expect(401);

    // SSRF guard rejects cloud metadata IP
    await request(app.getHttpServer())
      .post("/api/v1/integrations/webhooks")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        name: "SSRF Attempt",
        endpointUrl: "http://169.254.169.254/latest/meta-data/",
        events: ["document.approved"],
      })
      .expect(400);

    const whRes = await request(app.getHttpServer())
      .post("/api/v1/integrations/webhooks")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        name: `External Hook ${suffix}`,
        endpointUrl: "https://hooks.partner.example/facility360",
        events: ["utility.bill.received"],
      })
      .expect(201);
    const subscriptionId = whRes.body.data.id as string;

    const dispRes = await request(app.getHttpServer())
      .post("/api/v1/integrations/webhooks/dispatch")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        subscriptionId,
        eventId: `hook-evt-${suffix}`,
        eventType: "utility.bill.received",
        payload: { billId },
      })
      .expect(201);
    expect(dispRes.body.data.status).toBe("QUEUED");

    // Dry-run import validation & export
    const impRes = await request(app.getHttpServer())
      .post("/api/v1/integrations/imports")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        importType: "METERS",
        fileFormat: "CSV",
        fileName: "meters.csv",
        dryRun: true,
        rows: [
          { meterCode: `IMP-${suffix}`, propertyId, utilityCategory: "WATER" },
          { meterCode: "" },
        ],
      })
      .expect(201);
    expect(impRes.body.data.validRows).toBe(1);
    expect(impRes.body.data.errorRows).toBe(1);
  });
});
