import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Phase 3 Facility Operations, PM, Housekeeping, Workforce & Security (e2e)", () => {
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

  async function login(email: string) {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: "Facility360@Demo!" })
      .expect(200);
    return res.body.data as { accessToken: string; user: { id: string } };
  }

  async function getApexId(token: string) {
    const props = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    return props.body.data.find((p: { code: string }) => p.code === "UVG-APEX-BLR").id as string;
  }

  it("executes Complaint -> Work Order -> Technician Proof -> Supervisor Completion", async () => {
    const employee = await login("employee@uvg.example");
    const pm = await login("pm@uvg.example");
    const tech = await login("tech@uvg.example");
    const supervisor = await login("supervisor@uvg.example");
    const apexId = await getApexId(pm.accessToken);

    const cmp = await request(app.getHttpServer())
      .post("/api/v1/complaints")
      .set("Authorization", `Bearer ${employee.accessToken}`)
      .send({
        propertyId: apexId,
        title: "AC cooling issue in Suite 101",
        description: "Chiller airflow weak near Bay 2",
        priority: "HIGH",
      })
      .expect(201);
    const complaintId = cmp.body.data.id;

    const wo = await request(app.getHttpServer())
      .post("/api/v1/work-orders")
      .set("Authorization", `Bearer ${pm.accessToken}`)
      .send({
        propertyId: apexId,
        complaintId,
        assignedToId: tech.user.id,
        title: "Inspect Chiller Valve",
        description: "Check VAV actuator in Suite 101",
        priority: "HIGH",
      })
      .expect(201);
    const woId = wo.body.data.id;
    expect(wo.body.data.status).toBe("DRAFT");

    // Manager advances the WO through approval/planning/dispatch to ACCEPTED
    for (const status of [
      "SUBMITTED",
      "PENDING_APPROVAL",
      "APPROVED",
      "PLANNED",
      "READY_FOR_DISPATCH",
      "ASSIGNED",
      "ACCEPTED",
    ]) {
      await request(app.getHttpServer())
        .patch(`/api/v1/work-orders/${woId}`)
        .set("Authorization", `Bearer ${pm.accessToken}`)
        .send({ status })
        .expect(200);
    }

    await request(app.getHttpServer())
      .patch(`/api/v1/work-orders/${woId}`)
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .send({ status: "IN_PROGRESS" })
      .expect(200);

    // Technician cannot skip supervisor verification (invalid transition)
    await request(app.getHttpServer())
      .patch(`/api/v1/work-orders/${woId}`)
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .send({ status: "COMPLETED" })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/work-orders/${woId}`)
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .send({ status: "PENDING_VERIFICATION", labourMinutes: 60, materialCostInr: 450, completionNotes: "Replaced actuator and calibrated." })
      .expect(200);

    const verified = await request(app.getHttpServer())
      .post(`/api/v1/work-orders/verify`)
      .set("Authorization", `Bearer ${supervisor.accessToken}`)
      .send({ workOrderId: woId, status: "APPROVED", checklistCompleted: true, evidenceReviewed: true })
      .expect(201);
    expect(verified.body.data.status).toBe("APPROVED");
    const woAfter = await request(app.getHttpServer())
      .get(`/api/v1/work-orders/${woId}`)
      .set("Authorization", `Bearer ${pm.accessToken}`)
      .expect(200);
    expect(woAfter.body.data.status).toBe("COMPLETED");

    // Linked complaint auto-resolved
    const updatedCmp = await prisma.withPlatform((tx) =>
      tx.complaint.findUnique({ where: { id: complaintId } })
    );
    expect(updatedCmp?.status).toBe("RESOLVED");

    await prisma.withPlatform(async (tx) => {
      await tx.workOrder.delete({ where: { id: woId } });
      await tx.complaint.delete({ where: { id: complaintId } });
    });
  });

  it("auto-generates due Preventive Maintenance work orders & isolates Asset QR across tenants", async () => {
    const pm = await login("pm@uvg.example");
    const horizon = await login("owner@horizon.example");
    const apexId = await getApexId(pm.accessToken);

    const asset = await request(app.getHttpServer())
      .get("/api/v1/assets/qr/F360-AST-HVAC01")
      .set("Authorization", `Bearer ${pm.accessToken}`)
      .expect(200);
    expect(asset.body.data.name).toContain("Chiller");

    // Horizon cannot read UVG's asset QR
    await request(app.getHttpServer())
      .get("/api/v1/assets/qr/F360-AST-HVAC01")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(404);

    const pastDue = new Date(Date.now() - 3600000).toISOString();
    const sched = await request(app.getHttpServer())
      .post("/api/v1/work-orders/pm/schedules")
      .set("Authorization", `Bearer ${pm.accessToken}`)
      .send({
        propertyId: apexId,
        assetId: asset.body.data.id,
        title: "Test Weekly Chiller Check",
        frequency: "WEEKLY",
        nextDueAt: pastDue,
        checklistTemplate: ["Check gauge", "Inspect belt"],
      })
      .expect(201);

    const sweep = await request(app.getHttpServer())
      .post("/api/v1/work-orders/pm/generate-due")
      .set("Authorization", `Bearer ${pm.accessToken}`)
      .expect(201);
    expect(sweep.body.data.generatedCount).toBeGreaterThanOrEqual(1);

    const createdWoId = sweep.body.data.workOrders.find(
      (w: { pmScheduleId: string }) => w.pmScheduleId === sched.body.data.id
    ).id;

    await prisma.withPlatform(async (tx) => {
      await tx.workOrder.delete({ where: { id: createdWoId } });
      await tx.maintenanceSchedule.delete({ where: { id: sched.body.data.id } });
    });
  });

  it("handles Housekeeping checklist + Supervisor QA and Geofence Attendance Check-In", async () => {
    const hk = await login("hk@uvg.example");
    const supervisor = await login("supervisor@uvg.example");
    const tech = await login("tech@uvg.example");
    const apexId = await getApexId(supervisor.accessToken);

    const zones = await request(app.getHttpServer())
      .get(`/api/v1/housekeeping/zones?propertyId=${apexId}`)
      .set("Authorization", `Bearer ${hk.accessToken}`)
      .expect(200);
    const zoneId = zones.body.data[0].id;
    const template = (zones.body.data[0].checklistTemplateJson ?? zones.body.data[0].checklistTemplate ?? []) as string[];
    const checklistResults = template.length
      ? template.map((task) => ({ task, completed: true }))
      : [{ task: "Mop granite floor", completed: true }];

    const logRes = await request(app.getHttpServer())
      .post("/api/v1/housekeeping/logs")
      .set("Authorization", `Bearer ${hk.accessToken}`)
      .send({
        zoneId,
        checklistResults,
      })
      .expect(201);

    const verified = await request(app.getHttpServer())
      .patch(`/api/v1/housekeeping/logs/${logRes.body.data.id}/verify`)
      .set("Authorization", `Bearer ${supervisor.accessToken}`)
      .send({ qualityScore: 98, notes: "Spotless" })
      .expect(200);
    expect(verified.body.data.status).toBe("VERIFIED");
    expect(verified.body.data.qualityScore).toBe(98);

    const shifts = await request(app.getHttpServer())
      .get(`/api/v1/workforce/shifts?propertyId=${apexId}`)
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .expect(200);
    const shiftId = shifts.body.data[0].id;

    // Clear any stale open attendance for this technician (left by prior runs).
    await prisma.withPlatform(async (tx) => {
      const emp = await tx.employee.findFirst({ where: { userId: tech.user.id } });
      if (emp) {
        await tx.attendanceRecord.deleteMany({ where: { employeeId: emp.id, checkOutAt: null } });
      }
    });

    // Inside Bellandur geofence -> CHECKED_IN
    const attIn = await request(app.getHttpServer())
      .post("/api/v1/workforce/attendance/check-in")
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .send({ propertyId: apexId, shiftId, geoLat: 12.9279, geoLng: 77.6762 })
      .expect(201);
    expect(attIn.body.data.withinGeofence).toBe(true);
    expect(attIn.body.data.status).toBe("CHECKED_IN");

    // Check out before the second check-in — open shifts are unique per employee.
    await request(app.getHttpServer())
      .post(`/api/v1/workforce/attendance/${attIn.body.data.id}/check-out`)
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .expect(201);

    // Outside geofence -> FLAGGED
    const attOutFence = await request(app.getHttpServer())
      .post("/api/v1/workforce/attendance/check-in")
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .send({ propertyId: apexId, shiftId, geoLat: 19.076, geoLng: 72.8777 })
      .expect(201);
    expect(attOutFence.body.data.withinGeofence).toBe(false);
    expect(attOutFence.body.data.status).toBe("FLAGGED");

    await prisma.withPlatform(async (tx) => {
      await tx.housekeepingLog.delete({ where: { id: logRes.body.data.id } });
      await tx.attendanceRecord.deleteMany({
        where: { id: { in: [attIn.body.data.id, attOutFence.body.data.id] } },
      });
    });
  });

  it("handles Guard Patrol QR scan and SOS trigger -> acknowledge -> resolve", async () => {
    const guard = await login("guard@uvg.example");
    const owner = await login("owner@uvg.example");

    const scan = await request(app.getHttpServer())
      .post("/api/v1/operations-security/patrols/scan/F360-PTL-GATE1")
      .set("Authorization", `Bearer ${guard.accessToken}`)
      .send({ notes: "Gate secure" })
      .expect(201);
    expect(scan.body.data.checkpoint.name).toContain("Gate");

    const props = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${guard.accessToken}`)
      .expect(200);
    const emeraldId = props.body.data[0].id;

    const sos = await request(app.getHttpServer())
      .post("/api/v1/operations-security/sos")
      .set("Authorization", `Bearer ${guard.accessToken}`)
      .send({
        propertyId: emeraldId,
        locationLabel: "Basement Lift Lobby",
        message: "Smoke detector alarm triggered",
      })
      .expect(201);
    expect(sos.body.data.status).toBe("ACTIVE");

    const ack = await request(app.getHttpServer())
      .patch(`/api/v1/operations-security/sos/${sos.body.data.id}/status`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "ACKNOWLEDGED" })
      .expect(200);
    expect(ack.body.data.status).toBe("ACKNOWLEDGED");

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/operations-security/sos/${sos.body.data.id}/status`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "RESOLVED" })
      .expect(200);
    expect(res.body.data.status).toBe("RESOLVED");

    await prisma.withPlatform(async (tx) => {
      await tx.patrolLog.delete({ where: { id: scan.body.data.id } });
      await tx.sosEvent.delete({ where: { id: sos.body.data.id } });
    });
  });
});
