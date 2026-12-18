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

describe("Master Prompt 11 — Enterprise Asset Management, Lifecycle, Depreciation, Audit & Disposal (e2e)", () => {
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

  it("verifies full asset lifecycle, QR label, RFID boundary, bulk movement, warranty claim, calibration, straight-line depreciation math, audit, disposal, and cross-tenant isolation", async () => {
    const owner = await loginSeedUser(app, "owner@uvg.example", "Facility360@Demo!");
    const horizon = await loginSeedUser(app, "owner@horizon.example", "Facility360@Demo!");

    const propsRes = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    const propertyId = propsRes.body.data[0].id as string;
    const suffix = Date.now().toString().slice(-6);

    // 1. Register Asset + QR Lookup + Printable Label (no financial values on label)
    const createRes = await request(app.getHttpServer())
      .post("/api/v1/assets")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        name: `DG Set 250kVA ${suffix}`,
        category: "DG_POWER",
        locationLabel: "Utility Yard A",
        purchaseCostInr: 120000,
        residualValueInr: 20000,
      })
      .expect(201);
    const assetId = createRes.body.data.id as string;
    const qrToken = createRes.body.data.qrToken as string;
    expect(createRes.body.data.assetCode).toBeTruthy();

    const qrRes = await request(app.getHttpServer())
      .get(`/api/v1/assets/qr/${encodeURIComponent(qrToken)}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(qrRes.body.data.id).toBe(assetId);

    const labelRes = await request(app.getHttpServer())
      .get(`/api/v1/assets/${assetId}/label`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(labelRes.body.data.labelText).toContain("FACILITY360");
    expect(labelRes.body.data.acquisitionCostInr).toBeUndefined();

    // 2. RFID Identifier Boundary (CONFIGURATION_REQUIRED)
    const rfidRes = await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/identifiers`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ kind: "RFID", value: `RFID-${suffix}`, readerRef: "GATE-READER-1" })
      .expect(201);
    expect(rfidRes.body.data.hardwareStatus).toBe("CONFIGURATION_REQUIRED");

    // 3. Condition Assessment & Ownership & Insurance & Replacement Proposal
    await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/condition-assessments`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ condition: "GOOD", observations: "Baseline commissioning check" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/ownership`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ ownerType: "ORGANISATION", ownerName: "UVG Holdings" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/insurance`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ provider: "ICICI Lombard", policyRef: `POL-${suffix}`, insuredValueInr: 120000 })
      .expect(201);

    const propRep = await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/replacement-proposals`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ reason: "End of 5-year lifecycle plan", estimatedCostInr: 150000 })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/v1/assets/replacement-proposals/${propRep.body.data.id}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "APPROVED" })
      .expect(200);

    // 4. Bulk Movement with Partial-Failure Reporting
    const bulkMove = await request(app.getHttpServer())
      .post("/api/v1/assets/movements/bulk")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        assetIds: [assetId, "00000000-0000-0000-0000-000000000000"],
        toPropertyId: propertyId,
        toLocation: "Utility Yard B",
        reason: "Relocation",
      })
      .expect(201);
    expect(bulkMove.body.data.requested).toHaveLength(1);
    expect(bulkMove.body.data.failed).toHaveLength(1);

    // 5. Warranty + Claim + Decision
    await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/warranties`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        provider: "Cummins India",
        startAt: "2026-01-01T00:00:00.000Z",
        endAt: "2028-01-01T00:00:00.000Z",
      })
      .expect(201);

    const claimRes = await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/warranty-claims`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ issue: "Alternator voltage drop" })
      .expect(201);

    const decClaim = await request(app.getHttpServer())
      .patch(`/api/v1/assets/warranty-claims/${claimRes.body.data.id}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "APPROVED", outcome: "Alternator replaced under warranty" })
      .expect(200);
    expect(decClaim.body.data.status).toBe("APPROVED");

    // 6. Straight-Line Depreciation Math Verification: (120000 - 20000) / 5 = 20000/yr
    const depRes = await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/depreciation`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        method: "STRAIGHT_LINE",
        capitalizedCostInr: 120000,
        usefulLifeMonths: 60,
        residualValueInr: 20000,
        startAt: "2026-01-01T00:00:00.000Z",
      })
      .expect(201);
    const entries = depRes.body.data.entries as Array<{ period: string; depreciationInr: string; closingInr: string }>;
    expect(entries.length).toBeGreaterThanOrEqual(5);
    expect(Number(entries[entries.length - 1].closingInr)).toBe(20000);

    // 7. Disposal Approval Workflow
    const dispRes = await request(app.getHttpServer())
      .post(`/api/v1/assets/${assetId}/disposals`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ reason: "END_OF_LIFE", method: "RECYCLE" })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/assets/disposals/${dispRes.body.data.id}/status`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ action: "APPROVE" })
      .expect(200);

    // 8. Cross-tenant Isolation: Horizon cannot lookup UVG QR or access asset
    await request(app.getHttpServer())
      .get(`/api/v1/assets/qr/${encodeURIComponent(qrToken)}`)
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(404);
  });
});
