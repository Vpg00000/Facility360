import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import {
  computeHmacSha256Hex,
  getRazorpayKeySecret,
  getRazorpayWebhookSecret,
} from "../src/modules/saas/razorpay-signature.helper";

describe("Phase 6 SaaS Commercialisation, Entitlements, Razorpay Webhooks & Support (e2e)", () => {
  let app: INestApplication;
  let originalFetch: typeof fetch;
  const razorpayOrders = new Map<string, number>(); // orderId -> amountPaise
  let orderCounter = 0;

  beforeAll(async () => {
    // Test-only Razorpay credentials — never used against the real gateway
    process.env.RAZORPAY_KEY_ID = "rzp_test_e2e_key";
    process.env.RAZORPAY_KEY_SECRET = "e2e_razorpay_secret";
    process.env.RAZORPAY_WEBHOOK_SECRET = "e2e_webhook_secret";

    // Mock the Razorpay Orders/Payments API so no real network calls occur
    originalFetch = global.fetch;
    global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("https://api.razorpay.com/v1/orders") && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { amount: number; currency: string; receipt: string };
        const id = `order_e2e_${++orderCounter}_${Date.now()}`;
        razorpayOrders.set(id, body.amount);
        return {
          ok: true,
          status: 200,
          json: async () => ({ id, amount: body.amount, currency: body.currency, status: "created" }),
          text: async () => "",
        } as Response;
      }
      const paymentMatch = url.match(/api\.razorpay\.com\/v1\/payments\/([^/?]+)/);
      if (paymentMatch) {
        const paymentId = decodeURIComponent(paymentMatch[1]);
        const orderId = [...razorpayOrders.keys()].pop() ?? "";
        const amount = razorpayOrders.get(orderId) ?? 0;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: paymentId,
            order_id: orderId,
            amount,
            currency: "INR",
            status: "captured",
          }),
          text: async () => "",
        } as Response;
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    global.fetch = originalFetch;
    await app.close();
  });

  async function login(email: string) {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: "Facility360@Demo!" })
      .expect(200);
    return res.body.data as { accessToken: string };
  }

  it("gates white-label branding, verifies Razorpay checkout & idempotent webhooks, enforces expired read-only mode without deleting data, and isolates support tickets", async () => {
    const superAdmin = await login("superadmin@facility360.in");
    const horizon = await login("owner@horizon.example");
    const uvg = await login("owner@uvg.example");

    // 1. Super Admin configures custom plan dynamically (no hardcoded pricing)
    const planCode = `E2E_PLAN_${Date.now().toString().slice(-4)}`;
    const planRes = await request(app.getHttpServer())
      .post("/api/v1/platform/plans")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        code: planCode,
        name: "E2E Configurable Plan",
        billingCycle: "MONTHLY",
        basePriceInr: 19999,
        isPublic: true,
        features: [
          { featureKey: "mod_properties", isEnabled: true, limitValue: 15 },
          { featureKey: "mod_white_label", isEnabled: false, limitValue: null },
        ],
      })
      .expect(201);
    expect(planRes.body.data.code).toBe(planCode);

    // Get Horizon org ID
    const orgsRes = await request(app.getHttpServer())
      .get("/api/v1/platform/organisations")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    const horizonOrg = orgsRes.body.data.find((o: { slug: string }) => o.slug === "horizon");
    const horizonOrgId = horizonOrg.id as string;

    // Ensure Horizon starts ACTIVE on STARTER for clean test assertions
    const starterPlan = (await request(app.getHttpServer()).get("/api/v1/subscriptions/plans").expect(200))
      .body.data.plans.find((p: { code: string }) => p.code === "STARTER");

    await request(app.getHttpServer())
      .patch(`/api/v1/platform/organisations/${horizonOrgId}/subscription`)
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ planId: starterPlan.id, status: "ACTIVE", periodDays: 30 })
      .expect(200);

    await request(app.getHttpServer())
      .delete("/api/v1/subscriptions/addons/ADDON_WHITE_LABEL")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(200);

    // 2. White-Label blocked on STARTER plan
    await request(app.getHttpServer())
      .patch("/api/v1/subscriptions/white-label")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({
        logoText: "Horizon Custom Portal",
        primaryColor: "#1d4ed8",
      })
      .expect(403);

    // 3. Razorpay Checkout + Tampered signature rejected + Valid signature activates plan
    const checkoutRes = await request(app.getHttpServer())
      .post("/api/v1/subscriptions/checkout")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({ planId: planRes.body.data.id, billingCycle: "MONTHLY" })
      .expect(201);

    const orderId = checkoutRes.body.data.razorpayOrder.id as string;
    const paymentId = `pay_e2e_${Date.now()}`;

    await request(app.getHttpServer())
      .post("/api/v1/subscriptions/verify-payment")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({
        gatewayOrderId: orderId,
        gatewayPaymentId: paymentId,
        gatewaySignature: "deadbeefdeadbeef",
      })
      .expect(400);

    const validCheckoutSig = computeHmacSha256Hex(
      `${orderId}|${paymentId}`,
      getRazorpayKeySecret()
    );
    await request(app.getHttpServer())
      .post("/api/v1/subscriptions/verify-payment")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({
        gatewayOrderId: orderId,
        gatewayPaymentId: paymentId,
        gatewaySignature: validCheckoutSig,
      })
      .expect(201);

    // 4. Activate White-Label Add-on -> White-label endpoint now permitted
    await request(app.getHttpServer())
      .post("/api/v1/subscriptions/addons")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({ addonCode: "ADDON_WHITE_LABEL", quantity: 1 })
      .expect(201);

    const wlRes = await request(app.getHttpServer())
      .patch("/api/v1/subscriptions/white-label")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({
        logoText: "Horizon Skyline Portal",
        primaryColor: "#0f766e",
        hideFacility360PoweredBy: true,
      })
      .expect(200);
    expect(wlRes.body.data.brandingJson.logoText).toBe("Horizon Skyline Portal");

    // 5. Razorpay Webhook verification + missing-amount rejection + idempotency
    const missingAmountBody = {
      id: `evt_e2e_missing_${Date.now()}`,
      event: "payment.captured",
      payload: { payment: { entity: { id: paymentId, order_id: orderId } } },
    };
    const missingAmountSig = computeHmacSha256Hex(
      JSON.stringify(missingAmountBody),
      getRazorpayWebhookSecret()
    );
    const whMissing = await request(app.getHttpServer())
      .post("/api/v1/subscriptions/webhooks/razorpay")
      .set("X-Razorpay-Signature", missingAmountSig)
      .send(missingAmountBody)
      .expect(201);
    expect(whMissing.body.data.warning).toMatch(/mismatch or missing/i);

    const webhookBody = {
      id: `evt_e2e_${Date.now()}`,
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: paymentId,
            order_id: orderId,
            amount: checkoutRes.body.data.razorpayOrder.amount,
            currency: "INR",
            status: "captured",
          },
        },
      },
    };

    await request(app.getHttpServer())
      .post("/api/v1/subscriptions/webhooks/razorpay")
      .set("X-Razorpay-Signature", "invalid_sig")
      .send(webhookBody)
      .expect(401);

    const validWebhookSig = computeHmacSha256Hex(
      JSON.stringify(webhookBody),
      getRazorpayWebhookSecret()
    );

    const wh1 = await request(app.getHttpServer())
      .post("/api/v1/subscriptions/webhooks/razorpay")
      .set("X-Razorpay-Signature", validWebhookSig)
      .send(webhookBody)
      .expect(201);
    expect(wh1.body.data.deduplicated).toBe(false);

    const wh2 = await request(app.getHttpServer())
      .post("/api/v1/subscriptions/webhooks/razorpay")
      .set("X-Razorpay-Signature", validWebhookSig)
      .send(webhookBody)
      .expect(201);
    expect(wh2.body.data.deduplicated).toBe(true);

    // 6. Expired subscription read-only enforcement preserves Horizon's data
    await request(app.getHttpServer())
      .patch(`/api/v1/platform/organisations/${horizonOrgId}/subscription`)
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ status: "SUSPENDED_READONLY", periodDays: 1 })
      .expect(200);

    const horizonPropsRead = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(200);
    expect(horizonPropsRead.body.data.length).toBeGreaterThanOrEqual(1);

    await request(app.getHttpServer())
      .post("/api/v1/properties")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({
        name: "Blocked Expired Property",
        code: `EXP-${Date.now()}`,
        categoryCode: "RESIDENTIAL",
        addressLine1: "Baner",
        city: "Pune",
        state: "Maharashtra",
        country: "India",
        postalCode: "411045",
      })
      .expect(403);

    // Restore Horizon subscription cleanly
    await request(app.getHttpServer())
      .patch(`/api/v1/platform/organisations/${horizonOrgId}/subscription`)
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ planId: starterPlan.id, status: "ACTIVE", periodDays: 30 })
      .expect(200);

    // 7. Support Tickets + Cross-tenant isolation + Super Admin resolution
    const ticketRes = await request(app.getHttpServer())
      .post("/api/v1/support/tickets")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({
        subject: "Need GST Invoice Copy for Renewal",
        category: "BILLING",
        priority: "HIGH",
        description: "Please share GST invoice for last renewal.",
      })
      .expect(201);

    const uvgTickets = await request(app.getHttpServer())
      .get("/api/v1/support/tickets")
      .set("Authorization", `Bearer ${uvg.accessToken}`)
      .expect(200);
    expect(
      uvgTickets.body.data.some((t: { id: string }) => t.id === ticketRes.body.data.id)
    ).toBe(false);

    const resolvedRes = await request(app.getHttpServer())
      .patch(`/api/v1/platform/support-tickets/${ticketRes.body.data.id}`)
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        status: "RESOLVED",
        resolutionNotes: "GST invoice sent to primary billing contact.",
      })
      .expect(200);
    expect(resolvedRes.body.data.status).toBe("RESOLVED");
  });
});
