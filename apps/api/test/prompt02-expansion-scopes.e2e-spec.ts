import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Multi-Building, Multi-Property & Role-Scope Negative Tests (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let creds: Record<string, string> = {};

  const tokens = new Map<string, { accessToken: string; tenantId: string | null }>();

  async function loginAs(email: string) {
    if (tokens.has(email)) return tokens.get(email)!;
    const password = creds[email];
    if (!password) throw new Error(`Missing runtime credential for ${email} in .local/FACILITY360_DEMO_CREDENTIALS.json`);
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    const val = {
      accessToken: res.body.data.accessToken as string,
      tenantId: (res.body.data.tenantId ?? res.body.data.organisations?.[0]?.id ?? null) as string | null,
    };
    tokens.set(email, val);
    return val;
  }

  beforeAll(async () => {
    const credsPath = path.resolve(__dirname, "../../../.local/FACILITY360_DEMO_CREDENTIALS.json");
    if (!fs.existsSync(credsPath)) {
      throw new Error("Missing .local/FACILITY360_DEMO_CREDENTIALS.json — run db:seed:demo first.");
    }
    creds = JSON.parse(fs.readFileSync(credsPath, "utf8")) as Record<string, string>;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it("denies Horizon Owner from reading UVG properties & denies UVG Owner from reading Horizon properties", async () => {
    const uvgOwner = await loginAs("owner@uvg.test");
    const hrzOwner = await loginAs("owner@horizon.test");

    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${hrzOwner.accessToken}`)
      .set("X-Tenant-Id", uvgOwner.tenantId!)
      .expect(403);

    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .set("X-Tenant-Id", hrzOwner.tenantId!)
      .expect(403);
  });

  it("denies Resident A-101 from accessing Tenant B-203 complaints & family member from owner-only finance actions", async () => {
    const resA101 = await loginAs("resident.a101@uvg.test");
    const resB203 = await loginAs("tenant.b203@uvg.test");
    const famA101 = await loginAs("family.a101@uvg.test");

    const b203Complaint = await prisma.withTenant(resB203.tenantId!, (tx) =>
      tx.complaint.findFirst({ where: { ticketNumber: "CMP-EMR-004" }, select: { id: true } })
    );
    expect(b203Complaint).toBeTruthy();

    const a101List = await request(app.getHttpServer())
      .get("/api/v1/complaints")
      .set("Authorization", `Bearer ${resA101.accessToken}`)
      .set("X-Tenant-Id", resA101.tenantId!)
      .expect(200);
    const ids = (a101List.body.data ?? []).map((c: { id: string }) => c.id);
    expect(ids).not.toContain(b203Complaint!.id);

    await request(app.getHttpServer())
      .get("/api/v1/finance/invoices")
      .set("Authorization", `Bearer ${famA101.accessToken}`)
      .set("X-Tenant-Id", famA101.tenantId!)
      .expect(403);
  });

  it("denies Finance Manager from platform super-admin routes & Office Employee from HR/finance admin", async () => {
    const finance = await loginAs("finance.manager@uvg.test");
    const emp = await loginAs("office.employee.apex@uvg.test");

    await request(app.getHttpServer())
      .get("/api/v1/platform/organisations")
      .set("Authorization", `Bearer ${finance.accessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post("/api/v1/workforce/employees")
      .set("Authorization", `Bearer ${emp.accessToken}`)
      .set("X-Tenant-Id", emp.tenantId!)
      .send({ fullName: "Unauthorised", email: "nope@uvg.test" })
      .expect(403);
  });

  it("enforces property/building scope isolation for Warehouse Manager, Emerald Guard, Storekeeper, and Tower A/B Supervisors", async () => {
    const whMgr = await loginAs("warehouse.manager@uvg.test");
    const guard1 = await loginAs("guard.gate1@uvg.test");
    const guard2 = await loginAs("guard.gate2@uvg.test");
    const storekeeper = await loginAs("storekeeper@uvg.test");
    const supA = await loginAs("supervisor.tower.a@uvg.test");
    const supB = await loginAs("supervisor.tower.b@uvg.test");
    const hrzMgr = await loginAs("manager@horizon.test");
    const uvgOwner = await loginAs("owner@uvg.test");

    const whProps = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${whMgr.accessToken}`)
      .set("X-Tenant-Id", whMgr.tenantId!)
      .expect(200);
    const whCodes = (whProps.body.data ?? []).map((p: { code: string }) => p.code);
    expect(whCodes).toContain("UVG-WH-CAMPUS");
    expect(whCodes).not.toContain("UVG-APEX-BLR");
    expect(whCodes).not.toContain("UVG-EMERALD-MUM");

    for (const g of [guard1, guard2]) {
      const guardProps = await request(app.getHttpServer())
        .get("/api/v1/properties")
        .set("Authorization", `Bearer ${g.accessToken}`)
        .set("X-Tenant-Id", g.tenantId!)
        .expect(200);
      const guardCodes = (guardProps.body.data ?? []).map((p: { code: string }) => p.code);
      expect(guardCodes).toContain("UVG-EMERALD-MUM");
      expect(guardCodes).not.toContain("UVG-APEX-BLR");
    }

    await request(app.getHttpServer())
      .get("/api/v1/finance/invoices")
      .set("Authorization", `Bearer ${storekeeper.accessToken}`)
      .set("X-Tenant-Id", storekeeper.tenantId!)
      .expect(403);

    await request(app.getHttpServer())
      .get("/api/v1/finance/invoices")
      .set("Authorization", `Bearer ${supA.accessToken}`)
      .set("X-Tenant-Id", supA.tenantId!)
      .expect(403);
    await request(app.getHttpServer())
      .get("/api/v1/finance/invoices")
      .set("Authorization", `Bearer ${supB.accessToken}`)
      .set("X-Tenant-Id", supB.tenantId!)
      .expect(403);

    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${hrzMgr.accessToken}`)
      .set("X-Tenant-Id", uvgOwner.tenantId!)
      .expect(403);
  });
});
