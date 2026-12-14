import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Phase 7 Mobile Applications & Idempotent Offline Sync (e2e)", () => {
  let app: INestApplication;
  let prisma!: PrismaService;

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

  it("registers mobile push tokens, bootstraps role-specific experiences, and deduplicates offline sync batches while enforcing RBAC", async () => {
    const tech = await login("tech@uvg.example");
    const resident = await login("resident@uvg.example");
    const horizon = await login("owner@horizon.example");

    // 1. Register iOS/Android device push tokens
    const pushToken = `ExponentPushToken[tech_${Date.now()}]`;
    const regRes = await request(app.getHttpServer())
      .post("/api/v1/mobile/devices/register")
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .send({
        platform: "ANDROID",
        appVariant: "WORKFORCE",
        pushToken,
        deviceName: "Pixel 8 Tech Device",
        biometricEnabled: true,
      })
      .expect(201);
    expect(regRes.body.data.biometricEnabled).toBe(true);

    // 2. Bootstrap returns distinct role-based experiences
    const techBoot = await request(app.getHttpServer())
      .get("/api/v1/mobile/bootstrap")
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .expect(200);
    expect(techBoot.body.data.appVariant).toBe("WORKFORCE");
    expect(techBoot.body.data.experience).toBe("TECHNICIAN");
    const apexId = techBoot.body.data.properties[0].id as string;

    const residentBoot = await request(app.getHttpServer())
      .get("/api/v1/mobile/bootstrap")
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .expect(200);
    expect(residentBoot.body.data.appVariant).toBe("CUSTOMER");
    expect(residentBoot.body.data.experience).toBe("CUSTOMER_RESIDENT");

    // 3. Idempotent Offline Sync Batch (ATTENDANCE_CHECKIN applied once, deduplicated on replay)
    // Clear stale open attendance left by other suites — check-in is unique per employee.
    await prisma.withPlatform(async (tx) => {
      const emp = await tx.employee.findFirst({ where: { user: { email: "tech@uvg.example" } } });
      if (emp) await tx.attendanceRecord.deleteMany({ where: { employeeId: emp.id, checkOutAt: null } });
    });
    const idemKey = `offline_att_${Date.now()}`;
    const payload = {
      mutations: [
        {
          idempotencyKey: idemKey,
          actionType: "ATTENDANCE_CHECKIN",
          clientTimestamp: new Date().toISOString(),
          payload: {
            propertyId: apexId,
            geoLat: 12.9279,
            geoLng: 77.6762,
            verificationMethod: "GEO",
          },
        },
      ],
    };

    const sync1 = await request(app.getHttpServer())
      .post("/api/v1/mobile/sync/batch")
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .send(payload)
      .expect(201);
    expect(sync1.body.data[0].status).toBe("APPLIED");

    const sync2 = await request(app.getHttpServer())
      .post("/api/v1/mobile/sync/batch")
      .set("Authorization", `Bearer ${tech.accessToken}`)
      .send(payload)
      .expect(201);
    expect(sync2.body.data[0].status).toBe("DEDUPLICATED");

    // 4. RBAC Gate inside offline batch: Resident cannot submit WORK_ORDER_UPDATE or ATTENDANCE_CHECKIN
    const residentBypassAttempt = await request(app.getHttpServer())
      .post("/api/v1/mobile/sync/batch")
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .send({
        mutations: [
          {
            idempotencyKey: `res_attempt_${Date.now()}`,
            actionType: "ATTENDANCE_CHECKIN",
            clientTimestamp: new Date().toISOString(),
            payload: { propertyId: apexId, verificationMethod: "MANUAL" },
          },
        ],
      })
      .expect(201);
    expect(residentBypassAttempt.body.data[0].status).toBe("CONFLICT");

    // 5. Cross-tenant isolation: Horizon bootstrap only contains Horizon properties
    const horizonBoot = await request(app.getHttpServer())
      .get("/api/v1/mobile/bootstrap")
      .set("Authorization", `Bearer ${horizon.accessToken}`)
      .expect(200);
    expect(
      horizonBoot.body.data.properties.some((p: { id: string }) => p.id === apexId)
    ).toBe(false);
  });
});
