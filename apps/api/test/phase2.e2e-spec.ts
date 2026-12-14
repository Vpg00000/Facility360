import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Phase 2 Property & Community Workflows + Concurrency & Isolation (e2e)", () => {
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

  async function getEmeraldPropertyId(token: string) {
    const props = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const emerald = props.body.data.find((p: { code: string }) => p.code === "UVG-EMERALD-MUM");
    return emerald.id as string;
  }

  it("executes Complaint workflow: OPEN -> IN_PROGRESS -> RESOLVED -> Resident CLOSED", async () => {
    const resident = await login("resident@uvg.example");
    const owner = await login("owner@uvg.example");
    const emeraldId = await getEmeraldPropertyId(resident.accessToken);

    const created = await request(app.getHttpServer())
      .post("/api/v1/complaints")
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .send({
        propertyId: emeraldId,
        title: "Water pressure low in A-501",
        description: "Master bathroom tap pressure dropped since morning",
        priority: "HIGH",
      })
      .expect(201);

    const cmpId = created.body.data.id;
    expect(created.body.data.status).toBe("OPEN");

    // Resident cannot operationally move ticket to IN_PROGRESS
    await request(app.getHttpServer())
      .patch(`/api/v1/complaints/${cmpId}/status`)
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .send({ status: "IN_PROGRESS" })
      .expect(403);

    // Org Owner moves IN_PROGRESS -> RESOLVED
    await request(app.getHttpServer())
      .patch(`/api/v1/complaints/${cmpId}/status`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "IN_PROGRESS" })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/complaints/${cmpId}/status`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "RESOLVED", resolutionNotes: "Replaced pressure valve" })
      .expect(200);

    // Resident confirms closure with rating
    const closed = await request(app.getHttpServer())
      .patch(`/api/v1/complaints/${cmpId}/status`)
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .send({ status: "CLOSED", rating: 5, feedback: "Quick fix" })
      .expect(200);

    expect(closed.body.data.status).toBe("CLOSED");
    expect(closed.body.data.rating).toBe(5);

    await prisma.withPlatform((tx) => tx.complaint.delete({ where: { id: cmpId } }));
  });

  it("executes Visitor QR invitation -> Guard verification -> Check-In -> Check-Out", async () => {
    const resident = await login("resident@uvg.example");
    const guard = await login("guard@uvg.example");
    const emeraldId = await getEmeraldPropertyId(resident.accessToken);

    const invite = await request(app.getHttpServer())
      .post("/api/v1/visitors")
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .send({
        propertyId: emeraldId,
        visitorName: "Amitabh Kulkarni",
        visitorPhone: "+919811122233",
        purpose: "Family Dinner",
        validFrom: new Date(Date.now() - 3600000).toISOString(),
        validTo: new Date(Date.now() + 7200000).toISOString(),
      })
      .expect(201);

    const { id: inviteId, qrToken } = invite.body.data;
    expect(qrToken).toMatch(/^F360-VIS-/);

    const verified = await request(app.getHttpServer())
      .get(`/api/v1/visitors/verify/${qrToken}`)
      .set("Authorization", `Bearer ${guard.accessToken}`)
      .expect(200);
    expect(verified.body.data.isWithinWindow).toBe(true);

    const checkedIn = await request(app.getHttpServer())
      .post(`/api/v1/visitors/${inviteId}/check-in`)
      .set("Authorization", `Bearer ${guard.accessToken}`)
      .expect(201);
    expect(checkedIn.body.data.status).toBe("CHECKED_IN");

    const checkedOut = await request(app.getHttpServer())
      .post(`/api/v1/visitors/${inviteId}/check-out`)
      .set("Authorization", `Bearer ${guard.accessToken}`)
      .expect(201);
    expect(checkedOut.body.data.status).toBe("CHECKED_OUT");

    await prisma.withPlatform((tx) => tx.visitorInvitation.delete({ where: { id: inviteId } }));
  });

  it("prevents Amenity double-booking under concurrent requests (row-lock)", async () => {
    const owner = await login("owner@uvg.example");
    const resident = await login("resident@uvg.example");
    const family = await login("family@uvg.example");
    const emeraldId = await getEmeraldPropertyId(owner.accessToken);

    const amenityRes = await request(app.getHttpServer())
      .post("/api/v1/amenities")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({
        propertyId: emeraldId,
        name: `Test Court ${Date.now()}`,
        category: "SPORTS_COURT",
        capacity: 4,
        feePerSlotInr: 200,
      })
      .expect(201);

    const amenityId = amenityRes.body.data.id;
    const startsAt = new Date(Date.now() + 48 * 3600000).toISOString();
    const endsAt = new Date(Date.now() + 50 * 3600000).toISOString();

    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post("/api/v1/amenities/book")
        .set("Authorization", `Bearer ${resident.accessToken}`)
        .send({ amenityId, startsAt, endsAt }),
      request(app.getHttpServer())
        .post("/api/v1/amenities/book")
        .set("Authorization", `Bearer ${family.accessToken}`)
        .send({ amenityId, startsAt, endsAt }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    await prisma.withPlatform((tx) => tx.amenity.delete({ where: { id: amenityId } }));
  });

  it("handles Event approval, capacity limit, waitlist, and auto-promotion on cancel", async () => {
    const owner = await login("owner@uvg.example");
    const resident = await login("resident@uvg.example");
    const family = await login("family@uvg.example");
    const emeraldId = await getEmeraldPropertyId(owner.accessToken);

    const evRes = await request(app.getHttpServer())
      .post("/api/v1/community/events")
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .send({
        propertyId: emeraldId,
        title: `Yoga Workshop ${Date.now()}`,
        description: "Morning rooftop yoga session",
        category: "FITNESS",
        location: "Clubhouse Terrace",
        startsAt: new Date(Date.now() + 72 * 3600000).toISOString(),
        endsAt: new Date(Date.now() + 74 * 3600000).toISOString(),
        maxCapacity: 1,
      })
      .expect(201);
    const eventId = evRes.body.data.id;
    expect(evRes.body.data.status).toBe("PENDING_APPROVAL");

    await request(app.getHttpServer())
      .patch(`/api/v1/community/events/${eventId}/status`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "APPROVED" })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/community/events/${eventId}/status`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .send({ status: "PUBLISHED" })
      .expect(200);

    const reg1 = await request(app.getHttpServer())
      .post(`/api/v1/community/events/${eventId}/register`)
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .send({ guestCount: 0 })
      .expect(201);
    expect(reg1.body.data.status).toBe("CONFIRMED");

    const reg2 = await request(app.getHttpServer())
      .post(`/api/v1/community/events/${eventId}/register`)
      .set("Authorization", `Bearer ${family.accessToken}`)
      .send({ guestCount: 0 })
      .expect(201);
    expect(reg2.body.data.status).toBe("WAITLISTED");

    // Cancel reg1 -> reg2 must automatically promote to CONFIRMED
    await request(app.getHttpServer())
      .delete(`/api/v1/community/events/${eventId}/register`)
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .expect(200);

    const promoted = await prisma.withPlatform((tx) =>
      tx.eventRegistration.findUnique({ where: { id: reg2.body.data.id } })
    );
    expect(promoted?.status).toBe("CONFIRMED");

    await prisma.withPlatform((tx) => tx.communityEvent.delete({ where: { id: eventId } }));
  });

  it("enforces Family Member financial restrictions and cross-tenant isolation on Phase 2 billing", async () => {
    const family = await login("family@uvg.example");
    const resident = await login("resident@uvg.example");
    const horizonOwner = await login("owner@horizon.example");

    // Family member without delegated canViewDues is blocked
    await request(app.getHttpServer())
      .get("/api/v1/society-billing/bills")
      .set("Authorization", `Bearer ${family.accessToken}`)
      .expect(403);

    // Owner sees Emerald A-501 bill
    const bills = await request(app.getHttpServer())
      .get("/api/v1/society-billing/bills")
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .expect(200);
    expect(bills.body.data.length).toBeGreaterThanOrEqual(1);
    const uvgBillId = bills.body.data[0].id;

    // Horizon owner sees 0 UVG bills and cannot pay UVG bill
    const horizonBills = await request(app.getHttpServer())
      .get("/api/v1/society-billing/bills")
      .set("Authorization", `Bearer ${horizonOwner.accessToken}`)
      .expect(200);
    expect(horizonBills.body.data.map((b: { id: string }) => b.id)).not.toContain(uvgBillId);

    await request(app.getHttpServer())
      .post(`/api/v1/society-billing/bills/${uvgBillId}/pay`)
      .set("Authorization", `Bearer ${horizonOwner.accessToken}`)
      .send({ amountInr: 100, paymentMethod: "UPI" })
      .expect(404);
  });
});
