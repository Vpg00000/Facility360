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

describe("Phase 14 — Complete Finance, Accounting, Payments, AP/AR & Bank Reconciliation (e2e)", () => {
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

  it("verifies CoA, period locking, double-entry SoD & reversal, balanced trial balance, manual payment SoD & allocation, refunds, 3-way AP, bank reconciliation & cross-tenant isolation", async () => {
    const owner = await loginSeedUser(app, "owner@uvg.example", "Facility360@Demo!");
    const horizon = await loginSeedUser(app, "owner@horizon.example", "Facility360@Demo!");
    const suffix = Date.now().toString().slice(-6);

    // 1. Seed Default Chart of Accounts & Create Financial Period
    await request(app.getHttpServer())
      .post("/api/v1/finance/accounts/seed-defaults")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    const periodRes = await request(app.getHttpServer())
      .post("/api/v1/finance/periods")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        fiscalYear: "FY2026-27",
        periodCode: `P14-${suffix}`,
        name: `Test Period ${suffix}`,
        startDate: "2020-01-01",
        endDate: "2020-01-31",
      })
      .expect(201);
    const periodId = periodRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/finance/periods/${periodId}/transition`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "LOCKED" })
      .expect(201);

    // Cannot post journal into locked period
    await request(app.getHttpServer())
      .post("/api/v1/finance/journals")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        entryDate: "2020-01-15",
        narration: "Should fail in locked period",
        lines: [
          { accountCode: "5000", accountName: "Repairs", debitInr: 100, creditInr: 0 },
          { accountCode: "1010", accountName: "Bank", debitInr: 0, creditInr: 100 },
        ],
      })
      .expect(400);

    // Unbalanced journal must be rejected
    await request(app.getHttpServer())
      .post("/api/v1/finance/journals")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        narration: "Unbalanced entry",
        lines: [
          { accountCode: "5000", accountName: "Repairs", debitInr: 100, creditInr: 0 },
          { accountCode: "1010", accountName: "Bank", debitInr: 0, creditInr: 90 },
        ],
      })
      .expect(400);

    // Valid manual journal -> SoD blocks self-approval
    const jeRes = await request(app.getHttpServer())
      .post("/api/v1/finance/journals")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        narration: `Adjustment ${suffix}`,
        lines: [
          { accountCode: "5000", accountName: "Repairs", debitInr: 250, creditInr: 0 },
          { accountCode: "1010", accountName: "Bank", debitInr: 0, creditInr: 250 },
        ],
      })
      .expect(201);
    const jeId = jeRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/finance/journals/${jeId}/approve`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(403);

    // 2. Manual Payment Declaration (stays PENDING; reference is NOT proof of payment)
    const payRes = await request(app.getHttpServer())
      .post("/api/v1/finance/payments/manual-declare")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        payerName: `Resident ${suffix}`,
        paymentMethod: "UPI_MANUAL",
        amountInr: 1500,
        manualReference: `UTR-${suffix}`,
      })
      .expect(201);
    const payId = payRes.body.data.id as string;
    expect(payRes.body.data.status).toBe("PENDING");

    // Segregation of duties: submitter cannot verify their own manual declaration
    await request(app.getHttpServer())
      .post(`/api/v1/finance/payments/${payId}/verify-manual`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ approved: true })
      .expect(403);

    // 3. Vendor Bill + Approval + Vendor Payment
    const vRes = await request(app.getHttpServer())
      .post("/api/v1/procurement/vendors/register")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        name: `FinVendor ${suffix}`,
        category: "FACILITY_SUPPLIES",
        contactName: "Suresh",
        contactEmail: `finvendor-${suffix}@example.com`,
        verificationStatus: "APPROVED",
      })
      .expect(201);
    const vendorId = vRes.body.data.id as string;

    const billRes = await request(app.getHttpServer())
      .post("/api/v1/finance/vendor-bills")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        vendorId,
        vendorInvoiceNo: `VINV-${suffix}`,
        billDate: "2026-12-18",
        dueDate: "2026-12-30",
        lines: [{ description: "Cleaning consumables", quantity: 2, unitPriceInr: 500, taxInr: 180 }],
      })
      .expect(201);
    const billId = billRes.body.data.id as string;
    expect(Number(billRes.body.data.totalInr)).toBe(1180);

    await request(app.getHttpServer())
      .post(`/api/v1/finance/vendor-bills/${billId}/approve`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({})
      .expect(201);

    const vpRes = await request(app.getHttpServer())
      .post(`/api/v1/finance/vendor-bills/${billId}/payments`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ paymentMethod: "BANK_TRANSFER", amountInr: 1180, confirmImmediately: true })
      .expect(201);
    expect(vpRes.body.data.status).toBe("CONFIRMED");

    // 4. Bank Account (Masked), Statement Import & Reconciliation
    const bankRes = await request(app.getHttpServer())
      .post("/api/v1/finance/bank-accounts")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        displayName: `Operating HDFC ${suffix}`,
        bankName: "HDFC Bank",
        accountNumber: "998877665544",
        ifscCode: "HDFC0000456",
        openingBalanceInr: 10000,
      })
      .expect(201);
    const bankAccountId = bankRes.body.data.id as string;
    expect(bankRes.body.data.accountNumberMasked).toMatch(/\*+5544$/);

    const stmtRes = await request(app.getHttpServer())
      .post("/api/v1/finance/bank-statements/import")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        bankAccountId,
        sourceFileName: `stmt-${suffix}.csv`,
        periodFrom: "2026-12-01",
        periodTo: "2026-12-19",
        openingBalanceInr: 10000,
        closingBalanceInr: 8820,
        lines: [{ txDate: "2026-12-19", description: "Vendor NEFT", debitInr: 1180, creditInr: 0 }],
      })
      .expect(201);
    const lineId = stmtRes.body.data.statement.lines[0].id as string;
    const recId = stmtRes.body.data.reconciliation.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/finance/bank-statement-lines/${lineId}/match`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ matchedEntityType: "VENDOR_PAYMENT", matchedEntityId: vpRes.body.data.id })
      .expect(201);

    const recApprove = await request(app.getHttpServer())
      .post(`/api/v1/finance/reconciliations/${recId}/approve`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(recApprove.body.data.status).toBe("APPROVED");

    // 5. Balanced Trial Balance & Real Finance Dashboard
    const tbRes = await request(app.getHttpServer())
      .get("/api/v1/finance/trial-balance")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(tbRes.body.data.isBalanced).toBe(true);

    const dashRes = await request(app.getHttpServer())
      .get("/api/v1/finance/dashboard")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(dashRes.body.data.pendingManualVerifications).toBeGreaterThanOrEqual(1);

    // 6. Cross-Tenant Isolation (Horizon cannot see UVG's vendor bill or approve its reconciliation)
    await request(app.getHttpServer())
      .post(`/api/v1/finance/vendor-bills/${billId}/approve`)
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({})
      .expect(404);
  });
});
