import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Phase 4 Office & Workplace Management (e2e)", () => {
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
    return res.body.data as { accessToken: string };
  }

  async function getApexId(token: string) {
    const props = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    return props.body.data.find((p: { code: string }) => p.code === "UVG-APEX-BLR").id as string;
  }

  it("prevents concurrent Hot-Desk and Meeting Room double-bookings and enforces room capacity", async () => {
    const emp = await login("employee@uvg.example");
    const officeAdmin = await login("officeadmin@uvg.example");
    const apexId = await getApexId(emp.accessToken);

    const desks = await request(app.getHttpServer())
      .get(`/api/v1/workplace/workstations?propertyId=${apexId}`)
      .set("Authorization", `Bearer ${emp.accessToken}`)
      .expect(200);
    const deskId = desks.body.data[0].id;

    const startsAt = new Date(Date.now() + 96 * 3600000).toISOString();
    const endsAt = new Date(Date.now() + 104 * 3600000).toISOString();

    // Concurrent hot-desk booking -> strictly 1 succeeds (201) + 1 conflict (409)
    const [d1, d2] = await Promise.all([
      request(app.getHttpServer())
        .post("/api/v1/workplace/workstations/book")
        .set("Authorization", `Bearer ${emp.accessToken}`)
        .send({ workstationId: deskId, startsAt, endsAt }),
      request(app.getHttpServer())
        .post("/api/v1/workplace/workstations/book")
        .set("Authorization", `Bearer ${officeAdmin.accessToken}`)
        .send({ workstationId: deskId, startsAt, endsAt }),
    ]);
    expect([d1.status, d2.status].sort()).toEqual([201, 409]);

    const rooms = await request(app.getHttpServer())
      .get(`/api/v1/workplace/meeting-rooms?propertyId=${apexId}`)
      .set("Authorization", `Bearer ${emp.accessToken}`)
      .expect(200);
    const room = rooms.body.data[0];

    // Exceeding capacity rejected with 400
    await request(app.getHttpServer())
      .post("/api/v1/workplace/meeting-rooms/book")
      .set("Authorization", `Bearer ${emp.accessToken}`)
      .send({
        meetingRoomId: room.id,
        title: "All Hands Overflow",
        startsAt,
        endsAt,
        attendeeCount: room.capacity + 10,
      })
      .expect(400);

    // Concurrent meeting room booking -> 201 + 409
    const [m1, m2] = await Promise.all([
      request(app.getHttpServer())
        .post("/api/v1/workplace/meeting-rooms/book")
        .set("Authorization", `Bearer ${emp.accessToken}`)
        .send({ meetingRoomId: room.id, title: "Arch Sync", startsAt, endsAt, attendeeCount: 4 }),
      request(app.getHttpServer())
        .post("/api/v1/workplace/meeting-rooms/book")
        .set("Authorization", `Bearer ${officeAdmin.accessToken}`)
        .send({ meetingRoomId: room.id, title: "Ops Sync", startsAt, endsAt, attendeeCount: 4 }),
    ]);
    expect([m1.status, m2.status].sort()).toEqual([201, 409]);

    const createdDeskId = d1.status === 201 ? d1.body.data.id : d2.body.data.id;
    const createdRoomId = m1.status === 201 ? m1.body.data.id : m2.body.data.id;

    await prisma.withPlatform(async (tx) => {
      await tx.workspaceBooking.delete({ where: { id: createdDeskId } });
      await tx.meetingBooking.delete({ where: { id: createdRoomId } });
    });
  });

  it("handles Parking, Pantry/IT Requests, Directory, Utilisation Analytics, and Cross-Tenant isolation", async () => {
    const emp = await login("employee@uvg.example");
    const officeAdmin = await login("officeadmin@uvg.example");
    const horizon = await login("owner@horizon.example");
    const apexId = await getApexId(emp.accessToken);

    const parking = await request(app.getHttpServer())
      .get(`/api/v1/workplace/parking?propertyId=${apexId}`)
      .set("Authorization", `Bearer ${emp.accessToken}`)
      .expect(200);
    const spaceId = parking.body.data[0].id;

    const pStarts = new Date(Date.now() + 120 * 3600000).toISOString();
    const pEnds = new Date(Date.now() + 128 * 3600000).toISOString();
    const parkRes = await request(app.getHttpServer())
      .post("/api/v1/workplace/parking/reserve")
      .set("Authorization", `Bearer ${emp.accessToken}`)
      .send({ parkingSpaceId: spaceId, startsAt: pStarts, endsAt: pEnds, vehicleNumber: "KA01MG2026" })
      .expect(201);

    const reqRes = await request(app.getHttpServer())
      .post("/api/v1/workplace/requests")
      .set("Authorization", `Bearer ${emp.accessToken}`)
      .send({
        propertyId: apexId,
        requestType: "PANTRY",
        title: "Coffee beans refill in Bay 1",
        description: "Espresso machine out of beans",
      })
      .expect(201);

    // Employee cannot fulfill (requires WORKPLACE_MANAGE)
    await request(app.getHttpServer())
      .patch(`/api/v1/workplace/requests/${reqRes.body.data.id}/status`)
      .set("Authorization", `Bearer ${emp.accessToken}`)
      .send({ status: "FULFILLED" })
      .expect(403);

    const fulfilled = await request(app.getHttpServer())
      .patch(`/api/v1/workplace/requests/${reqRes.body.data.id}/status`)
      .set("Authorization", `Bearer ${officeAdmin.accessToken}`)
      .send({ status: "FULFILLED" })
      .expect(200);
    expect(fulfilled.body.data.status).toBe("FULFILLED");

    const analytics = await request(app.getHttpServer())
      .get(`/api/v1/workplace/analytics?propertyId=${apexId}`)
      .set("Authorization", `Bearer ${officeAdmin.accessToken}`)
      .expect(200);
    expect(analytics.body.data.totalDesks).toBeGreaterThanOrEqual(3);

    const dir = await request(app.getHttpServer())
      .get(`/api/v1/workplace/directory?propertyId=${apexId}`)
      .set("Authorization", `Bearer ${emp.accessToken}`)
      .expect(200);
    expect(dir.body.data.length).toBeGreaterThanOrEqual(1);

    // Cross-tenant isolation: Horizon sees 0 UVG workstations
    const horizonDesks = await request(app.getHttpServer())
      .get("/api/v1/workplace/workstations")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(200);
    expect(horizonDesks.body.data.length).toBe(0);

    await prisma.withPlatform(async (tx) => {
      await tx.parkingReservation.delete({ where: { id: parkRes.body.data.id } });
      await tx.workplaceRequest.delete({ where: { id: reqRes.body.data.id } });
    });
  });
});
