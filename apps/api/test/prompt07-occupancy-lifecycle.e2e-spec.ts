import crypto from "crypto";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";

describe("Master Prompt 07 - People, Ownership, Tenancy, Household & Occupancy Lifecycle (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token = "";
  let tenantId = "";
  let propertyId = "";
  let unitId = "";

  const runId = crypto.randomBytes(3).toString("hex").toUpperCase();
  let person1Id = "";
  let person2Id = "";
  let dupPersonId = "";
  let ownershipId = "";
  let transferredOwnershipId = "";
  let tenancyId = "";
  let householdId = "";
  let occupancyId = "";
  let moveRequestId = "";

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

    let firstUnit = await prisma.withTenant(tenantId, (tx) =>
      tx.unit.findFirst({
        where: {
          floor: { building: { propertyId } },
          tenancies: { none: { status: { in: ["ACTIVE", "SCHEDULED", "APPROVED"] } } },
          ownerships: { none: { isCurrent: true } },
        },
        select: { id: true },
      })
    );
    if (!firstUnit) {
      const floor = await prisma.withTenant(tenantId, (tx) =>
        tx.floor.findFirst({ where: { building: { propertyId } }, select: { id: true } })
      );
      if (floor) {
        firstUnit = await prisma.withTenant(tenantId, (tx) =>
          tx.unit.create({
            data: { tenantId, floorId: floor.id, unitNumber: `P07-${runId}`, unitType: "APARTMENT" },
            select: { id: true },
          })
        );
      }
    }
    unitId = firstUnit?.id ?? "";
  });

  afterAll(async () => {
    await prisma.withPlatform(async (tx) => {
      if (moveRequestId) await tx.moveRequest.deleteMany({ where: { id: moveRequestId, tenantId } });
      if (occupancyId) await tx.occupancy.deleteMany({ where: { id: occupancyId, tenantId } });
      if (householdId) await tx.household.deleteMany({ where: { id: householdId, tenantId } });
      if (tenancyId) await tx.tenancy.deleteMany({ where: { id: tenancyId, tenantId } });
      if (transferredOwnershipId) await tx.ownership.deleteMany({ where: { id: transferredOwnershipId, tenantId } });
      if (ownershipId) await tx.ownership.deleteMany({ where: { id: ownershipId, tenantId } });
      const pIds = [person1Id, person2Id, dupPersonId].filter(Boolean);
      if (pIds.length) await tx.person.deleteMany({ where: { id: { in: pIds }, tenantId } });
    });
    await app.close();
  });

  it("creates people, detects duplicates, and merges safely", async () => {
    const email = `p7.${runId.toLowerCase()}@example.com`;
    const p1 = await request(app.getHttpServer())
      .post("/api/v1/occupancy/people")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        fullName: `Primary Person ${runId}`,
        contacts: [{ contactType: "PRIMARY_EMAIL", value: email, isPrimary: true }],
      })
      .expect(201);
    person1Id = p1.body.data.id;

    const pDup = await request(app.getHttpServer())
      .post("/api/v1/occupancy/people")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        fullName: `Duplicate Person ${runId}`,
        contacts: [{ contactType: "PRIMARY_EMAIL", value: email, isPrimary: true }],
      })
      .expect(201);
    dupPersonId = pDup.body.data.id;

    const p2 = await request(app.getHttpServer())
      .post("/api/v1/occupancy/people")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        fullName: `New Owner ${runId}`,
        contacts: [{ contactType: "PRIMARY_EMAIL", value: `owner.${runId.toLowerCase()}@example.com`, isPrimary: true }],
      })
      .expect(201);
    person2Id = p2.body.data.id;

    const dups = await request(app.getHttpServer())
      .get("/api/v1/occupancy/people/duplicates")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    expect(dups.body.data.some((c: { matchKey: string }) => c.matchKey === `email:${email}`)).toBe(true);

    await request(app.getHttpServer())
      .post("/api/v1/occupancy/people/merge")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ sourcePersonId: dupPersonId, targetPersonId: person1Id })
      .expect(201);
  });

  it("manages ownership transfer, tenancy lifecycle (approve -> renew -> terminate), household, occupancy & move request", async () => {
    const own = await request(app.getHttpServer())
      .post("/api/v1/occupancy/ownerships")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        propertyId,
        unitId: unitId || undefined,
        personId: person1Id,
        ownershipType: "SOLE",
        sharePercentage: 100,
        startDate: new Date().toISOString(),
      })
      .expect(201);
    ownershipId = own.body.data.id;

    const xfer = await request(app.getHttpServer())
      .post(`/api/v1/occupancy/ownerships/${ownershipId}/transfer`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ newPersonId: person2Id, sharePercentage: 100 })
      .expect(201);
    transferredOwnershipId = xfer.body.data.id;
    expect(xfer.body.data.isCurrent).toBe(true);

    if (!unitId) return;

    const ten = await request(app.getHttpServer())
      .post("/api/v1/occupancy/tenancies")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        propertyId,
        unitId,
        tenancyType: "RESIDENTIAL",
        startDate: new Date().toISOString(),
        endDate: new Date(Date.now() + 180 * 86400000).toISOString(),
        parties: [{ personId: person1Id, partyRole: "PRIMARY_TENANT", isPrimaryContact: true }],
      })
      .expect(201);
    tenancyId = ten.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/occupancy/tenancies/${tenancyId}/approve`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(201);

    const renewed = await request(app.getHttpServer())
      .post(`/api/v1/occupancy/tenancies/${tenancyId}/renew`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ newEndDate: new Date(Date.now() + 365 * 86400000).toISOString() })
      .expect(201);
    expect(renewed.body.data.status).toBe("ACTIVE");

    const hh = await request(app.getHttpServer())
      .post("/api/v1/occupancy/households")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ propertyId, unitId, name: `Family ${runId}` })
      .expect(201);
    householdId = hh.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/occupancy/households/${householdId}/members`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ personId: person1Id, relationship: "OTHER", memberType: "PRIMARY", isPrimaryContact: true })
      .expect(201);

    const occ = await request(app.getHttpServer())
      .post("/api/v1/occupancy")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        propertyId,
        unitId,
        personId: person1Id,
        tenancyId,
        householdId,
        occupancyCategory: "TENANT_OCCUPANT",
        isPrimaryOccupant: true,
      })
      .expect(201);
    occupancyId = occ.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/occupancy/${occupancyId}/approve`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(201);

    const mr = await request(app.getHttpServer())
      .post("/api/v1/occupancy/move-requests")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        propertyId,
        unitId,
        personId: person1Id,
        requestType: "MOVE_IN",
        requestedMoveDate: new Date().toISOString(),
      })
      .expect(201);
    moveRequestId = mr.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/occupancy/move-requests/${moveRequestId}/complete`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({})
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/occupancy/tenancies/${tenancyId}/terminate`)
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .send({ reason: "E2E completion" })
      .expect(201);

    await request(app.getHttpServer())
      .get("/api/v1/occupancy/my-summary")
      .set("Authorization", `Bearer ${token}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
  });
});
