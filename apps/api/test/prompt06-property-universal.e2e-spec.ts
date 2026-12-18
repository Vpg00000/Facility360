import crypto from "crypto";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Master Prompt 06 - Universal Property Architecture (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token = "";
  let tenantId = "";
  let propertyId = "";

  const runId = crypto.randomBytes(3).toString("hex").toUpperCase();
  let customTypeId = "";
  let rootNodeId = "";
  let childNodeId = "";
  let spaceId = "";
  let draftId = "";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);

    const login = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: "owner@uvg.example", password: "Facility360@Demo!" })
      .expect(200);
    token = login.body.data.accessToken;
    tenantId = login.body.data.tenantId ?? login.body.data.organisations[0].id;

    const properties = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    propertyId = (properties.body.data as Array<{ id: string }>)[0].id;
  });

  afterAll(async () => {
    await prisma.withPlatform(async (tx) => {
      if (spaceId) await tx.propertySpace.deleteMany({ where: { id: spaceId, tenantId } });
      if (childNodeId) await tx.propertyStructureNode.deleteMany({ where: { id: childNodeId, tenantId } });
      if (rootNodeId) await tx.propertyStructureNode.deleteMany({ where: { id: rootNodeId, tenantId } });
      if (customTypeId) await tx.propertyTypeDefinition.deleteMany({ where: { id: customTypeId, tenantId } });
      if (draftId) await tx.propertyOnboardingDraft.deleteMany({ where: { id: draftId, tenantId } });
    });
    await app.close();
  });

  it("lists universal property types and registers a custom property type", async () => {
    const types = await request(app.getHttpServer())
      .get("/api/v1/properties/universal/types")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    expect(Array.isArray(types.body.data.propertyTypes)).toBe(true);

    const created = await request(app.getHttpServer())
      .post("/api/v1/properties/universal/types")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        code: `CUSTOM_${runId}`,
        name: `Custom Facility ${runId}`,
        category: "SPECIALISED",
        suggestedHierarchy: ["BUILDING", "FLOOR"],
      })
      .expect(201);
    customTypeId = created.body.data.id;
  });

  it("creates flexible hierarchy nodes, prevents circular moves, and creates universal spaces", async () => {
    const root = await request(app.getHttpServer())
      .post(`/api/v1/properties/universal/${propertyId}/structure`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        nodeType: "ZONE",
        code: `ZN-${runId}`,
        name: `Zone ${runId}`,
      })
      .expect(201);
    rootNodeId = root.body.data.id;

    const child = await request(app.getHttpServer())
      .post(`/api/v1/properties/universal/${propertyId}/structure`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        parentId: rootNodeId,
        nodeType: "BUILDING",
        code: `BLD-${runId}`,
        name: `Building ${runId}`,
      })
      .expect(201);
    childNodeId = child.body.data.id;

    // Circular move (moving root under its own child) must be rejected
    await request(app.getHttpServer())
      .post(`/api/v1/properties/universal/structure/${rootNodeId}/move`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ newParentId: childNodeId })
      .expect(400);

    const space = await request(app.getHttpServer())
      .post(`/api/v1/properties/universal/${propertyId}/spaces`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        structureNodeId: childNodeId,
        spaceCode: `SPC-${runId}`,
        name: `Control Lobby ${runId}`,
        spaceCategory: "COMMON_SHARED",
        spaceType: "LOBBY",
      })
      .expect(201);
    spaceId = space.body.data.id;

    await request(app.getHttpServer())
      .get(`/api/v1/properties/universal/${propertyId}/hierarchy`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
  });

  it("saves onboarding drafts, previews templates, and validates CSV dry-run import", async () => {
    const draft = await request(app.getHttpServer())
      .post("/api/v1/properties/universal/onboarding/drafts")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        stepIndex: 2,
        primaryTypeCode: "APARTMENT_COMPLEX",
        propertyName: `Draft Prop ${runId}`,
        propertyCode: `DRF-${runId}`,
        payloadJson: { city: "Bengaluru" },
        activateNow: false,
      })
      .expect(201);
    draftId = draft.body.data.id;

    const templates = await request(app.getHttpServer())
      .get("/api/v1/properties/universal/templates")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    expect(Array.isArray(templates.body.data)).toBe(true);

    const csvTpl = await request(app.getHttpServer())
      .get("/api/v1/properties/universal/import/template/STRUCTURES")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    expect(typeof csvTpl.body.data.csvTemplate).toBe("string");

    await request(app.getHttpServer())
      .post("/api/v1/properties/universal/import")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        importType: "STRUCTURES",
        propertyId,
        fileName: `test-${runId}.csv`,
        csvContent: csvTpl.body.data.csvTemplate,
        dryRun: true,
      })
      .expect(201);
  });
});
