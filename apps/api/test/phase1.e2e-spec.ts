import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Phase 1 Foundation & Multi-Tenant Isolation (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string, password = "Facility360@Demo!") {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    return res.body.data as {
      accessToken: string;
      refreshToken: string;
      organisations: Array<{ id: string; slug: string; name: string }>;
    };
  }

  it("GET /api/v1/health reports connected database", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/health")
      .expect(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.database).toBe("connected");
  });

  it("enforces login, refresh rotation, and logout revocation", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "owner@uvg.example", password: "WrongPassword123" })
      .expect(401);

    const auth = await login("owner@uvg.example");
    expect(auth.accessToken).toBeTruthy();

    const refreshed = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: auth.refreshToken })
      .expect(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    // Logout revokes the new refresh token cleanly before reuse testing
    await request(app.getHttpServer())
      .post("/api/v1/auth/logout")
      .set("Authorization", `Bearer ${refreshed.body.data.accessToken}`)
      .send({ refreshToken: refreshed.body.data.refreshToken })
      .expect(200);

    // Old and logged-out refresh tokens cannot be reused after rotation/logout
    await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: auth.refreshToken })
      .expect(401);

    await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: refreshed.body.data.refreshToken })
      .expect(401);
  });

  it("blocks cross-tenant access and cross-tenant property reads (UVG vs Horizon)", async () => {
    const uvgAuth = await login("owner@uvg.example");
    const horizonAuth = await login("owner@horizon.example");

    const uvgOrgId = uvgAuth.organisations[0].id;
    const horizonOrgId = horizonAuth.organisations[0].id;
    expect(uvgOrgId).not.toBe(horizonOrgId);

    // 1. UVG owner cannot spoof Horizon's X-Tenant-Id
    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${uvgAuth.accessToken}`)
      .set("X-Tenant-Id", horizonOrgId)
      .expect(403);

    // 2. UVG owner sees only UVG properties
    const uvgProps = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${uvgAuth.accessToken}`)
      .expect(200);
    const uvgCodes = uvgProps.body.data.map((p: { code: string }) => p.code);
    expect(uvgCodes).toContain("UVG-APEX-BLR");
    expect(uvgCodes).not.toContain("HRZ-SKY-PUN");

    // 3. Horizon owner cannot read UVG property by ID (blocked by RLS + tenant filter)
    const apexPropId = uvgProps.body.data[0].id;
    await request(app.getHttpServer())
      .get(`/api/v1/properties/${apexPropId}`)
      .set("Authorization", `Bearer ${horizonAuth.accessToken}`)
      .expect(404);
  });

  it("blocks privilege escalation (tenant -> platform, property-scoped PM, resident -> create property)", async () => {
    const uvgOwner = await login("owner@uvg.example");
    const uvgPm = await login("pm@uvg.example");
    const uvgResident = await login("resident@uvg.example");

    // Tenant owner cannot access Super Admin platform routes
    await request(app.getHttpServer())
      .get("/api/v1/platform/organisations")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(403);

    // Property Manager scoped only to Apex Business Park cannot see Emerald Society
    const pmProps = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${uvgPm.accessToken}`)
      .expect(200);
    const pmCodes = pmProps.body.data.map((p: { code: string }) => p.code);
    expect(pmCodes).toEqual(["UVG-APEX-BLR"]);

    // Resident cannot create properties
    await request(app.getHttpServer())
      .post("/api/v1/properties")
      .set("Authorization", `Bearer ${uvgResident.accessToken}`)
      .send({
        name: "Unauthorized Property",
        code: "UNAUTH-1",
        categoryCode: "RESIDENTIAL",
        city: "Mumbai",
        state: "Maharashtra",
        postalCode: "400001",
        addressLine1: "Test Street",
      })
      .expect(403);
  });

  it("allows Platform Super Admin to inspect dashboard & plans and allows new org registration", async () => {
    const saAuth = await login("superadmin@facility360.in");
    const dash = await request(app.getHttpServer())
      .get("/api/v1/platform/dashboard")
      .set("Authorization", `Bearer ${saAuth.accessToken}`)
      .expect(200);
    expect(dash.body.data.kpis.totalOrganisations).toBeGreaterThanOrEqual(2);

    const uniqueSlug = `test-ind-${Date.now()}`;
    const regEmail = `owner.${Date.now()}@testind.example`;
    const regRes = await request(app.getHttpServer())
      .post("/api/v1/auth/register-organisation")
      .send({
        organisationName: "Test Industrial FM Pvt Ltd",
        slug: uniqueSlug,
        orgType: "FM_COMPANY",
        ownerFullName: "Test Owner",
        ownerEmail: regEmail,
        password: "StrongPassword123",
        consentAccepted: true,
      })
      .expect(201);

    const newOwnerAuth = await login(regEmail, "StrongPassword123");
    const propRes = await request(app.getHttpServer())
      .post("/api/v1/properties")
      .set("Authorization", `Bearer ${newOwnerAuth.accessToken}`)
      .send({
        name: "Chakan Plant Site 1",
        code: "CHK-IND-01",
        categoryCode: "INDUSTRIAL",
        city: "Pune",
        state: "Maharashtra",
        postalCode: "410501",
        addressLine1: "MIDC Phase II",
      })
      .expect(201);

    expect(propRes.body.data.hierarchyConfig[2].label).toBe(
      "Plant / Production Block"
    );

    // Cleanup synthetic test org
    await prisma.withPlatform(async (tx) => {
      await tx.organisation.delete({
        where: { id: regRes.body.data.organisation.id },
      });
      await tx.user.delete({ where: { id: regRes.body.data.owner.id } });
    });
  });
});
