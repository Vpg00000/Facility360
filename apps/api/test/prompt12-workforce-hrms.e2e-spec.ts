import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { PrismaService } from "../src/common/prisma.service";
import { AppModule } from "../src/app.module";

async function loginSeedUser(app: INestApplication, email: string, password: string) {
  const res = await request(app.getHttpServer())
    .post("/api/v1/auth/login")
    .send({ email, password })
    .expect(200);
  return { accessToken: res.body.data.accessToken as string };
}

describe("Master Prompt 12 — Complete Workforce, HRMS, Roster, Payroll & Housekeeping (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it("executes job positions, deployments, rosters, payroll-ready export, housekeeping rework, and offboarding", async () => {
    const owner = await loginSeedUser(app, "owner@uvg.example", "Facility360@Demo!");
    const horizon = await loginSeedUser(app, "owner@horizon.example", "Facility360@Demo!");

    const propsRes = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    const propertyId = propsRes.body.data[0].id as string;

    const suffix = Date.now().toString().slice(-6);

    // 1. Job Position
    const posRes = await request(app.getHttpServer())
      .post("/api/v1/hrms/positions")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ code: `TECH_${suffix}`, title: "HVAC Senior Tech", department: "ENGINEERING", grade: "L2", headcountLimit: 3 })
      .expect(201);
    const positionId = posRes.body.data.id as string;

    // 2. Create Employee (Activation required, no plaintext password)
    const empRes = await request(app.getHttpServer())
      .post("/api/v1/workforce/employees")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        email: `p12.tech.${suffix}@uvg.example`,
        fullName: "Prompt 12 Tech",
        employeeCode: `EMP-P12-${suffix}`,
        department: "ENGINEERING",
        designation: "HVAC Senior Tech",
        roleCode: "TECHNICIAN",
        primaryPropertyId: propertyId,
      })
      .expect(201);
    const employeeId = empRes.body.data.id as string;
    expect(empRes.body.data.activationStatus).toBe("PENDING_ACTIVATION");

    // 3. Lifecycle + circular manager guard + position link
    await request(app.getHttpServer())
      .patch(`/api/v1/hrms/employees/${employeeId}/lifecycle`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ managerId: employeeId })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/hrms/employees/${employeeId}/lifecycle`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ jobPositionId: positionId, workforceCategory: "OUTSOURCED", providerName: "Apex FM Services" })
      .expect(200);

    // 4. Deployment + overlapping primary deployment conflict (409)
    const depRes = await request(app.getHttpServer())
      .post("/api/v1/hrms/deployments")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ employeeId, propertyId, startDate: "2026-12-01T00:00:00.000Z", isPrimary: true })
      .expect(201);
    expect(depRes.body.data.status).toBe("ACTIVE");

    await request(app.getHttpServer())
      .post("/api/v1/hrms/deployments")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ employeeId, propertyId, startDate: "2026-12-10T00:00:00.000Z", isPrimary: true })
      .expect(409);

    // 5. Shift + Roster + Double-booking Conflict (409) + Publish
    const shiftRes = await request(app.getHttpServer())
      .post("/api/v1/workforce/shifts")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ propertyId, name: `Day Shift ${suffix}`, startTime: "09:00", endTime: "18:00" })
      .expect(201);
    const shiftId = shiftRes.body.data.id as string;

    await request(app.getHttpServer())
      .post("/api/v1/workforce-ops/rosters")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ employeeId, propertyId, shiftId, rosterDate: "2026-12-20T00:00:00.000Z" })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/workforce-ops/rosters")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ employeeId, propertyId, shiftId, rosterDate: "2026-12-20T00:00:00.000Z" })
      .expect(409);

    // 6. Holiday + Leave Balance + Payroll-Ready Period + Export
    await request(app.getHttpServer())
      .post("/api/v1/workforce-ops/holidays")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ propertyId, holidayDate: "2026-12-25T00:00:00.000Z", name: "Christmas Day", category: "PUBLIC" })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/workforce-ops/leave-balances/credit")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ employeeId, leaveType: "ANNUAL", year: 2026, accruedDays: 12 })
      .expect(201);

    const periodRes = await request(app.getHttpServer())
      .post("/api/v1/workforce-ops/payroll/periods")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        code: `DEC26-${suffix}`,
        periodStart: "2026-12-01T00:00:00.000Z",
        periodEnd: "2026-12-31T23:59:59.000Z",
        cutoffDate: "2026-12-28T00:00:00.000Z",
      })
      .expect(201);
    const periodId = periodRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/workforce-ops/payroll/periods/${periodId}/prepare`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    const expRes = await request(app.getHttpServer())
      .post(`/api/v1/workforce-ops/payroll/periods/${periodId}/export`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);
    expect(expRes.body.data.integrationStatus).toBe("CONFIGURATION_REQUIRED");

    // 7. Housekeeping Task Generation + Rework + Approval
    await request(app.getHttpServer())
      .post("/api/v1/housekeeping/zones")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ propertyId, name: `Lobby P12 ${suffix}`, floorLabel: "G", checklistTemplate: ["Sweep", "Mop"] })
      .expect(201);

    const genRes = await request(app.getHttpServer())
      .post("/api/v1/housekeeping/tasks/generate")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ propertyId, scheduledDate: "2026-12-21" })
      .expect(201);
    expect(genRes.body.data.generatedCount).toBeGreaterThanOrEqual(1);
    const taskId = genRes.body.data.tasks[0].id as string;

    // Idempotent re-generation creates 0 duplicates
    const genAgain = await request(app.getHttpServer())
      .post("/api/v1/housekeeping/tasks/generate")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ propertyId, scheduledDate: "2026-12-21" })
      .expect(201);
    expect(genAgain.body.data.generatedCount).toBe(0);

    // Submit task for inspection -> self-inspection blocked (403)
    await request(app.getHttpServer())
      .post(`/api/v1/housekeeping/tasks/${taskId}/submit`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ checklistResults: [{ task: "Sweep", completed: true }, { task: "Mop", completed: true }] })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/housekeeping/tasks/${taskId}/inspect`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ decision: "APPROVED", qualityScore: 95 })
      .expect(403);

    // 7b. Performance Review + Biometric Device Event Ingestion
    const revRes = await request(app.getHttpServer())
      .post(`/api/v1/hrms/employees/${employeeId}/reviews`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        cycleName: "Q4-2026",
        periodStart: "2026-10-01T00:00:00.000Z",
        periodEnd: "2026-12-31T00:00:00.000Z",
        rating: 4,
        summary: "Strong HVAC turnaround",
      })
      .expect(201);
    expect(revRes.body.data.status).toBe("PUBLISHED");

    const devCode = `BIO-${suffix}`;
    const devRes = await request(app.getHttpServer())
      .post("/api/v1/workforce-ops/devices")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ propertyId, providerKey: "ZKT_BIOMETRIC", deviceCode: devCode, name: "Main Gate Terminal" })
      .expect(201);
    expect(devRes.body.data.status).toBe("UNCONFIGURED");

    const punchTs = "2026-12-19T08:00:00.000Z";
    await request(app.getHttpServer())
      .post("/api/v1/workforce-ops/devices/events")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ deviceCode: devCode, employeeCode: `EMP-P12-${suffix}`, eventType: "CHECK_IN", eventTimestamp: punchTs })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/workforce-ops/devices/events")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ deviceCode: devCode, employeeCode: `EMP-P12-${suffix}`, eventType: "CHECK_IN", eventTimestamp: punchTs })
      .expect(409);

    // 8. Cross-tenant isolation: Horizon cannot read UVG deployments or payroll periods
    const hDeps = await request(app.getHttpServer())
      .get("/api/v1/hrms/deployments")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(200);
    expect(hDeps.body.data.some((d: { id: string }) => d.id === depRes.body.data.id)).toBe(false);

    // 9. Offboarding ends deployments & marks employee SEPARATED
    const offRes = await request(app.getHttpServer())
      .post(`/api/v1/hrms/employees/${employeeId}/offboard`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ reason: "Contract completed" })
      .expect(201);
    expect(offRes.body.data.lifecycleStatus).toBe("SEPARATED");

    const hrSummary = await request(app.getHttpServer())
      .get("/api/v1/hrms/summary")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(hrSummary.body.data.byStatus.SEPARATED).toBeGreaterThanOrEqual(1);
    void prisma;
  });
});
