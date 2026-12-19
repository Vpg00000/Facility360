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
  return {
    accessToken: res.body.data.accessToken as string,
    activeTenantId: res.body.data.activeTenantId as string | null,
  };
}

describe("Phase 19 — Platform Super Admin, SaaS Governance, Coupons, Metering & Support Access (e2e)", () => {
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

  it("enforces platform/tenant separation, SaaS revenue, coupons, idempotent usage metering, controlled support access SoD, feature flags & incidents", async () => {
    const superAdmin = await loginSeedUser(app, "superadmin@facility360.in", "Facility360@Demo!");
    const uvgOwner = await loginSeedUser(app, "owner@uvg.example", "Facility360@Demo!");
    const horizonOwner = await loginSeedUser(app, "owner@horizon.example", "Facility360@Demo!");
    const suffix = Date.now().toString().slice(-6);

    // 1. Platform vs Tenant Isolation: ordinary org owner cannot access /platform/governance/*
    await request(app.getHttpServer())
      .get("/api/v1/platform/governance/revenue")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get("/api/v1/platform/governance/coupons")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(403);

    // 2. Platform Revenue Analytics
    const revRes = await request(app.getHttpServer())
      .get("/api/v1/platform/governance/revenue")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(revRes.body.data.freshness).toBe("LIVE_QUERY");
    expect(typeof revRes.body.data.mrrInr).toBe("number");

    // 3. SaaS Coupons & Duplicate Redemption Guard
    const couponCode = `PROMO${suffix}`;
    await request(app.getHttpServer())
      .post("/api/v1/platform/governance/coupons")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        code: couponCode,
        description: "20% Launch Offer",
        discountType: "PERCENTAGE",
        discountValue: 20,
        maxDiscountInr: 5000,
      })
      .expect(201);

    const redeemRes = await request(app.getHttpServer())
      .post("/api/v1/tenant-saas/coupons/redeem")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .send({ code: couponCode, baseAmountInr: 10000 })
      .expect(201);
    expect(redeemRes.body.data.discountAmountInr).toBe(2000);
    expect(redeemRes.body.data.netAmountInr).toBe(8000);

    // Duplicate redemption by same tenant blocked
    await request(app.getHttpServer())
      .post("/api/v1/tenant-saas/coupons/redeem")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .send({ code: couponCode, baseAmountInr: 10000 })
      .expect(409);

    // 4. Idempotent Usage Metering
    const meterKey = `API_CALLS`;
    const idemKey = `usage-${suffix}`;
    const u1 = await request(app.getHttpServer())
      .post("/api/v1/tenant-saas/usage-metering")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .send({ meterKey, quantity: 25, idempotencyKey: idemKey })
      .expect(201);
    expect(u1.body.data.duplicate).toBe(false);

    const u2 = await request(app.getHttpServer())
      .post("/api/v1/tenant-saas/usage-metering")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .send({ meterKey, quantity: 25, idempotencyKey: idemKey })
      .expect(201);
    expect(u2.body.data.duplicate).toBe(true);

    const uSum = await request(app.getHttpServer())
      .get("/api/v1/tenant-saas/usage-metering")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(200);
    expect(uSum.body.data.meters.API_CALLS).toBeGreaterThanOrEqual(25);

    // 5. Controlled Support Access (SoD + Tenant Audit Transparency)
    const orgsRes = await request(app.getHttpServer())
      .get("/api/v1/platform/organisations")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    const uvgOrg = orgsRes.body.data.find((o: any) => o.slug === "uvg" || o.name.includes("UVG")) ?? orgsRes.body.data[0];

    const supReq = await request(app.getHttpServer())
      .post("/api/v1/platform/governance/support-access")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        tenantId: uvgOrg.id,
        reason: `Investigate webhook retry ${suffix}`,
        scope: "INTEGRATION_DIAGNOSTICS",
        durationMins: 30,
      })
      .expect(201);

    // Separation of duties: requester cannot self-approve
    await request(app.getHttpServer())
      .post(`/api/v1/platform/governance/support-access/${supReq.body.data.id}/decide`)
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ decision: "APPROVED" })
      .expect(403);

    // Tenant transparency & cross-tenant isolation
    const uvgAudit = await request(app.getHttpServer())
      .get("/api/v1/tenant-saas/support-access-audit")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(200);
    expect(uvgAudit.body.data.some((r: any) => r.id === supReq.body.data.id)).toBe(true);

    const horizonAudit = await request(app.getHttpServer())
      .get("/api/v1/tenant-saas/support-access-audit")
      .set("Authorization", `Bearer ${horizonOwner.accessToken}`)
      .expect(200);
    expect(horizonAudit.body.data.some((r: any) => r.id === supReq.body.data.id)).toBe(false);

    // 6. Feature Flags & Platform Incidents
    const flagKey = `beta_bi_${suffix}`;
    await request(app.getHttpServer())
      .post("/api/v1/platform/governance/feature-flags")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        flagKey,
        name: "Beta BI Rollout",
        targetTenantIds: [uvgOrg.id],
      })
      .expect(201);

    const evalUvg = await request(app.getHttpServer())
      .get(`/api/v1/tenant-saas/feature-flags/${flagKey}/evaluate`)
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(200);
    expect(evalUvg.body.data.enabled).toBe(true);

    const incRes = await request(app.getHttpServer())
      .post("/api/v1/platform/governance/incidents")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({
        title: `Redis Latency Alert ${suffix}`,
        affectedService: "Redis",
        severity: "MEDIUM",
      })
      .expect(201);
    expect(incRes.body.data.status).toBe("DETECTED");
  });
});
