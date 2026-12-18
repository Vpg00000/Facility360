import crypto from "crypto";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Master Prompt 09 - Helpdesk, SLA, KB, CSAT & Support (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token = "";
  let tenantId = "";
  let propertyId = "";
  let userId = "";

  const runId = crypto.randomBytes(3).toString("hex").toUpperCase();
  const createdTicketIds: string[] = [];
  let categoryId = "";
  let subcategoryId = "";
  let catalogueItemId = "";
  let teamId = "";
  let slaPolicyId = "";
  let automationRuleId = "";
  let kbCategoryId = "";
  let kbArticleId = "";
  let csatSurveyId = "";
  let workOrderId = "";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);

    const login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "pm@uvg.example", password: "Facility360@Demo!" })
      .expect(200);
    token = login.body.data.accessToken;
    tenantId = login.body.data.tenantId ?? login.body.data.organisations[0].id;
    userId = login.body.data.user.id;

    const properties = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    propertyId = (properties.body.data as Array<{ id: string }>)[0].id;
  });

  afterAll(async () => {
    await prisma.withPlatform(async (tx) => {
      if (createdTicketIds.length) {
        await tx.ticket.deleteMany({ where: { id: { in: createdTicketIds }, tenantId } });
      }
      if (workOrderId) {
        await tx.workOrder.deleteMany({ where: { id: workOrderId, tenantId } });
      }
      if (automationRuleId) {
        await tx.automationRule.deleteMany({ where: { id: automationRuleId, tenantId } });
      }
      if (catalogueItemId) {
        await tx.serviceCatalogueItem.deleteMany({ where: { id: catalogueItemId, tenantId } });
      }
      if (subcategoryId) {
        await tx.ticketSubcategory.deleteMany({ where: { id: subcategoryId, tenantId } });
      }
      if (categoryId) {
        await tx.ticketCategory.deleteMany({ where: { id: categoryId, tenantId } });
      }
      if (teamId) {
        await tx.supportTeam.deleteMany({ where: { id: teamId, tenantId } });
      }
      if (slaPolicyId) {
        await tx.slaPolicy.deleteMany({ where: { id: slaPolicyId, tenantId } });
      }
      if (kbArticleId) {
        await tx.knowledgeArticle.deleteMany({ where: { id: kbArticleId, tenantId } });
      }
      if (kbCategoryId) {
        await tx.knowledgeCategory.deleteMany({ where: { id: kbCategoryId, tenantId } });
      }
      if (csatSurveyId) {
        await tx.csatSurvey.deleteMany({ where: { id: csatSurveyId, tenantId } });
      }
    });
    await app.close();
  });

  it("configures categories, subcategories, SLA policy, support team, catalogue, and automation rule", async () => {
    const sla = await request(app.getHttpServer())
      .post("/api/v1/tickets/sla-policies")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        name: `SLA P9 ${runId}`,
        code: `SLA_${runId}`,
        firstResponseTargetMinutes: 30,
        resolutionTargetMinutes: 480,
        applicablePriorities: ["HIGH"],
      })
      .expect(201);
    slaPolicyId = sla.body.data.id;

    const cat = await request(app.getHttpServer())
      .post("/api/v1/tickets/categories")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ code: `CAT_${runId}`, name: `Category ${runId}` })
      .expect(201);
    categoryId = cat.body.data.id;

    const sub = await request(app.getHttpServer())
      .post("/api/v1/tickets/subcategories")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ categoryId, code: `SUB_${runId}`, name: `Subcategory ${runId}` })
      .expect(201);
    subcategoryId = sub.body.data.id;

    const team = await request(app.getHttpServer())
      .post("/api/v1/tickets/teams")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        name: `Team ${runId}`,
        code: `TM_${runId}`,
        type: "TECHNICAL",
        assignmentMode: "ROUND_ROBIN",
      })
      .expect(201);
    teamId = team.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/tickets/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ userId, role: "AGENT", maxConcurrentTickets: 25 })
      .expect(201);

    const item = await request(app.getHttpServer())
      .post("/api/v1/tickets/catalogue")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        categoryId,
        subcategoryId,
        code: `SVC_${runId}`,
        name: `AC Service ${runId}`,
        defaultPriority: "HIGH",
        defaultSlaPolicyId: slaPolicyId,
        assignmentTeamId: teamId,
      })
      .expect(201);
    catalogueItemId = item.body.data.id;

    const rule = await request(app.getHttpServer())
      .post("/api/v1/tickets/automation-rules")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        name: `Auto Tag ${runId}`,
        trigger: "TICKET_CREATED",
        conditionsJson: { priority: "HIGH" },
        actionsJson: { addTag: "AUTO_HIGH" },
        priority: 1,
      })
      .expect(201);
    automationRuleId = rule.body.data.id;
  });

  it("creates ticket from catalogue with SLA tracking, auto-routing, pause/resume, WO conversion, and CSAT", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/tickets")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        propertyId,
        catalogueItemId,
        title: `Prompt09 Ticket ${runId}`,
        description: "Prompt 09 full helpdesk runtime verification.",
        type: "SERVICE_REQUEST",
        channel: "WEB_PORTAL",
      })
      .expect(201);

    const ticketId = created.body.data.id;
    createdTicketIds.push(ticketId);
    expect(created.body.data.ticketNumber).toMatch(/^TKT-\d{8}-[A-F0-9]{6}$/);
    expect(created.body.data.status).toBe("ASSIGNED");
    expect(created.body.data.assignedAgentId).toBe(userId);
    expect(created.body.data.slaPolicyId).toBe(slaPolicyId);
    expect(created.body.data.tags).toContain("AUTO_HIGH");

    await request(app.getHttpServer())
      .patch(`/api/v1/tickets/${ticketId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ status: "IN_PROGRESS", reason: "Started work" })
      .expect(200);

    const paused = await request(app.getHttpServer())
      .patch(`/api/v1/tickets/${ticketId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ status: "WAITING_FOR_REQUESTER", reason: "Need unit access" })
      .expect(200);
    expect(paused.body.data.slaStatus).toBe("PAUSED");

    const resumed = await request(app.getHttpServer())
      .patch(`/api/v1/tickets/${ticketId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ status: "IN_PROGRESS", reason: "Access confirmed" })
      .expect(200);
    expect(resumed.body.data.slaStatus).toBe("ON_TRACK");

    const woRes = await request(app.getHttpServer())
      .post(`/api/v1/tickets/${ticketId}/convert-work-order`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ type: "CORRECTIVE" })
      .expect(201);
    workOrderId = woRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/tickets/${ticketId}/messages`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ body: "Technician dispatched.", isInternal: false })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/tickets/${ticketId}/messages`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ body: "Internal triage note.", isInternal: true })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/tickets/${ticketId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ status: "RESOLVED", resolutionSummary: "Completed AC servicing" })
      .expect(200);

    const survey = await request(app.getHttpServer())
      .post("/api/v1/tickets/csat/surveys")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        name: `CSAT ${runId}`,
        questionsJson: { q1: "Overall satisfaction?" },
        triggerConditionsJson: { onStatus: "RESOLVED" },
      })
      .expect(201);
    csatSurveyId = survey.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/tickets/${ticketId}/csat`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        surveyId: csatSurveyId,
        overallRating: 5,
        responseQuality: 5,
        timeliness: 5,
        comments: "Fast and clean service",
      })
      .expect(201);

    const analytics = await request(app.getHttpServer())
      .get("/api/v1/tickets/analytics")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    expect(analytics.body.data.totalTickets).toBeGreaterThanOrEqual(1);
  });

  it("runs Knowledge Base workflow (DRAFT -> REVIEW -> PUBLISHED) and feedback", async () => {
    const kbCat = await request(app.getHttpServer())
      .post("/api/v1/tickets/kb/categories")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ code: `KBC_${runId}`, name: `KB Cat ${runId}` })
      .expect(201);
    kbCategoryId = kbCat.body.data.id;

    const art = await request(app.getHttpServer())
      .post("/api/v1/tickets/kb/articles")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        categoryId: kbCategoryId,
        title: `How to Reset Gate Pass ${runId}`,
        slug: `reset-gate-pass-${runId.toLowerCase()}`,
        summary: "Quick guide",
        body: "Open the Facility360 resident portal, go to Visitors, and click Regenerate QR to issue a fresh gate pass.",
      })
      .expect(201);
    kbArticleId = art.body.data.id;
    expect(art.body.data.status).toBe("DRAFT");

    await request(app.getHttpServer())
      .post(`/api/v1/tickets/kb/${kbArticleId}/submit-review`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(201);

    const pub = await request(app.getHttpServer())
      .post(`/api/v1/tickets/kb/${kbArticleId}/publish`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(201);
    expect(pub.body.data.status).toBe("PUBLISHED");

    await request(app.getHttpServer())
      .post(`/api/v1/tickets/kb/${kbArticleId}/feedback`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ articleId: kbArticleId, isHelpful: true, feedbackText: "Clear steps" })
      .expect(201);

    const fetched = await request(app.getHttpServer())
      .get(`/api/v1/tickets/kb/${kbArticleId}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    expect(fetched.body.data.helpfulCount).toBe(1);
    expect(fetched.body.data.viewCount).toBeGreaterThanOrEqual(1);
  });
});
