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

describe("Phase 16 — Enterprise IFM, Industry Templates, Hospitality, Healthcare Env, Docks & Work Permits (e2e)", () => {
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

  it("verifies industry templates, multi-site profiles, IFM service requests, hospitality maintenance hold guard, environmental alerts, dock overlap guard, PTW SoD, control room & cross-tenant isolation", async () => {
    const owner = await loginSeedUser(app, "owner@uvg.example", "Facility360@Demo!");
    const horizon = await loginSeedUser(app, "owner@horizon.example", "Facility360@Demo!");
    const suffix = Date.now().toString().slice(-6);

    const propsRes = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    const propertyId = propsRes.body.data[0].id as string;

    // 1. Seed Industry Templates & Create Multi-Site Profile
    const tplRes = await request(app.getHttpServer())
      .post("/api/v1/enterprise/templates/seed-defaults")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(tplRes.body.data.totalDefaults).toBe(6);

    const siteRes = await request(app.getHttpServer())
      .post("/api/v1/enterprise/sites")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        siteCode: `SITE-${suffix}`,
        name: `Lucknow Tech Park ${suffix}`,
        region: "NORTH",
        propertyId,
        industryType: "CORPORATE_OFFICE",
      })
      .expect(201);
    expect(siteRes.body.data.siteCode).toBe(`SITE-${suffix}`);

    // 2. IFM Service Request
    const fsrRes = await request(app.getHttpServer())
      .post("/api/v1/enterprise/service-requests")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        serviceCategory: "HVAC",
        priority: "HIGH",
        description: `Chiller #2 pressure drop ${suffix}`,
      })
      .expect(201);
    const fsrId = fsrRes.body.data.id as string;
    expect(fsrRes.body.data.routedModule).toBe("MAINTENANCE");

    // 3. Hospitality Room Readiness Guard (Maintenance Hold blocks READY_FOR_USE)
    await request(app.getHttpServer())
      .post("/api/v1/enterprise/hospitality/rooms")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        roomNumber: `RM-${suffix}`,
        operationalStatus: "READY_FOR_USE",
        maintenanceHold: true,
      })
      .expect(400);

    const roomOk = await request(app.getHttpServer())
      .post("/api/v1/enterprise/hospitality/rooms")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        roomNumber: `RM-${suffix}`,
        operationalStatus: "READY_FOR_USE",
        maintenanceHold: false,
        housekeepingOk: true,
        inspectionOk: true,
      })
      .expect(201);
    expect(roomOk.body.data.operationalStatus).toBe("READY_FOR_USE");

    // 4. Healthcare / Cold-Storage Environmental Reading Alert
    const envRes = await request(app.getHttpServer())
      .post("/api/v1/enterprise/environmental-readings")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        areaLabel: `Cold Room ${suffix}`,
        parameterType: "TEMPERATURE",
        value: 12.5,
        unit: "C",
        minThreshold: 2,
        maxThreshold: 8,
      })
      .expect(201);
    expect(envRes.body.data.isAlert).toBe(true);

    // 5. Warehouse Dock Scheduling (overlap prevented with 409)
    const dStart = new Date(Date.now() + 3600000).toISOString();
    const dEnd = new Date(Date.now() + 2 * 3600000).toISOString();
    await request(app.getHttpServer())
      .post("/api/v1/enterprise/warehouse/docks")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        dockCode: `DOCK-${suffix}`,
        vehicleRef: "MH12AB1234",
        purpose: "Inbound pallets",
        startsAt: dStart,
        endsAt: dEnd,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/enterprise/warehouse/docks")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        dockCode: `DOCK-${suffix}`,
        purpose: "Conflicting dispatch",
        startsAt: dStart,
        endsAt: dEnd,
      })
      .expect(409);

    // 6. Industrial Permit-to-Work (SoD blocks self-approval with 403)
    const ptwRes = await request(app.getHttpServer())
      .post("/api/v1/enterprise/permits")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        permitType: "ELECTRICAL",
        location: "HT Panel Room B",
        workDescription: "Breaker busbar tightening",
        validFrom: dStart,
        validUntil: dEnd,
      })
      .expect(201);
    const ptwId = ptwRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/enterprise/permits/${ptwId}/transition`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ action: "APPROVE" })
      .expect(403);

    // 7. Control Room Dashboard & Cross-Tenant Isolation
    const crRes = await request(app.getHttpServer())
      .get("/api/v1/enterprise/control-room")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(crRes.body.data.activeSites).toBeGreaterThanOrEqual(1);
    expect(crRes.body.data.envAlerts).toBeGreaterThanOrEqual(1);

    await request(app.getHttpServer())
      .post(`/api/v1/enterprise/service-requests/${fsrId}/approve-additional`)
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .send({ approved: true })
      .expect(404);
  });
});
