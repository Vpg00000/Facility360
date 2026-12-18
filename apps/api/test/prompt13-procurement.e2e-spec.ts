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

describe("Master Prompt 13 — Procurement, Vendors, RFQ, Warehouse, Inventory Ledger & RLS (e2e)", () => {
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

  it("executes vendor onboarding, masked banking, requisition SoD, RFQ comparison & award, PO amendment, GRN quarantine, reservations, transfers, stocktake & cross-tenant isolation", async () => {
    const owner = await loginSeedUser(app, "owner@uvg.example", "Facility360@Demo!");
    const horizon = await loginSeedUser(app, "owner@horizon.example", "Facility360@Demo!");
    const suffix = Date.now().toString().slice(-6);

    // 1. Vendor Registration, Verification, Masked Bank Account & Evaluation
    const v1Res = await request(app.getHttpServer())
      .post("/api/v1/procurement/vendors/register")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        name: `VoltEdge Electricals ${suffix}`,
        category: "ELECTRICAL",
        contactName: "Ramesh Kumar",
        contactEmail: `voltedge-${suffix}@example.com`,
        gstin: "27AABCV1234F1Z5",
      })
      .expect(201);
    const vendor1Id = v1Res.body.data.id as string;
    expect(v1Res.body.data.verificationStatus).toBe("SUBMITTED");

    await request(app.getHttpServer())
      .patch(`/api/v1/procurement/vendors/${vendor1Id}/verification`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "APPROVED" })
      .expect(200);

    const bankRes = await request(app.getHttpServer())
      .post(`/api/v1/procurement/vendors/${vendor1Id}/bank-accounts`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        accountHolderName: "VoltEdge Electricals Pvt Ltd",
        bankName: "HDFC Bank",
        accountNumber: "50200012349876",
        ifscCode: "HDFC0000123",
      })
      .expect(201);
    expect(bankRes.body.data.accountNumberMasked).toMatch(/\*+9876$/);

    const v2Res = await request(app.getHttpServer())
      .post("/api/v1/procurement/vendors/register")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        name: `PowerGrid Supplies ${suffix}`,
        category: "ELECTRICAL",
        contactName: "Anita Rao",
        contactEmail: `powergrid-${suffix}@example.com`,
        verificationStatus: "APPROVED",
      })
      .expect(201);
    const vendor2Id = v2Res.body.data.id as string;

    // 2. Warehouse, Stores, Storage Locations, Item & Unit Conversion
    const whRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/warehouses")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ code: `WH-${suffix}`, name: `Central Hub ${suffix}`, category: "CENTRAL" })
      .expect(201);
    expect(whRes.body.data.code).toBe(`WH-${suffix}`);

    const srcStoreRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/stores")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ code: `ST-SRC-${suffix}`, name: `Main Store ${suffix}` })
      .expect(201);
    const srcStoreId = srcStoreRes.body.data.id as string;

    const dstStoreRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/stores")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ code: `ST-DST-${suffix}`, name: `Site Store ${suffix}` })
      .expect(201);
    const dstStoreId = dstStoreRes.body.data.id as string;

    await request(app.getHttpServer())
      .post("/api/v1/procurement/locations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        storeId: srcStoreId,
        warehouseId: whRes.body.data.id,
        locationType: "BIN",
        code: `BIN-A1-${suffix}`,
      })
      .expect(201);

    const itemRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/items")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        sku: `MCB-${suffix}`,
        name: `32A MCB Breaker ${suffix}`,
        category: "ELECTRICAL",
        hsnCode: "853620",
        uom: "UNIT",
        reorderLevel: 5,
      })
      .expect(201);
    const itemId = itemRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/procurement/items/${itemId}/conversions`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ fromUnit: "BOX", toUnit: "UNIT", factor: 10 })
      .expect(201);

    // 3. Purchase Requisition + Segregation of Duties Check
    const reqRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/requisitions")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        storeId: srcStoreId,
        purpose: "Electrical panel spares replenishment",
        submitImmediately: true,
        lines: [{ itemId, description: "32A MCB Breaker", requestedQty: 20, estUnitCostInr: 450 }],
      })
      .expect(201);
    const reqId = reqRes.body.data.id as string;

    // Requester cannot approve their own requisition (403)
    await request(app.getHttpServer())
      .post(`/api/v1/procurement/requisitions/${reqId}/transition`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ action: "APPROVE" })
      .expect(403);

    // 4. RFQ, Sealed Quotations, Comparison Matrix & Award -> PO
    const rfqRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/rfqs")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        requisitionId: reqId,
        title: `RFQ MCB ${suffix}`,
        closingDate: new Date(Date.now() + 86400000).toISOString(),
        vendorIds: [vendor1Id, vendor2Id],
        publishImmediately: true,
        lines: [{ itemId, description: "32A MCB Breaker", quantity: 20 }],
      })
      .expect(201);
    const rfqId = rfqRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/procurement/rfqs/${rfqId}/quotations`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        vendorId: vendor1Id,
        quoteNumber: `QT-V1-${suffix}`,
        deliveryDays: 3,
        freightInr: 200,
        lines: [{ itemId, description: "32A MCB Breaker", quantity: 20, unitPriceInr: 400, taxRatePct: 18 }],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/procurement/rfqs/${rfqId}/quotations`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        vendorId: vendor2Id,
        quoteNumber: `QT-V2-${suffix}`,
        deliveryDays: 5,
        freightInr: 500,
        lines: [{ itemId, description: "32A MCB Breaker", quantity: 20, unitPriceInr: 420, taxRatePct: 18 }],
      })
      .expect(201);

    const cmpRes = await request(app.getHttpServer())
      .get(`/api/v1/procurement/rfqs/${rfqId}/comparison`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(cmpRes.body.data.comparison.length).toBe(2);
    expect(cmpRes.body.data.comparison[0].vendorId).toBe(vendor1Id);

    const awardRes = await request(app.getHttpServer())
      .post(`/api/v1/procurement/rfqs/${rfqId}/award`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        vendorId: vendor1Id,
        rationale: "Lowest landed cost and 3-day delivery SLA.",
        storeId: srcStoreId,
        createPo: true,
      })
      .expect(201);
    const poId = awardRes.body.data.purchaseOrder.id as string;

    // Approve & Amend PO
    await request(app.getHttpServer())
      .post(`/api/v1/procurement/purchase-orders/${poId}/approve`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    const amendRes = await request(app.getHttpServer())
      .patch(`/api/v1/procurement/purchase-orders/${poId}/amend`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ reason: "Vendor requested Net-30 terms", paymentTerms: "NET_30" })
      .expect(200);
    expect(amendRes.body.data.amendmentCount).toBe(1);

    // 5. Detailed GRN with 15 accepted + 5 rejected (quarantined)
    const grnRes = await request(app.getHttpServer())
      .post(`/api/v1/procurement/purchase-orders/${poId}/grn`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        deliveryNoteRef: `DC-${suffix}`,
        lines: [
          {
            itemId,
            receivedQty: 20,
            acceptedQty: 15,
            rejectedQty: 5,
            batchNumber: `BATCH-${suffix}`,
          },
        ],
      })
      .expect(201);
    expect(grnRes.body.data.inspectionStatus).toBe("ACCEPTED_WITH_OBSERVATION");

    // 6. Stock Reservation (blocks over-reservation beyond 15 available)
    await request(app.getHttpServer())
      .post("/api/v1/procurement/reservations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ itemId, storeId: srcStoreId, quantity: 10 })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/procurement/reservations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ itemId, storeId: srcStoreId, quantity: 6 })
      .expect(400);

    // 7. Inter-store Transfer (5 units: IN_TRANSIT -> RECEIVED)
    const trfRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/transfers")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        sourceStoreId: srcStoreId,
        destinationStoreId: dstStoreId,
        lines: [{ itemId, requestedQty: 5 }],
      })
      .expect(201);
    const trfId = trfRes.body.data.id as string;

    const dispRes = await request(app.getHttpServer())
      .post(`/api/v1/procurement/transfers/${trfId}/dispatch`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(dispRes.body.data.status).toBe("IN_TRANSIT");

    const recRes = await request(app.getHttpServer())
      .post(`/api/v1/procurement/transfers/${trfId}/receive`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(recRes.body.data.status).toBe("RECEIVED");

    // 8. Physical Stocktake in dstStore (book=5, counted=4 -> variance=-1 -> closed)
    const stkRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/stocktakes")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ storeId: dstStoreId, auditType: "CYCLE_COUNT" })
      .expect(201);
    const stkId = stkRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/procurement/stocktakes/${stkId}/counts`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ counts: [{ itemId, countedQty: 4, reason: "1 unit damaged in transit" }] })
      .expect(201);

    const stkApproveRes = await request(app.getHttpServer())
      .post(`/api/v1/procurement/stocktakes/${stkId}/approve`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(stkApproveRes.body.data.status).toBe("CLOSED");

    // 9. Dashboard & Cross-Tenant Isolation
    const dashRes = await request(app.getHttpServer())
      .get("/api/v1/procurement/dashboard")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(dashRes.body.data.summary.operationalEstimateOnly).toBe(true);

    // Tenant B (Horizon) cannot see Tenant A's vendor detail or bank accounts
    await request(app.getHttpServer())
      .get(`/api/v1/procurement/vendors/${vendor1Id}/detail`)
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(404);
  });
});
