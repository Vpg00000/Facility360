import crypto from "crypto";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ScopeType, UserStatus } from "@facility360/database";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";
import { hashPassword } from "../src/modules/auth/password-policy.util";

describe("Master Prompt 08 — Security Operations, Visitors, Gates, Patrols, Incidents & RLS (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const runId = crypto.randomBytes(3).toString("hex");

  let tenantAId = "";
  let tenantBId = "";
  let propAId = "";
  let propA2Id = "";
  let propBId = "";
  let unitAId = "";
  let gateAId = "";
  let gateBId = "";

  const createdEmails: string[] = [];
  let orgOwnerAToken = "";
  let supervisorAToken = "";
  let guardAToken = "";
  let guardAUserId = "";
  let residentAToken = "";
  let residentAUserId = "";
  let residentOtherUnitToken = "";
  let orgOwnerBToken = "";
  let vendorAId = "";
  let vendorInactiveAId = "";
  let workOrderAId = "";

  const passPlainPwd = "SecurityTest!2026";

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);

    const pwdHash = await hashPassword(passPlainPwd);

    let ownerAEmail = "";
    let supAEmail = "";
    let grdAEmail = "";
    let resAEmail = "";
    let resA2Email = "";
    let ownerBEmail = "";

    await prisma.withPlatform(async (tx) => {
      const orgA = await tx.organisation.create({
        data: {
          name: `P8 Org Alpha ${runId}`,
          slug: `p8-alpha-${runId}`,
          orgType: "FM_COMPANY",
          status: "ACTIVE",
        },
      });
      const orgB = await tx.organisation.create({
        data: {
          name: `P8 Org Beta ${runId}`,
          slug: `p8-beta-${runId}`,
          orgType: "RESIDENTIAL_SOCIETY",
          status: "ACTIVE",
        },
      });
      tenantAId = orgA.id;
      tenantBId = orgB.id;

      const propA = await tx.property.create({
        data: {
          tenantId: tenantAId,
          name: `P8 Residency A1 ${runId}`,
          code: `P8A1-${runId}`,
          category: "RESIDENTIAL",
          addressLine1: "100 Security Blvd",
          city: "Lucknow",
          state: "UP",
          postalCode: "226001",
          hierarchyConfig: { levels: ["BUILDING", "FLOOR", "UNIT"] },
        },
      });
      const propA2 = await tx.property.create({
        data: {
          tenantId: tenantAId,
          name: `P8 Warehouse A2 ${runId}`,
          code: `P8A2-${runId}`,
          category: "WAREHOUSE_LOGISTICS",
          addressLine1: "200 Logistics Park",
          city: "Kanpur",
          state: "UP",
          postalCode: "208001",
          hierarchyConfig: { levels: ["ZONE", "AISLE"] },
        },
      });
      const propB = await tx.property.create({
        data: {
          tenantId: tenantBId,
          name: `P8 Beta Tower ${runId}`,
          code: `P8B1-${runId}`,
          category: "COMMERCIAL",
          addressLine1: "300 Foreign Road",
          city: "Mumbai",
          state: "MH",
          postalCode: "400001",
          hierarchyConfig: { levels: ["BUILDING", "FLOOR", "UNIT"] },
        },
      });
      propAId = propA.id;
      propA2Id = propA2.id;
      propBId = propB.id;

      const bldgA = await tx.building.create({
        data: { tenantId: tenantAId, propertyId: propAId, name: "Tower A", code: `TA-${runId}` },
      });
      const floorA = await tx.floor.create({
        data: { tenantId: tenantAId, buildingId: bldgA.id, floorNumber: 1, label: "Floor 1" },
      });
      const unitA = await tx.unit.create({
        data: { tenantId: tenantAId, floorId: floorA.id, unitNumber: "A-101", unitType: "APARTMENT" },
      });
      const unitAOther = await tx.unit.create({
        data: { tenantId: tenantAId, floorId: floorA.id, unitNumber: "A-102", unitType: "APARTMENT" },
      });
      unitAId = unitA.id;

      const vendorA = await tx.vendor.create({
        data: {
          tenantId: tenantAId,
          name: "Approved MEP Services",
          category: "MEP",
          contactName: "Vikram",
          contactEmail: `mep-${runId}@example.invalid`,
          isActive: true,
        },
      });
      const vendorInactiveA = await tx.vendor.create({
        data: {
          tenantId: tenantAId,
          name: "Blacklisted Vendor",
          category: "CIVIL",
          contactName: "No Entry",
          contactEmail: `blk-${runId}@example.invalid`,
          isActive: false,
        },
      });
      vendorAId = vendorA.id;
      vendorInactiveAId = vendorInactiveA.id;

      const woA = await tx.workOrder.create({
        data: {
          tenantId: tenantAId,
          propertyId: propAId,
          woNumber: `WO-P8-${runId}`,
          title: "Chiller Valve Repair",
          description: "Replace valve",
          status: "SUBMITTED",
        },
      });
      workOrderAId = woA.id;

      const roles = await tx.role.findMany({ where: { tenantId: null, isSystem: true } });
      const roleByCode = new Map(roles.map((r) => [r.code, r.id]));

      async function createScopedUser(
        tag: string,
        tenantId: string,
        roleCode: string,
        scopeType: ScopeType,
        propertyId: string | null,
        unitId?: string
      ) {
        const email = `p8-${tag}-${runId}@example.invalid`;
        createdEmails.push(email);
        const user = await tx.user.create({
          data: {
            email,
            emailNormalized: email,
            emailVerified: true,
            passwordHash: pwdHash,
            displayName: `P8 ${tag}`,
            status: UserStatus.ACTIVE,
            profile: { create: { fullName: `P8 ${tag}` } },
          },
        });
        await tx.organisationMember.create({
          data: { tenantId, userId: user.id, status: "ACTIVE" },
        });
        const roleId = roleByCode.get(roleCode);
        if (!roleId) throw new Error(`Missing system role ${roleCode}`);
        const assignment = await tx.userRoleAssignment.create({
          data: { tenantId, userId: user.id, roleId },
        });
        await tx.accessScope.create({
          data: {
            tenantId,
            assignmentId: assignment.id,
            scopeType,
            scopeEntityId: scopeType === "UNIT" ? unitId ?? null : propertyId,
          },
        });
        if (roleCode === "RESIDENT" && unitId && propertyId) {
          await tx.propertyOccupancy.create({
            data: {
              tenantId,
              propertyId,
              unitId,
              userId: user.id,
              occupancyRole: "RESIDENT",
              isActive: true,
              moveInDate: new Date(),
            },
          });
        }
        return { user, email };
      }

      const ownerA = await createScopedUser("own-a", tenantAId, "ORG_OWNER", "ORGANISATION", null);
      const supA = await createScopedUser("sup-a", tenantAId, "SECURITY_SUPERVISOR", "PROPERTY", propAId);
      const grdA = await createScopedUser("grd-a", tenantAId, "SECURITY_GUARD", "PROPERTY", propAId);
      const resA = await createScopedUser("res-a", tenantAId, "RESIDENT", "UNIT", propAId, unitAId);
      const resA2 = await createScopedUser("res-a2", tenantAId, "RESIDENT", "UNIT", propAId, unitAOther.id);
      const ownerB = await createScopedUser("own-b", tenantBId, "ORG_OWNER", "ORGANISATION", null);

      ownerAEmail = ownerA.email;
      supAEmail = supA.email;
      grdAEmail = grdA.email;
      resAEmail = resA.email;
      resA2Email = resA2.email;
      ownerBEmail = ownerB.email;
      guardAUserId = grdA.user.id;
      residentAUserId = resA.user.id;

      // Also seed a GuardProfile for grdA restricted to propAId
      await tx.guardProfile.create({
        data: {
          tenantId: tenantAId,
          userId: guardAUserId,
          securityRole: "SECURITY_GUARD",
          assignedPropertyId: propAId,
          employmentType: "DIRECT_EMPLOYEE",
        },
      });
    });

    const loginToken = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post("/api/v1/auth/login")
        .send({ identifier: email, password: passPlainPwd })
        .expect(200);
      return res.body.data.accessToken as string;
    };

    orgOwnerAToken = await loginToken(ownerAEmail);
    supervisorAToken = await loginToken(supAEmail);
    guardAToken = await loginToken(grdAEmail);
    residentAToken = await loginToken(resAEmail);
    residentOtherUnitToken = await loginToken(resA2Email);
    orgOwnerBToken = await loginToken(ownerBEmail);
  });

  afterAll(async () => {
    await prisma.withPlatform(async (tx) => {
      const orgIds = [tenantAId, tenantBId].filter(Boolean);
      if (orgIds.length > 0) {
        await tx.workOrder.deleteMany({ where: { tenantId: { in: orgIds } } });
        await tx.vendor.deleteMany({ where: { tenantId: { in: orgIds } } });
        await tx.organisation.deleteMany({ where: { id: { in: orgIds } } });
      }
      if (createdEmails.length > 0) {
        await tx.user.deleteMany({ where: { email: { in: createdEmails } } });
      }
    });
    await app.close();
  });

  it("1. enforces gate setup, cryptographic visitor QR passes, expiry, cancellation, wrong property, and anti-replay", async () => {
    const gateRes = await request(app.getHttpServer())
      .post("/api/v1/security/gates")
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({
        propertyId: propAId,
        name: "North Main Gate",
        code: `MAIN_${runId.toUpperCase()}`,
        gateType: "MAIN",
      })
      .expect(201);
    gateAId = gateRes.body.data.id;

    const gateBRes = await request(app.getHttpServer())
      .post("/api/v1/security/gates")
      .set("Authorization", `Bearer ${orgOwnerBToken}`)
      .send({
        propertyId: propBId,
        name: "Beta Gate",
        code: `BETA_${runId.toUpperCase()}`,
        gateType: "MAIN",
      })
      .expect(201);
    gateBId = gateBRes.body.data.id;

    // Resident issues single-entry signed QR pass
    const passRes = await request(app.getHttpServer())
      .post("/api/v1/security/passes")
      .set("Authorization", `Bearer ${residentAToken}`)
      .send({
        propertyId: propAId,
        unitId: unitAId,
        visitorName: "Rohan Sharma",
        visitorPhone: "+919876543210",
        visitorCategory: "PERSONAL_GUEST",
        purpose: "Dinner",
        validFrom: new Date(Date.now() - 5 * 60000).toISOString(),
        validTo: new Date(Date.now() + 2 * 3600000).toISOString(),
        maxEntries: 1,
      })
      .expect(201);

    const passId = passRes.body.data.id as string;
    const qrToken = passRes.body.data.qrToken as string;
    expect(qrToken).toMatch(/^F360P-/);
    expect(passRes.body.data.status).toBe("APPROVED");

    // Verify tamper rejection on HMAC token
    await request(app.getHttpServer())
      .post("/api/v1/security/passes/scan")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        qrToken: `${qrToken.slice(0, -4)}FFFF`,
        propertyId: propAId,
        gateId: gateAId,
        action: "CHECK_IN",
      })
      .expect(403);

    // Wrong property rejection (valid pass for propAId scanned at propA2Id by Org Owner)
    await request(app.getHttpServer())
      .post("/api/v1/security/passes/scan")
      .set("Authorization", `Bearer ${orgOwnerAToken}`)
      .send({
        qrToken,
        propertyId: propA2Id,
        action: "CHECK_IN",
      })
      .expect(403);

    // Valid check-in by guard
    const ci = await request(app.getHttpServer())
      .post("/api/v1/security/passes/scan")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        qrToken,
        propertyId: propAId,
        gateId: gateAId,
        action: "CHECK_IN",
      })
      .expect(201);
    expect(ci.body.data.pass.status).toBe("CHECKED_IN");

    // Duplicate/replay check-in blocked because maxEntries=1 reached
    await request(app.getHttpServer())
      .post("/api/v1/security/passes/scan")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        qrToken,
        propertyId: propAId,
        gateId: gateAId,
        action: "CHECK_IN",
      })
      .expect(409);

    // Check-out succeeds
    const co = await request(app.getHttpServer())
      .post("/api/v1/security/passes/scan")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        qrToken,
        propertyId: propAId,
        gateId: gateAId,
        action: "CHECK_OUT",
      })
      .expect(201);
    expect(co.body.data.pass.status).toBe("CHECKED_OUT");

    // Cancelled pass cannot be used
    const pass2Res = await request(app.getHttpServer())
      .post("/api/v1/security/passes")
      .set("Authorization", `Bearer ${residentAToken}`)
      .send({
        propertyId: propAId,
        unitId: unitAId,
        visitorName: "Cancelled Guest",
        visitorCategory: "PERSONAL_GUEST",
        purpose: "Visit",
        validFrom: new Date(Date.now() - 60000).toISOString(),
        validTo: new Date(Date.now() + 3600000).toISOString(),
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/security/passes/${pass2Res.body.data.id}/cancel`)
      .set("Authorization", `Bearer ${residentAToken}`)
      .send({ reason: "Rescheduled" })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/security/passes/scan")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        qrToken: pass2Res.body.data.qrToken,
        propertyId: propAId,
        gateId: gateAId,
        action: "CHECK_IN",
      })
      .expect(403);

    // Expired pass cannot be checked in
    const expiredPassRes = await request(app.getHttpServer())
      .post("/api/v1/security/passes")
      .set("Authorization", `Bearer ${residentAToken}`)
      .send({
        propertyId: propAId,
        unitId: unitAId,
        visitorName: "Expired Guest",
        visitorCategory: "PERSONAL_GUEST",
        purpose: "Old Visit",
        validFrom: new Date(Date.now() - 7200000).toISOString(),
        validTo: new Date(Date.now() - 3600000).toISOString(),
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/security/passes/scan")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        qrToken: expiredPassRes.body.data.qrToken,
        propertyId: propAId,
        gateId: gateAId,
        action: "CHECK_IN",
      })
      .expect(400);

    expect(passId).toBeDefined();
  });

  it("2. enforces walk-in approval before entry, host unit approval, and supervisor exception auditing", async () => {
    // Guard logs walk-in -> starts PENDING
    const walkRes = await request(app.getHttpServer())
      .post("/api/v1/security/walk-ins")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        propertyId: propAId,
        gateId: gateAId,
        unitId: unitAId,
        visitorName: "Unannounced Courier Guest",
        visitorPhone: "+919111222333",
        purpose: "Parcel Pickup",
      })
      .expect(201);
    const walkInId = walkRes.body.data.id as string;
    expect(walkRes.body.data.approvalStatus).toBe("PENDING");

    // Guard CANNOT check in walk-in before approval
    await request(app.getHttpServer())
      .post(`/api/v1/security/walk-ins/${walkInId}/check-in`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({})
      .expect(403);

    // Other unit resident CANNOT approve walk-in for unitAId
    await request(app.getHttpServer())
      .post(`/api/v1/security/walk-ins/${walkInId}/decision`)
      .set("Authorization", `Bearer ${residentOtherUnitToken}`)
      .send({ decision: "APPROVED" })
      .expect(403);

    // Guard CANNOT self-approve walk-in when host approval required
    await request(app.getHttpServer())
      .post(`/api/v1/security/walk-ins/${walkInId}/decision`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({ decision: "APPROVED" })
      .expect(403);

    // Host resident approves walk-in -> Guard checks in
    await request(app.getHttpServer())
      .post(`/api/v1/security/walk-ins/${walkInId}/decision`)
      .set("Authorization", `Bearer ${residentAToken}`)
      .send({ decision: "APPROVED" })
      .expect(201);

    const walkCi = await request(app.getHttpServer())
      .post(`/api/v1/security/walk-ins/${walkInId}/check-in`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({})
      .expect(201);
    expect(walkCi.body.data.entryAt).toBeTruthy();

    // Supervisor exception requires explicit reason + writes SECURITY_EXCEPTION audit log
    const walk2Res = await request(app.getHttpServer())
      .post("/api/v1/security/walk-ins")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        propertyId: propAId,
        gateId: gateAId,
        visitorName: "VIP Utility Inspector",
        visitorPhone: "+919222333444",
        purpose: "Emergency Inspection",
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/security/walk-ins/${walk2Res.body.data.id}/decision`)
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({ decision: "APPROVED", overrideConfirmed: true })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/security/walk-ins/${walk2Res.body.data.id}/decision`)
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({
        decision: "APPROVED",
        overrideConfirmed: true,
        reason: "Verified utility inspector ID at command post",
      })
      .expect(201);

    const exAudit = await prisma.withTenant(tenantAId, (tx) =>
      tx.securityAuditEvent.findFirst({
        where: { tenantId: tenantAId, targetEntityId: walk2Res.body.data.id, eventType: "SECURITY_EXCEPTION" },
      })
    );
    expect(exAudit).toBeTruthy();
  });

  it("3. enforces delivery OTP redaction & verification, plus contractor vendor & window validation", async () => {
    const delRes = await request(app.getHttpServer())
      .post("/api/v1/security/deliveries")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        propertyId: propAId,
        gateId: gateAId,
        unitId: unitAId,
        deliveryCategory: "ECOMMERCE",
        deliveryCompany: "BlueDart",
        deliveryPersonName: "Suresh",
        requireOtp: true,
      })
      .expect(201);
    const delId = delRes.body.data.id as string;
    // Creator/guard sees redacted marker REQUIRED rather than leaking OTP
    expect(delRes.body.data.handoverOtp).toBe("REQUIRED");

    // Guard listing MUST also redact handoverOtp from response
    const listGuard = await request(app.getHttpServer())
      .get(`/api/v1/security/deliveries?propertyId=${propAId}`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .expect(200);
    const listedItem = (listGuard.body.data as Array<{ id: string; handoverOtp?: string }>).find(
      (d) => d.id === delId
    );
    expect(listedItem?.handoverOtp).toBe("OTP_PROTECTED");

    // Recipient resident retrieves actual 6-digit OTP
    const listResident = await request(app.getHttpServer())
      .get(`/api/v1/security/deliveries?propertyId=${propAId}`)
      .set("Authorization", `Bearer ${residentAToken}`)
      .expect(200);
    const residentItem = (listResident.body.data as Array<{ id: string; handoverOtp?: string }>).find(
      (d) => d.id === delId
    );
    const rawOtp = residentItem?.handoverOtp as string;
    expect(rawOtp).toMatch(/^\d{6}$/);

    // Wrong OTP rejected
    await request(app.getHttpServer())
      .post(`/api/v1/security/deliveries/${delId}/action`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({ action: "HANDOVER", handoverMethod: "OTP", otp: "000000" })
      .expect(403);

    // Valid OTP accepted
    const hoRes = await request(app.getHttpServer())
      .post(`/api/v1/security/deliveries/${delId}/action`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({ action: "HANDOVER", handoverMethod: "OTP", otp: rawOtp })
      .expect(201);
    expect(hoRes.body.data.status).toBe("HANDED_OVER");

    // Suspended vendor blocked from contractor scheduling
    await request(app.getHttpServer())
      .post("/api/v1/security/service-visits")
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({
        propertyId: propAId,
        vendorId: vendorInactiveAId,
        purpose: "Masonry",
        workerNames: ["Raju"],
        entryWindowStart: new Date(Date.now() - 60000).toISOString(),
        entryWindowEnd: new Date(Date.now() + 3600000).toISOString(),
      })
      .expect(403);

    // Valid contractor visit linked to active vendor & work order succeeds
    const svcRes = await request(app.getHttpServer())
      .post("/api/v1/security/service-visits")
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({
        propertyId: propAId,
        vendorId: vendorAId,
        workOrderId: workOrderAId,
        serviceType: "HVAC",
        purpose: "Valve Repair",
        permittedArea: "Basement Plant",
        workerNames: ["Karan Singh"],
        entryWindowStart: new Date(Date.now() - 60000).toISOString(),
        entryWindowEnd: new Date(Date.now() + 3600000).toISOString(),
      })
      .expect(201);
    const svcId = svcRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/security/service-visits/${svcId}/transition`)
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({ action: "APPROVE" })
      .expect(201);

    const svcIn = await request(app.getHttpServer())
      .post(`/api/v1/security/service-visits/${svcId}/transition`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({ action: "CHECK_IN", gateId: gateAId })
      .expect(201);
    expect(svcIn.body.data.status).toBe("IN_PROGRESS");

    const svcOut = await request(app.getHttpServer())
      .post(`/api/v1/security/service-visits/${svcId}/transition`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({ action: "CHECK_OUT" })
      .expect(201);
    expect(svcOut.body.data.status).toBe("COMPLETED");
  });

  it("4. enforces vehicle ANPR manual correction audit, non-overlapping shifts, handover snapshots & patrol anti-replay", async () => {
    // Log vehicle movement with ANPR manual correction
    await request(app.getHttpServer())
      .post("/api/v1/security/vehicles/movements")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        propertyId: propAId,
        gateId: gateAId,
        registrationNumber: "UP32AB1234",
        movementType: "ENTRY",
        anprManualCorrection: "UP32AB1239",
        notes: "OCR misread 9 as 4",
      })
      .expect(201);

    const anprAudit = await prisma.withTenant(tenantAId, (tx) =>
      tx.securityAuditEvent.findFirst({
        where: { tenantId: tenantAId, eventType: "ENTRY_EXIT", targetEntityType: "VehicleAccessLog" },
      })
    );
    expect(anprAudit).toBeTruthy();

    // Schedule guard shift + verify overlapping shift rejected + wrong property rejected
    const shiftDate = "2027-01-10T00:00:00.000Z";
    const s1 = await request(app.getHttpServer())
      .post("/api/v1/security/shifts")
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({
        propertyId: propAId,
        gateId: gateAId,
        guardId: guardAUserId,
        shiftDate,
        startTime: "2027-01-10T08:00:00.000Z",
        endTime: "2027-01-10T16:00:00.000Z",
        shiftType: "MORNING",
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/security/shifts")
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({
        propertyId: propAId,
        gateId: gateAId,
        guardId: guardAUserId,
        shiftDate,
        startTime: "2027-01-10T12:00:00.000Z",
        endTime: "2027-01-10T20:00:00.000Z",
        shiftType: "EVENING",
      })
      .expect(409);

    // Wrong-property guard assignment rejected (guardA assigned only to propAId)
    await request(app.getHttpServer())
      .post("/api/v1/security/shifts")
      .set("Authorization", `Bearer ${orgOwnerAToken}`)
      .send({
        propertyId: propA2Id,
        guardId: guardAUserId,
        shiftDate: "2027-01-11T00:00:00.000Z",
        startTime: "2027-01-11T08:00:00.000Z",
        endTime: "2027-01-11T16:00:00.000Z",
        shiftType: "MORNING",
      })
      .expect(403);

    // Handover snapshot & acknowledgement
    const hoRes = await request(app.getHttpServer())
      .post("/api/v1/security/handovers")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        propertyId: propAId,
        gateId: gateAId,
        shiftId: s1.body.data.id,
        notes: "Gate barrier inspected and keys intact",
      })
      .expect(201);
    expect(hoRes.body.data.pendingVisitors).toBeDefined();
    expect(hoRes.body.data.pendingDeliveries).toBeDefined();

    // Patrol route + execution + duplicate checkpoint scan + offline replay prevention + missed count
    const routeRes = await request(app.getHttpServer())
      .post("/api/v1/security/patrols")
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({
        propertyId: propAId,
        name: "Night Perimeter Sweep",
        patrolType: "PERIMETER",
        checkpoints: [
          { name: "North Gate", code: `NG-${runId.toUpperCase()}`, sequenceOrder: 1 },
          { name: "Diesel Room", code: `DG-${runId.toUpperCase()}`, sequenceOrder: 2 },
        ],
      })
      .expect(201);

    const routeId = routeRes.body.data.id as string;

    const execRes = await request(app.getHttpServer())
      .post(`/api/v1/security/patrols/${routeId}/start`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({})
      .expect(201);
    const executionId = execRes.body.data.execution.id as string;
    const cp1Qr = execRes.body.data.checkpoints[0].qrToken as string;

    await request(app.getHttpServer())
      .post("/api/v1/security/patrols/checkpoints/scan")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        qrToken: cp1Qr,
        executionId,
        status: "COMPLETED",
        offlineCaptured: true,
        localTimestamp: new Date().toISOString(),
        idempotencyKey: `idem-${runId}`,
      })
      .expect(201);

    // Offline replay or duplicate scan rejected
    await request(app.getHttpServer())
      .post("/api/v1/security/patrols/checkpoints/scan")
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({
        qrToken: cp1Qr,
        executionId,
        status: "COMPLETED",
        idempotencyKey: `idem-${runId}`,
      })
      .expect(409);

    // Complete execution -> missedCount === 1 (cp2 skipped)
    const compRes = await request(app.getHttpServer())
      .post(`/api/v1/security/patrols/executions/${executionId}/complete`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({ notes: "One gate inaccessible" })
      .expect(201);
    expect(compRes.body.data.missedCheckpoints).toHaveLength(1);
  });

  it("5. validates hardware device DISCONNECTED default, signed HMAC webhook verification, incident lifecycle & SOS, plus RLS isolation", async () => {
    const webhookSecret = `secret_${runId}_hardware_controller_hmac_key`;
    const devRes = await request(app.getHttpServer())
      .post("/api/v1/security/devices")
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({
        propertyId: propAId,
        gateId: gateAId,
        name: "North Turnstile Controller",
        deviceType: "TURNSTILE",
        deviceIdentifier: `HID-${runId}`,
        webhookSecret,
      })
      .expect(201);
    const deviceId = devRes.body.data.id as string;
    expect(devRes.body.data.status).toBe("DISCONNECTED");

    // Unsigned or invalid HMAC webhook must fail 401
    const ts = new Date().toISOString();
    await request(app.getHttpServer())
      .post(`/api/v1/security/devices/${deviceId}/webhook`)
      .set("x-device-signature", "bad_signature")
      .send({
        deviceId,
        eventType: "HEARTBEAT",
        timestamp: ts,
      })
      .expect(401);

    // Valid HMAC webhook transitions device to CONNECTED and logs AccessEvent
    const sig = crypto
      .createHmac("sha256", webhookSecret)
      .update(`${ts}:${deviceId}:HEARTBEAT`)
      .digest("hex");

    const wbOk = await request(app.getHttpServer())
      .post(`/api/v1/security/devices/${deviceId}/webhook`)
      .set("x-device-signature", sig)
      .send({
        deviceId,
        eventType: "HEARTBEAT",
        decisionHint: "GRANTED",
        timestamp: ts,
      })
      .expect(201);
    expect(wbOk.body.data.accepted).toBe(true);
    expect(wbOk.body.data.deviceStatus).toBe("CONNECTED");

    const updatedDev = await prisma.withTenant(tenantAId, (tx) =>
      tx.accessDevice.findUnique({ where: { id: deviceId } })
    );
    expect(updatedDev?.status).toBe("CONNECTED");

    // Resident reports incident; invalid close transition & guard close forbidden; supervisor resolves & closes
    const incRes = await request(app.getHttpServer())
      .post("/api/v1/security/incidents")
      .set("Authorization", `Bearer ${residentAToken}`)
      .send({
        propertyId: propAId,
        unitId: unitAId,
        incidentCategory: "SUSPICIOUS_ACTIVITY",
        priority: "HIGH",
        description: "Unattended bag near Tower A elevator",
      })
      .expect(201);
    const incId = incRes.body.data.id as string;

    // Invalid direct transition REPORTED -> CLOSED rejected
    await request(app.getHttpServer())
      .post(`/api/v1/security/incidents/${incId}/transition`)
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({ toStatus: "CLOSED" })
      .expect(400);

    // Guard lacks INCIDENT_INVESTIGATE permission to triage/transition incidents
    await request(app.getHttpServer())
      .post(`/api/v1/security/incidents/${incId}/transition`)
      .set("Authorization", `Bearer ${guardAToken}`)
      .send({ toStatus: "ACKNOWLEDGED" })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/security/incidents/${incId}/transition`)
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({ toStatus: "ACKNOWLEDGED" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/security/incidents/${incId}/transition`)
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({ toStatus: "RESOLVED" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/security/incidents/${incId}/transition`)
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({ toStatus: "CLOSED", closureNotes: "Verified false alarm by CCTV team" })
      .expect(201);

    // Other resident cannot read private incident reported by residentA
    const otherList = await request(app.getHttpServer())
      .get(`/api/v1/security/incidents?propertyId=${propAId}`)
      .set("Authorization", `Bearer ${residentOtherUnitToken}`)
      .expect(200);
    expect((otherList.body.data as Array<{ id: string }>).some((i) => i.id === incId)).toBe(false);

    // Emergency SOS alert trigger + acknowledge + resolve
    const sosRes = await request(app.getHttpServer())
      .post("/api/v1/security/emergencies/sos")
      .set("Authorization", `Bearer ${residentAToken}`)
      .send({
        propertyId: propAId,
        emergencyType: "MEDICAL",
        locationLabel: "Tower A Lobby",
        message: "Medical emergency in main lobby",
        priority: "CRITICAL",
      })
      .expect(201);
    const sosId = sosRes.body.data.id as string;

    await request(app.getHttpServer())
      .post(`/api/v1/security/emergencies/${sosId}/transition`)
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({ toStatus: "ACKNOWLEDGED" })
      .expect(201);

    const sosDone = await request(app.getHttpServer())
      .post(`/api/v1/security/emergencies/${sosId}/transition`)
      .set("Authorization", `Bearer ${supervisorAToken}`)
      .send({ toStatus: "RESOLVED" })
      .expect(201);
    expect(sosDone.body.data.status).toBe("RESOLVED");

    // Cross-tenant RLS verification under facility360_app
    const tenantBGatesVisibleInA = await prisma.withTenant(tenantAId, (tx) =>
      tx.gate.findMany({ where: { id: gateBId } })
    );
    expect(tenantBGatesVisibleInA).toHaveLength(0);

    // Cross-tenant FK DB trigger blocks cross-tenant VisitorPass linking propBId under tenantAId
    await expect(
      prisma.withTenant(tenantAId, (tx) =>
        tx.$executeRawUnsafe(
          `INSERT INTO "visitor_passes" ("id","tenant_id","property_id","visitor_name","visitor_category","purpose","qr_token","valid_from","valid_to","updated_at")
           VALUES (gen_random_uuid(), $1::uuid, $2::uuid, 'Evil Cross Visitor', 'PERSONAL_GUEST'::"VisitorCategory", 'Hack', $3, NOW(), NOW() + interval '1 hour', NOW())`,
          tenantAId,
          propBId,
          `F360VP-X-${runId}`
        )
      )
    ).rejects.toThrow(/Cross-tenant/i);

    expect(residentAUserId).toBeDefined();
  });
});
