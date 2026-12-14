import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";

describe("Phase 10 Central Notifications & Multi-Language Locale (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  async function login(email: string) {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: "Facility360@Demo!" })
      .expect(200);
    return res.body.data as { accessToken: string };
  }

  it("deduplicates notifications, honours channel opt-out preferences, tracks read state, persists locale, and isolates tenants", async () => {
    const owner = await login("owner@uvg.example");
    const horizon = await login("owner@horizon.example");

    const dedupeKey = `sla_warn_${Date.now()}`;
    const n1 = await request(app.getHttpServer())
      .post("/api/v1/notifications/send")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        channel: "IN_APP",
        category: "SLA",
        title: "SLA Warning on Chiller WO",
        body: "Chiller maintenance approaching SLA threshold.",
        dedupeKey,
      })
      .expect(201);
    expect(n1.body.data.deduplicated).toBe(false);
    const notifId = n1.body.data.notification.id as string;

    // Duplicate dedupeKey prevented cleanly
    const n2 = await request(app.getHttpServer())
      .post("/api/v1/notifications/send")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        channel: "IN_APP",
        category: "SLA",
        title: "SLA Warning on Chiller WO",
        body: "Duplicate attempt",
        dedupeKey,
      })
      .expect(201);
    expect(n2.body.data.deduplicated).toBe(true);

    // Channel opt-out enforcement (WhatsApp disabled)
    await request(app.getHttpServer())
      .put("/api/v1/notifications/preferences")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        inAppEnabled: true,
        emailEnabled: true,
        smsEnabled: false,
        whatsappEnabled: false,
        pushEnabled: true,
      })
      .expect(200);

    const waAttempt = await request(app.getHttpServer())
      .post("/api/v1/notifications/send")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        channel: "WHATSAPP",
        category: "EVENT",
        title: "Society Diwali Gala",
        body: "Should be skipped due to WhatsApp opt-out.",
      })
      .expect(201);
    expect(waAttempt.body.data.notification.deliveryStatus).toBe("SKIPPED_BY_PREFERENCE");

    // Mark read & read-all
    await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/v1/notifications/read-all")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    const listRes = await request(app.getHttpServer())
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(listRes.body.data.unreadCount).toBe(0);

    // Cross-tenant isolation: Horizon cannot read or mark UVG notifications
    await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(404);

    // Locale toggle & persistence
    const localeHi = await request(app.getHttpServer())
      .patch("/api/v1/notifications/locale")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ preferredLocale: "hi-IN" })
      .expect(200);
    expect(localeHi.body.data.preferredLocale).toBe("hi-IN");

    await request(app.getHttpServer())
      .patch("/api/v1/notifications/locale")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ preferredLocale: "en-IN" })
      .expect(200);
  });
});
