import crypto from "crypto";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Master Prompt 09 - Core Ticket Runtime (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token = "";
  let tenantId = "";
  let propertyId = "";
  let ticketId = "";
  const runId = crypto.randomBytes(3).toString("hex").toUpperCase();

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

    const properties = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    propertyId = (properties.body.data as Array<{ id: string }>)[0].id;
  });

  afterAll(async () => {
    if (ticketId) {
      await prisma.withPlatform((tx) =>
        tx.ticket.deleteMany({ where: { id: ticketId, tenantId } })
      );
    }
    await app.close();
  });

  it("creates, lists, transitions and messages a tenant ticket", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/tickets")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        propertyId,
        title: `Prompt09 Ticket ${runId}`,
        description: "Prompt 09 core ticket runtime verification.",
        type: "SERVICE_REQUEST",
        priority: "HIGH",
        channel: "WEB_PORTAL",
      })
      .expect(201);

    ticketId = created.body.data.id;
    expect(created.body.data.ticketNumber).toMatch(/^TKT-\d{8}-[A-F0-9]{6}$/);
    expect(created.body.data.status).toBe("SUBMITTED");

    await request(app.getHttpServer())
      .get(`/api/v1/tickets?propertyId=${propertyId}&status=SUBMITTED`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/tickets/${ticketId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ status: "OPEN", reason: "Triage completed" })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/tickets/${ticketId}/messages`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ body: "Public runtime response", isInternal: false })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/tickets/${ticketId}/messages`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ body: "Internal triage note", isInternal: true })
      .expect(201);

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/tickets/${ticketId}`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);

    expect(detail.body.data.status).toBe("OPEN");
    expect(detail.body.data.messages).toHaveLength(1);
    expect(detail.body.data.internalNotes).toHaveLength(1);
  });
});
