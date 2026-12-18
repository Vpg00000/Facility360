import crypto from "crypto";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Master Prompt 10 — CMMS: Work Orders, PM, Meters, Dispatch, Downtime (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const runId = crypto.randomBytes(3).toString("hex").toUpperCase();

  let pmToken = "";
  let pmTenant = "";
  let pmUserId = "";
  let techToken = "";
  let techUserId = "";
  let supervisorToken = "";
  let horizonToken = "";
  let apexId = "";

  const api = (method: "get" | "post" | "patch", path: string, token: string, tenant: string, body?: object) => {
    const r = request(app.getHttpServer())[method](`/api/v1${path}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenant);
    return body ? r.send(body) : r;
  };

  const login = async (email: string) => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: "Facility360@Demo!" })
      .expect(200);
    return res.body.data as { accessToken: string; user: { id: string }; tenantId?: string };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);

    const pm = await login("pm@uvg.example");
    pmToken = pm.accessToken;
    pmUserId = pm.user.id;
    pmTenant = pm.tenantId ?? "";
    const tech = await login("tech@uvg.example");
    techToken = tech.accessToken;
    techUserId = tech.user.id;
    const sup = await login("supervisor@uvg.example");
    supervisorToken = sup.accessToken;
    const horizon = await login("owner@horizon.example");
    horizonToken = horizon.accessToken;

    // Test isolation: prior runs leave ACTIVE dispatches on the shared demo
    // technician, tripping the capacity guard. Clear stale dispatches and
    // raise the cap so the suite is re-runnable.
    await prisma.withPlatform(async (tx) => {
      await tx.workOrderDispatch.updateMany({
        where: {
          technicianId: techUserId,
          status: { in: ["PENDING", "ASSIGNED", "ACCEPTED", "IN_PROGRESS", "ON_SITE", "REASSIGNED"] },
        },
        data: { status: "CANCELLED" },
      });
      await tx.technicianProfile.updateMany({
        where: { userId: techUserId },
        data: { maxConcurrentWorkOrders: 1000 },
      });
    });

    const props = await api("get", "/properties", pmToken, pmTenant).expect(200);
    apexId = (props.body.data as Array<{ code: string; id: string }>).find((p) => p.code === "UVG-APEX-BLR")!.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const createWo = async (title: string) => {
    const res = await api("post", "/work-orders", pmToken, pmTenant, {
      propertyId: apexId,
      title: `${title}-${runId}`,
      description: "Prompt 10 CMMS test work order.",
      type: "CORRECTIVE",
      priority: "MEDIUM",
    }).expect(201);
    return res.body.data as { id: string; woNumber: string; status: string };
  };

  // =========================================================================
  // WORK ORDER LIFECYCLE — checklist + verification
  // =========================================================================

  it("walks WO lifecycle: create → dispatch → checklist → verify → completed", async () => {
    const wo = await createWo("LIFECYCLE");
    expect(wo.status).toBe("DRAFT");
    expect(wo.woNumber).toMatch(/^WO-\d{4}-\d{6}$/);

    // Technician profile + team + dispatch
    const teamRes = await api("post", "/work-orders/teams", pmToken, pmTenant, {
      name: `HVAC Crew ${runId}`,
      code: `HVAC-${runId}`,
      type: "HVAC",
      skillTags: ["refrigeration"],
    }).expect(201);
    const teamId = teamRes.body.data.id as string;

    const techProfileRes = await api("post", "/work-orders/technicians", pmToken, pmTenant, {
      userId: techUserId,
      tradeDiscipline: "HVAC",
      skillLevel: "SENIOR_TECHNICIAN",
      skillTags: ["refrigeration", "electrical"],
      assignedTeamId: teamId,
      maxConcurrentWorkOrders: 3,
    });
    // 409 is acceptable on re-runs — the technician profile is unique per user
    expect([200, 201, 409]).toContain(techProfileRes.status);

    const dispatchRes = await api("post", "/work-orders/dispatch", pmToken, pmTenant, {
      workOrderId: wo.id,
      technicianId: techUserId,
      teamId,
      assignedById: pmUserId,
    }).expect(201);
    const dispatchId = dispatchRes.body.data.id as string;

    const woAfterDispatch = await api("get", `/work-orders/${wo.id}`, pmToken, pmTenant).expect(200);
    expect(woAfterDispatch.body.data.status).toBe("ASSIGNED");

    // Technician accepts dispatch
    await api("patch", `/work-orders/dispatch/${dispatchId}/respond`, techToken, pmTenant, {
      action: "ACCEPT",
    }).expect(200);

    // Technician starts work
    await api("patch", `/work-orders/${wo.id}`, techToken, pmTenant, { status: "IN_PROGRESS" }).expect(200);

    // Submit checklist — auto moves to COMPLETION_SUBMITTED when all done
    await api("post", "/work-orders/checklist/submit", techToken, pmTenant, {
      workOrderId: wo.id,
      items: [
        { step: "Isolate power", done: true },
        { step: "Replace filter", done: true },
        { step: "Test airflow", done: true },
      ],
      submittedById: techUserId,
    }).expect(201);

    const woMid = await api("get", `/work-orders/${wo.id}`, pmToken, pmTenant).expect(200);
    expect(["COMPLETION_SUBMITTED", "IN_PROGRESS"]).toContain(woMid.body.data.status);

    // Supervisor advances to verification and approves
    await api("patch", `/work-orders/${wo.id}`, supervisorToken, pmTenant, {
      status: "PENDING_VERIFICATION",
      completionNotes: "Filter replaced; airflow verified.",
    }).expect(200);

    await api("post", "/work-orders/verify", supervisorToken, pmTenant, {
      workOrderId: wo.id,
      status: "APPROVED",
      checklistCompleted: true,
      measurementsVerified: true,
      evidenceReviewed: true,
      safetyCompliance: true,
    }).expect(201);

    const woDone = await api("get", `/work-orders/${wo.id}`, pmToken, pmTenant).expect(200);
    expect(woDone.body.data.status).toBe("COMPLETED");
    expect(woDone.body.data.verification?.status).toBe("APPROVED");
    expect(woDone.body.data.checklist?.allRequiredCompleted).toBe(true);
  });

  // =========================================================================
  // TEMPLATES — checklist, job plan (versioned), inspection template
  // =========================================================================

  it("creates checklist template, versioned job plan and inspection template", async () => {
    const cl = await api("post", "/work-orders/checklist-templates", pmToken, pmTenant, {
      name: `Pump Checklist ${runId}`,
      code: `PUMP-${runId}`,
      category: "PUMP",
      itemsJson: { items: ["Check seals", "Verify pressure"] },
    }).expect(201);
    expect(cl.body.data.code).toBe(`PUMP-${runId}`);

    const templates = await api("get", "/work-orders/checklist-templates?category=PUMP", pmToken, pmTenant).expect(200);
    expect((templates.body.data as unknown[]).length).toBeGreaterThanOrEqual(1);

    // Job plan v1 then v2 (same code → version bump, previous deactivated)
    const jpBody = {
      name: `Pump Service ${runId}`,
      code: `JP-${runId}`,
      category: "PUMP",
      applicableAssetTypes: ["PUMP", "MOTOR"],
      expectedDurationMinutes: 90,
      requiredSkills: ["mechanical"],
      taskSequenceJson: { steps: ["Isolate", "Service", "Test"] },
      requiredApproval: false,
    };
    const jp1 = await api("post", "/work-orders/job-plans", pmToken, pmTenant, jpBody).expect(201);
    expect(jp1.body.data.version).toBe(1);
    const jp2 = await api("post", "/work-orders/job-plans", pmToken, pmTenant, {
      ...jpBody,
      expectedDurationMinutes: 120,
    }).expect(201);
    expect(jp2.body.data.version).toBe(2);
    expect(jp2.body.data.previousVersionId).toBe(jp1.body.data.id);

    const jobPlans = await api("get", "/work-orders/job-plans", pmToken, pmTenant).expect(200);
    expect((jobPlans.body.data as Array<{ code: string }>).some((p) => p.code === `JP-${runId}`)).toBe(true);

    const it1 = await api("post", "/work-orders/inspection-templates", pmToken, pmTenant, {
      name: `Fire Inspection ${runId}`,
      code: `FI-${runId}`,
      category: "FIRE_SAFETY",
      itemsJson: { items: ["Alarm test", "Extinguisher check"] },
    }).expect(201);
    expect(it1.body.data.code).toBe(`FI-${runId}`);

    const inspTemplates = await api("get", "/work-orders/inspection-templates", pmToken, pmTenant).expect(200);
    expect((inspTemplates.body.data as unknown[]).length).toBeGreaterThanOrEqual(1);
  });

  // =========================================================================
  // PM PLAN → OCCURRENCES (idempotent) → WORK ORDER (idempotent)
  // =========================================================================

  it("generates PM occurrences idempotently and converts to work orders once", async () => {
    const planRes = await api("post", "/work-orders/pm/plans", pmToken, pmTenant, {
      propertyId: apexId,
      name: `Monthly AHU Service ${runId}`,
      code: `PM-${runId}`,
      category: "HVAC",
      frequency: "MONTHLY",
      priority: "NORMAL",
      startDate: new Date(Date.now() - 40 * 86400000).toISOString(),
      estimatedDurationMinutes: 60,
    }).expect(201);
    const planId = planRes.body.data.id as string;

    const from = new Date(Date.now() - 45 * 86400000).toISOString();
    const to = new Date(Date.now() + 5 * 86400000).toISOString();

    const gen1 = await api("post", "/work-orders/pm/occurrences/generate", pmToken, pmTenant, {
      planId, fromDate: from, toDate: to,
    }).expect(201);
    const count1 = (gen1.body.data as { generatedCount?: number; generated?: number; occurrences?: unknown[] }).generatedCount
      ?? (gen1.body.data as { generated?: number }).generated
      ?? (gen1.body.data as unknown[]).length;
    expect(count1).toBeGreaterThanOrEqual(1);

    // Idempotent: second run must not duplicate occurrences
    const gen2 = await api("post", "/work-orders/pm/occurrences/generate", pmToken, pmTenant, {
      planId, fromDate: from, toDate: to,
    }).expect(201);
    const count2 = (gen2.body.data as { generated?: number }).generated ?? 0;
    expect(count2).toBe(0);

    const occList = await api("get", `/work-orders/pm/occurrences?planId=${planId}`, pmToken, pmTenant).expect(200);
    const occurrences = occList.body.data as Array<{ id: string; status: string; generatedWorkOrderId: string | null }>;
    expect(occurrences.length).toBeGreaterThanOrEqual(1);
    const pending = occurrences.find((o) => o.status === "PENDING") ?? occurrences[0];

    // Generate WO from occurrence — idempotent
    const woGen1 = await api("post", `/work-orders/pm/occurrences/${pending.id}/generate-wo`, pmToken, pmTenant, {}).expect(201);
    const woId1 = (woGen1.body.data as { workOrder?: { id?: string } }).workOrder?.id;
    expect(woId1).toBeTruthy();

    const woGen2 = await api("post", `/work-orders/pm/occurrences/${pending.id}/generate-wo`, pmToken, pmTenant, {}).expect(201);
    const woId2 = (woGen2.body.data as { workOrder?: { id?: string } }).workOrder?.id;
    expect(woId2).toBe(woId1);

    const plans = await api("get", `/work-orders/pm/plans?propertyId=${apexId}`, pmToken, pmTenant).expect(200);
    expect((plans.body.data as Array<{ code: string }>).some((p) => p.code === `PM-${runId}`)).toBe(true);
  });

  // =========================================================================
  // METER-BASED MAINTENANCE — threshold triggers predictive WO once
  // =========================================================================

  it("creates meter, submits readings, and triggers one predictive work order", async () => {
    const meterRes = await api("post", "/work-orders/meters", pmToken, pmTenant, {
      propertyId: apexId,
      name: `Chiller Runtime ${runId}`,
      code: `MTR-${runId}`,
      meterType: "RUNNING_HOURS",
      unitOfMeasurement: "hrs",
      currentReading: 100,
      nextServiceThreshold: 500,
    }).expect(201);
    const meterId = meterRes.body.data.id as string;

    await api("post", "/work-orders/meters/readings", techToken, pmTenant, {
      meterId,
      readingValue: 600,
      readingAt: new Date().toISOString(),
      source: "MANUAL",
    }).expect(201);

    // Second crossing within lookback must not create another WO
    await api("post", "/work-orders/meters/readings", techToken, pmTenant, {
      meterId,
      readingValue: 620,
      readingAt: new Date().toISOString(),
      source: "MANUAL",
    }).expect(201);

    const meters = await api("get", `/work-orders/meters?propertyId=${apexId}`, pmToken, pmTenant).expect(200);
    const meter = (meters.body.data as Array<{ id: string; currentReading: string }>).find((m) => m.id === meterId);
    expect(Number(meter?.currentReading)).toBe(620);

    const readings = await api("get", `/work-orders/meters/${meterId}/readings`, pmToken, pmTenant).expect(200);
    expect((readings.body.data as unknown[]).length).toBe(2);

    const wos = await api("get", `/work-orders?propertyId=${apexId}&type=PREDICTIVE`, pmToken, pmTenant).expect(200);
    const predictive = (wos.body.data?.items ?? wos.body.data) as Array<{ title: string }>;
    expect(predictive.filter((w) => w.title.includes(runId))).toHaveLength(1);
  });

  // =========================================================================
  // MATERIALS / LABOUR / COST REFERENCE / SAFETY PERMIT
  // =========================================================================

  it("records materials, labour, cost reference and safety permit", async () => {
    const wo = await createWo("PARTS");

    const mat = await api("post", `/work-orders/${wo.id}/materials`, techToken, pmTenant, {
      itemName: `Compressor Relay ${runId}`,
      itemCode: `REL-${runId}`,
      category: "ELECTRICAL",
      quantityRequired: 2,
      unitOfMeasurement: "pcs",
      unitCostInr: 450,
      requestedById: techUserId,
    }).expect(201);
    const materialId = mat.body.data.id as string;
    expect(mat.body.data.status).toBe("REQUESTED");

    await api("patch", `/work-orders/materials/${materialId}/approve`, pmToken, pmTenant, {
      quantityApproved: 2,
    }).expect(200);

    await api("post", `/work-orders/${wo.id}/labour`, techToken, pmTenant, {
      technicianId: techUserId,
      role: "Technician",
      startTime: new Date(Date.now() - 3600000).toISOString(),
      endTime: new Date().toISOString(),
      costRateInrPerHour: 500,
    }).expect(201);

    const cost = await api("post", "/work-orders/cost-references", pmToken, pmTenant, {
      workOrderId: wo.id,
      labourCostInr: 500,
      materialCostInr: 900,
      vendorCostInr: 0,
      budgetReference: `BUD-${runId}`,
    }).expect(201);
    expect(Number(cost.body.data.totalCostInr)).toBe(1400);

    const permit = await api("post", "/work-orders/safety-permits", pmToken, pmTenant, {
      propertyId: apexId,
      workOrderId: wo.id,
      permitType: "ELECTRICAL",
      permitNumber: `EP-${runId}`,
      title: `Electrical isolation permit ${runId}`,
      requiredQualifications: ["Electrician license"],
      isolationRequirements: "Lockout main panel LP-1",
      requestedById: pmUserId,
    }).expect(201);
    expect(permit.body.data.status).toBe("DRAFT");

    await api("patch", `/work-orders/safety-permits/${permit.body.data.id}/approve`, pmToken, pmTenant, {}).expect(200);

    const permits = await api("get", `/work-orders/safety-permits?propertyId=${apexId}`, pmToken, pmTenant).expect(200);
    expect((permits.body.data as Array<{ permitNumber: string }>).some((p) => p.permitNumber === `EP-${runId}`)).toBe(true);
  });

  // =========================================================================
  // BREAKDOWN / DOWNTIME / FAILURE ANALYSIS
  // =========================================================================

  it("records breakdown, downtime, failure analysis and resolves", async () => {
    // Need an asset — fetch any asset on the property
    const assets = await api("get", `/assets?propertyId=${apexId}`, pmToken, pmTenant).expect(200);
    const assetList = (assets.body.data?.items ?? assets.body.data) as Array<{ id: string }>;
    let assetId = assetList[0]?.id;
    if (!assetId) {
      const created = await api("post", "/assets", pmToken, pmTenant, {
        propertyId: apexId,
        name: `Test Pump ${runId}`,
        category: "PUMP",
      });
      assetId = (created.body.data?.id ?? created.body.id) as string;
    }
    expect(assetId).toBeTruthy();

    const breakdown = await api("post", "/work-orders/breakdowns", pmToken, pmTenant, {
      propertyId: apexId,
      assetId,
      category: "MECHANICAL",
      symptoms: "Pump motor overheating and tripping thermal overload",
      operationalImpact: "Fire pump unavailable for 2 hours",
      downtimeStartAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    }).expect(201);
    const breakdownId = breakdown.body.data.id as string;

    const dt = await api("post", "/work-orders/downtimes", pmToken, pmTenant, {
      propertyId: apexId,
      assetId,
      breakdownId,
      category: "UNPLANNED",
      startAt: new Date(Date.now() - 2 * 3600000).toISOString(),
      affectedUnits: 1,
      serviceDisruption: "Fire suppression impaired",
    }).expect(201);
    expect(dt.body.data.id).toBeTruthy();

    await api("post", "/work-orders/failure-analysis", pmToken, pmTenant, {
      breakdownId,
      assetId,
      category: "MECHANICAL",
      failureCode: "BRG-WEAR",
      symptom: "Motor overheating",
      identifiedCause: "Bearing wear due to lack of lubrication",
      correctiveAction: "Replace bearings and relubricate",
      preventiveAction: "Add bearing inspection to monthly PM",
      followUpRequired: true,
      followUpDate: new Date(Date.now() + 30 * 86400000).toISOString(),
      analysisDate: new Date().toISOString(),
    }).expect(201);

    await api("patch", `/work-orders/breakdowns/${breakdownId}/resolve`, pmToken, pmTenant, {
      downtimeEndAt: new Date().toISOString(),
      resolutionReference: `WO-${runId}`,
    }).expect(200);

    const breakdowns = await api("get", `/work-orders/breakdowns?propertyId=${apexId}`, pmToken, pmTenant).expect(200);
    const b = (breakdowns.body.data as Array<{ id: string; totalDowntimeMinutes: number | null }>).find((x) => x.id === breakdownId);
    expect(b?.totalDowntimeMinutes).toBeGreaterThanOrEqual(110);

    const analyses = await api("get", `/work-orders/failure-analyses?breakdownId=${breakdownId}`, pmToken, pmTenant).expect(200);
    expect((analyses.body.data as unknown[]).length).toBe(1);

    const downtimes = await api("get", `/work-orders/downtimes?propertyId=${apexId}`, pmToken, pmTenant).expect(200);
    expect((downtimes.body.data as unknown[]).length).toBeGreaterThanOrEqual(1);
  });

  // =========================================================================
  // INSPECTION + DASHBOARD + ISOLATION
  // =========================================================================

  it("creates and completes an inspection linked to a template", async () => {
    const templates = await api("get", "/work-orders/inspection-templates", pmToken, pmTenant).expect(200);
    const template = (templates.body.data as Array<{ id: string }>)[0];
    expect(template).toBeTruthy();

    const insp = await api("post", "/work-orders/inspections", pmToken, pmTenant, {
      propertyId: apexId,
      templateId: template.id,
      inspectorId: pmUserId,
      inspectionType: "ROUTINE",
      scheduledAt: new Date().toISOString(),
    }).expect(201);
    const inspId = insp.body.data.id as string;

    await api("patch", `/work-orders/inspections/${inspId}/complete`, pmToken, pmTenant, {
      overallResult: "PASS",
      findingsJson: { notes: "All clear" },
    }).expect(200);

    const list = await api("get", `/work-orders/inspections?propertyId=${apexId}&status=COMPLETED`, pmToken, pmTenant).expect(200);
    expect((list.body.data as Array<{ id: string }>).some((i) => i.id === inspId)).toBe(true);
  });

  it("returns maintenance dashboard KPIs", async () => {
    const res = await api("get", `/work-orders/dashboard?propertyId=${apexId}`, pmToken, pmTenant).expect(200);
    const d = res.body.data;
    expect(d.workOrders).toBeDefined();
    expect(d.preventiveMaintenance).toBeDefined();
    expect(d.operations).toBeDefined();
    expect(d.meters).toBeDefined();
    expect(typeof d.workOrders.totalOpen).toBe("number");
    expect(typeof d.meters.tracked).toBe("number");
  });

  it("enforces tenant isolation on work order reads", async () => {
    const wo = await createWo("ISOLATION");
    await api("get", `/work-orders/${wo.id}`, horizonToken, "").expect((res) => {
      expect([403, 404]).toContain(res.status);
    });
    // Horizon tenant header omitted → guard rejects or scopes to own tenant
    const props = await api("get", "/properties", horizonToken, "").expect(200);
    const horizonProp = (props.body.data as Array<{ id: string }>)[0];
    const cross = await api("get", `/work-orders?propertyId=${horizonProp.id}`, horizonToken, "").expect(200);
    const items = (cross.body.data?.items ?? cross.body.data) as Array<{ id: string }>;
    expect(items.some((w) => w.id === wo.id)).toBe(false);
  });

  it("supports material issue/return, work schedule, and MTTR/MTBF reports", async () => {
    const wo = await createWo("MATERIALS_REPORTS");

    const matReq = await api("post", `/work-orders/${wo.id}/materials`, pmToken, pmTenant, {
      itemName: "HVAC Belt V-22",
      category: "SPARE_PART",
      quantityRequired: 2,
      unitOfMeasurement: "PCS",
      requestedById: pmUserId,
    }).expect(201);
    const matId = matReq.body.data.id as string;

    await api("patch", `/work-orders/materials/${matId}/approve`, pmToken, pmTenant, {
      quantityApproved: 2,
    }).expect(200);

    const issued = await api("post", `/work-orders/materials/${matId}/issue`, pmToken, pmTenant, {
      quantityIssued: 2,
    }).expect(201);
    expect(issued.body.data.status).toBe("ISSUED");

    const returned = await api("post", `/work-orders/materials/${matId}/return`, pmToken, pmTenant, {
      quantityReturned: 1,
    }).expect(201);
    expect(returned.body.data.status).toBe("RETURNED");

    const sch = await api("get", `/work-orders/schedule?propertyId=${apexId}`, pmToken, pmTenant).expect(200);
    expect(Array.isArray(sch.body.data)).toBe(true);

    const rep = await api("get", `/work-orders/reports?propertyId=${apexId}`, pmToken, pmTenant).expect(200);
    expect(rep.body.data.definitions).toBeDefined();
    expect(typeof rep.body.data.totalDowntimeMinutes).toBe("number");
  });
});
