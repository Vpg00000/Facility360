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

describe("Phase 15 — Complete Community Management, Events, Polls, Amenities, Groups, Meetings & Alerts (e2e)", () => {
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

  it("verifies community profiles, announcement acks, poll results privacy, amenity maintenance closure & QR check-in, groups, meetings, lost-found, directory, calendar, alerts & cross-tenant isolation", async () => {
    const owner = await loginSeedUser(app, "owner@uvg.example", "Facility360@Demo!");
    const horizon = await loginSeedUser(app, "owner@horizon.example", "Facility360@Demo!");
    const suffix = Date.now().toString().slice(-6);

    const propsRes = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    const propertyId = propsRes.body.data[0].id as string;

    // 1. Community Profile & Dashboard
    const profRes = await request(app.getHttpServer())
      .post("/api/v1/community/profiles")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        code: `COMM-${suffix}`,
        name: `Emerald Enclave ${suffix}`,
        communityType: "RESIDENTIAL_SOCIETY",
      })
      .expect(201);
    expect(profRes.body.data.code).toBe(`COMM-${suffix}`);

    // 2. Announcement & Acknowledgement
    const noticeRes = await request(app.getHttpServer())
      .post("/api/v1/community/notices")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        title: `Water Tank Cleaning ${suffix}`,
        body: "Overhead tanks will be cleaned on Sunday 10am-1pm.",
        category: "MAINTENANCE",
      })
      .expect(201);
    const noticeId = noticeRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/community/notices/${noticeId}/acknowledge`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ responseNote: "Noted" })
      .expect(201);

    const ackStats = await request(app.getHttpServer())
      .get(`/api/v1/community/notices/${noticeId}/acknowledgements`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(ackStats.body.data.acknowledgedCount).toBe(1);

    // 3. Poll & Results (without leaking voter identities)
    const pollRes = await request(app.getHttpServer())
      .post("/api/v1/community/polls")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        question: `Preferred yoga slot ${suffix}?`,
        options: ["6:00 AM", "7:00 AM"],
        closesAt: new Date(Date.now() + 86400000).toISOString(),
      })
      .expect(201);
    const pollId = pollRes.body.data.id as string;
    const optId = pollRes.body.data.options[0].id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/community/polls/${pollId}/vote`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ optionId: optId })
      .expect(201);

    const resultsRes = await request(app.getHttpServer())
      .get(`/api/v1/community/polls/${pollId}/results`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(resultsRes.body.data.totalVotes).toBe(1);
    expect(resultsRes.body.data.options[0].userId).toBeUndefined();

    // 4. Amenity Booking, QR Check-In & Maintenance Closure
    const amRes = await request(app.getHttpServer())
      .post("/api/v1/amenities")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        name: `Clubhouse Court ${suffix}`,
        category: "SPORTS_COURT",
        capacity: 4,
        feePerSlotInr: 0,
        requiresApproval: false,
      })
      .expect(201);
    const amenityId = amRes.body.data.id as string;

    const slotStart = new Date(Date.now() + 2 * 3600000);
    const slotEnd = new Date(Date.now() + 3 * 3600000);
    const bkRes = await request(app.getHttpServer())
      .post("/api/v1/amenities/book")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        amenityId,
        startsAt: slotStart.toISOString(),
        endsAt: slotEnd.toISOString(),
        purpose: "Badminton match",
      })
      .expect(201);
    const qrToken = bkRes.body.data.qrToken as string;

    await request(app.getHttpServer())
      .post(`/api/v1/amenities/bookings/check-in/${qrToken}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    // Duplicate check-in must fail
    await request(app.getHttpServer())
      .post(`/api/v1/amenities/bookings/check-in/${qrToken}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(400);

    // Set UNDER_MAINTENANCE -> new booking must fail
    await request(app.getHttpServer())
      .patch(`/api/v1/amenities/${amenityId}/status`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ operationalStatus: "UNDER_MAINTENANCE", maintenanceReason: "Floor resurfacing" })
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/v1/amenities/book")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        amenityId,
        startsAt: new Date(Date.now() + 5 * 3600000).toISOString(),
        endsAt: new Date(Date.now() + 6 * 3600000).toISOString(),
      })
      .expect(400);

    // 5. Groups, Meetings, Lost & Found, Directory, Calendar & Alerts
    const grpRes = await request(app.getHttpServer())
      .post("/api/v1/community/groups")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ propertyId, name: `Runners Club ${suffix}`, category: "FITNESS" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/community/groups/${grpRes.body.data.id}/join`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    const mtgRes = await request(app.getHttpServer())
      .post("/api/v1/community/meetings")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        title: `Monthly RWA Review ${suffix}`,
        venue: "Community Hall",
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/community/meetings/${mtgRes.body.data.id}/minutes`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ minutesText: "Approved solar lighting upgrade." })
      .expect(200);

    const lfRes = await request(app.getHttpServer())
      .post("/api/v1/community/lost-found")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        reportType: "FOUND",
        category: "KEYS",
        title: `Car Key Fob ${suffix}`,
        description: "Found near Tower A lobby",
        location: "Tower A Lobby",
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/community/lost-found/${lfRes.body.data.id}/claim`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    const alertRes = await request(app.getHttpServer())
      .post("/api/v1/community/alerts")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId,
        alertType: "POWER_OUTAGE",
        severity: "WARNING",
        title: `DG Switchover ${suffix}`,
        message: "Scheduled transformer inspection for 15 mins.",
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/community/alerts/${alertRes.body.data.id}/resolve`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(201);

    const calRes = await request(app.getHttpServer())
      .get("/api/v1/community/calendar")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(calRes.body.data.items.length).toBeGreaterThanOrEqual(1);

    const dashRes = await request(app.getHttpServer())
      .get("/api/v1/community/dashboard")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    expect(dashRes.body.data.groupsCount).toBeGreaterThanOrEqual(1);

    // 6. Cross-Tenant Isolation (Horizon cannot resolve UVG's alert)
    await request(app.getHttpServer())
      .post(`/api/v1/community/alerts/${alertRes.body.data.id}/resolve`)
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(404);
  });
});
