import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";

describe("Phase 5 Business Operations ERP (e2e)", () => {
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

  it("executes Contracts, Vendors, PO -> Approval -> GRN Stock Increment -> Issue & insufficient stock rejection", async () => {
    const proc = await login("procurement@uvg.example");
    const owner = await login("owner@uvg.example");

    const [clientsRes, propsRes, storesRes, itemsRes, vendorsRes] = await Promise.all([
      request(app.getHttpServer())
        .get("/api/v1/properties/clients")
        .set("Authorization", `Bearer ${owner.accessToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get("/api/v1/properties")
        .set("Authorization", `Bearer ${owner.accessToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get("/api/v1/procurement/stores")
        .set("Authorization", `Bearer ${proc.accessToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get("/api/v1/procurement/items")
        .set("Authorization", `Bearer ${proc.accessToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get("/api/v1/procurement/vendors")
        .set("Authorization", `Bearer ${proc.accessToken}`)
        .expect(200),
    ]);

    const clientId = clientsRes.body.data[0].id as string;
    const apexId = propsRes.body.data.find((p: { code: string }) => p.code === "UVG-APEX-BLR").id as string;
    const storeId = storesRes.body.data[0].id as string;
    const itemId = itemsRes.body.data[0].id as string;
    const vendorId = vendorsRes.body.data[0].id as string;

    // 1. Service contract
    const contractNum = `E2E-CON-${Date.now()}`;
    await request(app.getHttpServer())
      .post("/api/v1/procurement/contracts")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        clientId,
        propertyId: apexId,
        contractNumber: contractNum,
        title: "Phase 5 E2E AMC Contract",
        contractValueInr: 360000,
        startsAt: "2026-01-01T00:00:00.000Z",
        endsAt: "2026-12-31T23:59:59.000Z",
      })
      .expect(201);

    // Check baseline stock
    const initialBalances = await request(app.getHttpServer())
      .get(`/api/v1/procurement/stock-balances?storeId=${storeId}`)
      .set("Authorization", `Bearer ${proc.accessToken}`)
      .expect(200);
    const beforeQty = Number(
      initialBalances.body.data.find((b: { itemId: string }) => b.itemId === itemId)?.quantity ?? 0
    );

    // 2. PO -> Approve -> Receive GRN (+10 units)
    const poRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/purchase-orders")
      .set("Authorization", `Bearer ${proc.accessToken}`)
      .send({
        vendorId,
        storeId,
        propertyId: apexId,
        items: [{ itemId, quantity: 10, unitPriceInr: 950 }],
      })
      .expect(201);

    const poId = poRes.body.data.id as string;
    expect(poRes.body.data.status).toBe("DRAFT");

    await request(app.getHttpServer())
      .post(`/api/v1/procurement/purchase-orders/${poId}/approve`)
      .set("Authorization", `Bearer ${proc.accessToken}`)
      .expect(201);

    const grnRes = await request(app.getHttpServer())
      .post(`/api/v1/procurement/purchase-orders/${poId}/receive`)
      .set("Authorization", `Bearer ${proc.accessToken}`)
      .send({ notes: "E2E GRN verification" })
      .expect(201);

    expect(grnRes.body.data.purchaseOrder.status).toBe("RECEIVED");

    // 3. Issue 4 units -> net +6
    await request(app.getHttpServer())
      .post("/api/v1/procurement/stock-issue")
      .set("Authorization", `Bearer ${proc.accessToken}`)
      .send({ storeId, itemId, quantity: 4, referenceNote: "WO-E2E-1" })
      .expect(201);

    const updatedBalances = await request(app.getHttpServer())
      .get(`/api/v1/procurement/stock-balances?storeId=${storeId}`)
      .set("Authorization", `Bearer ${proc.accessToken}`)
      .expect(200);
    const afterQty = Number(
      updatedBalances.body.data.find((b: { itemId: string }) => b.itemId === itemId)?.quantity ?? 0
    );
    expect(afterQty).toBe(beforeQty + 6);

    // 4. Reject over-issue atomically
    await request(app.getHttpServer())
      .post("/api/v1/procurement/stock-issue")
      .set("Authorization", `Bearer ${proc.accessToken}`)
      .send({ storeId, itemId, quantity: afterQty + 500 })
      .expect(400);
  });

  it("enforces effective-dated GST, Quotation->Invoice immutability lock (409), Credit Notes, balanced double-entry ledger, P&L & strict tenant isolation", async () => {
    const fin = await login("finance@uvg.example");
    const owner = await login("owner@uvg.example");
    const horizon = await login("owner@horizon.example");

    const [clientsRes, propsRes] = await Promise.all([
      request(app.getHttpServer())
        .get("/api/v1/properties/clients")
        .set("Authorization", `Bearer ${owner.accessToken}`)
        .expect(200),
      request(app.getHttpServer())
        .get("/api/v1/properties")
        .set("Authorization", `Bearer ${owner.accessToken}`)
        .expect(200),
    ]);
    const clientId = clientsRes.body.data[0].id as string;
    const apexId = propsRes.body.data.find((p: { code: string }) => p.code === "UVG-APEX-BLR").id as string;

    // 1. Quotation -> Convert to Immutable Invoice (Intra-state 18% GST)
    const qtRes = await request(app.getHttpServer())
      .post("/api/v1/finance/quotations")
      .set("Authorization", `Bearer ${fin.accessToken}`)
      .send({
        clientId,
        propertyId: apexId,
        customerName: "Apex Tech Holdings Pvt. Ltd.",
        supplierState: "Karnataka",
        placeOfSupplyState: "Karnataka",
        validUntil: "2026-12-31T00:00:00.000Z",
        lines: [
          {
            description: "Integrated Facility Management Fee",
            hsnSacCode: "998533",
            quantity: 1,
            unitPriceInr: 100000,
          },
        ],
      })
      .expect(201);

    expect(Number(qtRes.body.data.taxTotalInr)).toBe(18000);
    expect(Number(qtRes.body.data.totalInr)).toBe(118000);

    const convRes = await request(app.getHttpServer())
      .post(`/api/v1/finance/quotations/${qtRes.body.data.id}/convert`)
      .set("Authorization", `Bearer ${fin.accessToken}`)
      .expect(201);

    const invId = convRes.body.data.id as string;
    expect(convRes.body.data.isImmutable).toBe(true);
    expect(Number(convRes.body.data.cgstTotalInr)).toBe(9000);
    expect(Number(convRes.body.data.sgstTotalInr)).toBe(9000);
    expect(Number(convRes.body.data.igstTotalInr)).toBe(0);

    // 2. POS Inter-state Invoice (28% IGST on HSN 8415)
    const posRes = await request(app.getHttpServer())
      .post("/api/v1/finance/invoices")
      .set("Authorization", `Bearer ${fin.accessToken}`)
      .send({
        propertyId: apexId,
        customerName: "Walk-in Corporate Tenant",
        supplierState: "Maharashtra",
        placeOfSupplyState: "Karnataka",
        invoiceChannel: "POS",
        issueNow: true,
        lines: [
          {
            description: "Chiller Air Filter Spare Replacement",
            hsnSacCode: "8415",
            quantity: 2,
            unitPriceInr: 1000,
          },
        ],
      })
      .expect(201);

    expect(posRes.body.data.invoiceChannel).toBe("POS");
    expect(Number(posRes.body.data.igstTotalInr)).toBe(560);
    expect(Number(posRes.body.data.totalInr)).toBe(2560);

    // 3. Immutability Guard: PATCH & DELETE on issued invoice must fail with 409 Conflict
    await request(app.getHttpServer())
      .patch(`/api/v1/finance/invoices/${invId}`)
      .set("Authorization", `Bearer ${fin.accessToken}`)
      .send({})
      .expect(409);

    await request(app.getHttpServer())
      .delete(`/api/v1/finance/invoices/${invId}`)
      .set("Authorization", `Bearer ${fin.accessToken}`)
      .expect(409);

    // 4. Credit Note adjustment + over-limit rejection + Expense
    await request(app.getHttpServer())
      .post("/api/v1/finance/notes")
      .set("Authorization", `Bearer ${fin.accessToken}`)
      .send({
        invoiceId: invId,
        noteType: "CREDIT",
        reason: "E2E SLA rebate",
        amountInr: 10000,
        taxInr: 1800,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/finance/notes")
      .set("Authorization", `Bearer ${fin.accessToken}`)
      .send({
        invoiceId: invId,
        noteType: "CREDIT",
        reason: "Over-credit attempt",
        amountInr: 500000,
        taxInr: 0,
      })
      .expect(409);

    await request(app.getHttpServer())
      .post("/api/v1/finance/expenses")
      .set("Authorization", `Bearer ${fin.accessToken}`)
      .send({
        propertyId: apexId,
        clientId,
        category: "DIESEL_GENSET",
        description: "DG Backup Fuel E2E",
        amountInr: 20000,
        taxInr: 0,
        expenseDate: "2026-04-20T12:00:00.000Z",
      })
      .expect(201);

    // 5. Verify Double-Entry Ledger balance & P&L Profitability
    const plRes = await request(app.getHttpServer())
      .get("/api/v1/finance/profitability")
      .set("Authorization", `Bearer ${fin.accessToken}`)
      .expect(200);

    expect(plRes.body.data.totals.ledgerBalanced).toBe(true);
    expect(plRes.body.data.totals.totalDebitsInr).toBe(plRes.body.data.totals.totalCreditsInr);
    expect(plRes.body.data.totals.revenueInr).toBeGreaterThanOrEqual(92000);
    expect(plRes.body.data.totals.expenseInr).toBeGreaterThanOrEqual(20000);

    // 6. Cross-Tenant Isolation: Horizon cannot see UVG invoices or create Credit Notes on UVG invoices
    const horizonInvoices = await request(app.getHttpServer())
      .get("/api/v1/finance/invoices")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(200);
    expect(horizonInvoices.body.data).toHaveLength(0);

    await request(app.getHttpServer())
      .post("/api/v1/finance/notes")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({
        invoiceId: invId,
        noteType: "CREDIT",
        reason: "Cross-tenant attack",
        amountInr: 100,
        taxInr: 0,
      })
      .expect(404);
  });
});
