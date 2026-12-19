/**
 * FACILITY360 — Phase A Security Hardening, Scopes, Invitations & MFA E2E Suite
 *
 * Verifies:
 * 1. Reserved tenant slug blocklist on organisation registration
 * 2. Custom role creation (POST /organisations/roles)
 * 3. Member invitation creation + acceptance onboarding (POST /auth/accept-invitation)
 * 4. Property-scoped enforcement across Properties, Finance, and Procurement services
 * 5. Cross-user amenity booking cancellation rejection (403)
 * 6. Full TOTP MFA lifecycle (setup -> enable -> challenge -> recovery code -> disable)
 * 7. DEPARTMENT scope resolution in JwtAuthGuard
 */

import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ScopeType } from "@facility360/database";
import { PERMISSIONS } from "@facility360/permissions";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";
import { computeTotp } from "../src/modules/auth/totp.util";

describe("Phase A Security Hardening & Onboarding (e2e)", () => {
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

  async function login(email: string, password = "Facility360@Demo!", mfaCode?: string) {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password, ...(mfaCode ? { mfaCode } : {}) })
      .expect(200);
    return res.body.data as {
      accessToken: string;
      refreshToken: string;
      organisations: Array<{ id: string; slug: string; name: string }>;
    };
  }

  it("rejects reserved tenant slugs during organisation registration", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/auth/register-organisation")
      .send({
        organisationName: "Fake Platform Admin",
        slug: "admin",
        orgType: "CORPORATE",
        ownerFullName: "Test User",
        ownerEmail: `reserved-${Date.now()}@example.com`,
        password: "Password123!",
        consentAccepted: true,
      })
      .expect(400);
  });

  it("supports custom roles, member invitation acceptance, property-scoped boundaries, and MFA lifecycle", async () => {
    const owner = await login("owner@uvg.example");
    const uvgTenantId = owner.organisations[0].id;

    // Resolve two distinct UVG properties (Apex Commercial & Emerald Residential)
    const propsRes = await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .set("X-Tenant-Id", uvgTenantId)
      .expect(200);

    const props = propsRes.body.data as Array<{ id: string; code: string }>;
    expect(props.length).toBeGreaterThanOrEqual(2);
    const scopedProp = props[0];
    const forbiddenProp = props[1];

    // 1. Create custom role with property structure, finance, and procurement permissions
    const roleCode = `SITE_COORDINATOR_${Date.now().toString().slice(-6)}`;
    const createRoleRes = await request(app.getHttpServer())
      .post("/api/v1/organisations/roles")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .set("X-Tenant-Id", uvgTenantId)
      .send({
        code: roleCode,
        name: "Scoped Site Coordinator",
        tier: "PROPERTY",
        permissionCodes: [
          PERMISSIONS.PROPERTY_READ,
          PERMISSIONS.PROPERTY_STRUCTURE_MANAGE,
          PERMISSIONS.FINANCE_VIEW,
          PERMISSIONS.FINANCE_INVOICE_CREATE,
          PERMISSIONS.PROCUREMENT_READ,
          PERMISSIONS.INVENTORY_READ,
          PERMISSIONS.INVENTORY_MANAGE,
        ],
      })
      .expect(201);
    expect(createRoleRes.body.data.code).toBe(roleCode);

    // 2. Invite member scoped strictly to scopedProp
    const inviteEmail = `phasea-coord-${Date.now()}@uvg.example`;
    const inviteRes = await request(app.getHttpServer())
      .post("/api/v1/organisations/invitations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .set("X-Tenant-Id", uvgTenantId)
      .send({
        email: inviteEmail,
        fullName: "Phase A Coordinator",
        roleCode,
        propertyId: scopedProp.id,
      })
      .expect(201);

    const invitationToken = inviteRes.body.data.invitationToken as string;
    expect(invitationToken).toBeTruthy();

    // 3. Accept invitation via public onboarding endpoint
    const invitePassword = "Coordinator123!";
    const acceptRes = await request(app.getHttpServer())
      .post("/api/v1/auth/accept-invitation")
      .send({
        token: invitationToken,
        password: invitePassword,
        consentAccepted: true,
      })
      .expect(201);

    const coordToken = acceptRes.body.data.accessToken as string;
    expect(coordToken).toBeTruthy();
    expect(acceptRes.body.data.organisation.id).toBe(uvgTenantId);

    // Reusing the same invitation token must fail
    await request(app.getHttpServer())
      .post("/api/v1/auth/accept-invitation")
      .send({
        token: invitationToken,
        password: invitePassword,
        consentAccepted: true,
      })
      .expect(400);

    // Verify /auth/me shows restricted allowedPropertyIds
    const meRes = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${coordToken}`)
      .set("X-Tenant-Id", uvgTenantId)
      .expect(200);
    expect(meRes.body.data.allowedPropertyIds).toEqual([scopedProp.id]);

    // 4. Property-scope checks on PropertiesService, FinanceService, ProcurementService
    // Building creation against forbiddenProp MUST fail 403
    await request(app.getHttpServer())
      .post("/api/v1/properties/buildings")
      .set("Authorization", `Bearer ${coordToken}`)
      .set("X-Tenant-Id", uvgTenantId)
      .send({
        propertyId: forbiddenProp.id,
        name: "Unauthorized Tower",
        code: `UNAUTH-${Date.now()}`,
        totalFloors: 2,
      })
      .expect(403);

    // Finance invoice creation without propertyId or on forbiddenProp MUST fail 403
    await request(app.getHttpServer())
      .post("/api/v1/finance/invoices")
      .set("Authorization", `Bearer ${coordToken}`)
      .set("X-Tenant-Id", uvgTenantId)
      .send({
        propertyId: forbiddenProp.id,
        customerName: "Forbidden Invoice Test",
        supplierState: "Karnataka",
        placeOfSupplyState: "Karnataka",
        lines: [{ description: "Test Fee", hsnSacCode: "998533", quantity: 1, unitPriceInr: 1000 }],
      })
      .expect(403);

    // Profitability summary must not include forbiddenProp
    const profRes = await request(app.getHttpServer())
      .get("/api/v1/finance/profitability")
      .set("Authorization", `Bearer ${coordToken}`)
      .set("X-Tenant-Id", uvgTenantId)
      .expect(200);
    const profPropIds = (profRes.body.data.byProperty as Array<{ id: string }>).map((p) => p.id);
    expect(profPropIds).toContain(scopedProp.id);
    expect(profPropIds).not.toContain(forbiddenProp.id);

    // Store creation on forbiddenProp MUST fail 403
    await request(app.getHttpServer())
      .post("/api/v1/procurement/stores")
      .set("Authorization", `Bearer ${coordToken}`)
      .set("X-Tenant-Id", uvgTenantId)
      .send({
        propertyId: forbiddenProp.id,
        name: "Unauthorized Store",
        code: `UST-${Date.now()}`,
      })
      .expect(403);

    // 5. Full TOTP MFA lifecycle on the newly invited user
    const setupRes = await request(app.getHttpServer())
      .post("/api/v1/auth/mfa/setup")
      .set("Authorization", `Bearer ${coordToken}`)
      .expect(201);
    const mfaSecret = setupRes.body.data.secret as string;
    expect(mfaSecret).toBeTruthy();

    const enableRes = await request(app.getHttpServer())
      .post("/api/v1/auth/mfa/enable")
      .set("Authorization", `Bearer ${coordToken}`)
      .send({ code: computeTotp(mfaSecret) })
      .expect(201);
    expect(enableRes.body.data.mfaEnabled).toBe(true);
    const firstRecoveryCode = enableRes.body.data.recoveryCodes[0] as string;
    expect(firstRecoveryCode).toBeTruthy();

    // Login without mfaCode must fail with MFA_REQUIRED
    const noMfaRes = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email: inviteEmail, password: invitePassword })
      .expect(401);
    expect(noMfaRes.body.error?.code).toBe("MFA_REQUIRED");

    // Login with recovery code succeeds
    const recLogin = await login(inviteEmail, invitePassword, firstRecoveryCode);
    expect(recLogin.accessToken).toBeTruthy();

    // Regenerate recovery codes with valid TOTP
    const regenRes = await request(app.getHttpServer())
      .post("/api/v1/auth/mfa/recovery-codes")
      .set("Authorization", `Bearer ${recLogin.accessToken}`)
      .send({ code: computeTotp(mfaSecret) })
      .expect(201);
    expect(regenRes.body.data.recoveryCodes.length).toBeGreaterThan(0);

    // Disable MFA cleanly
    const disableRes = await request(app.getHttpServer())
      .post("/api/v1/auth/mfa/disable")
      .set("Authorization", `Bearer ${recLogin.accessToken}`)
      .send({ code: computeTotp(mfaSecret) })
      .expect(201);
    expect(disableRes.body.data.mfaEnabled).toBe(false);
  });

  it("blocks another resident from cancelling someone else's amenity booking", async () => {
    const resident = await login("resident@uvg.example");
    const family = await login("family@uvg.example");
    const tenantId = resident.organisations[0].id;

    // Fetch Emerald amenities
    const myUnits = await request(app.getHttpServer())
      .get("/api/v1/occupants/my-units")
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    const propId = myUnits.body.data[0].property.id as string;

    const amenitiesRes = await request(app.getHttpServer())
      .get(`/api/v1/amenities?propertyId=${propId}`)
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);
    const activeAmenity = (amenitiesRes.body.data as Array<{ id: string; operationalStatus?: string }>).find(
      (a) => !a.operationalStatus || a.operationalStatus === "ACTIVE"
    );
    const amenityId = (activeAmenity ?? amenitiesRes.body.data[0]).id as string;

    const dayOffset = 400 + Math.floor(Math.random() * 300);
    const startsAt = new Date(Date.now() + dayOffset * 86400000);
    startsAt.setUTCHours(10, 0, 0, 0);
    const endsAt = new Date(startsAt.getTime() + 2 * 3600000);

    const bookRes = await request(app.getHttpServer())
      .post("/api/v1/amenities/book")
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        amenityId,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        purpose: "Ownership cancel test",
      })
      .expect(201);
    const bookingId = bookRes.body.data.id as string;

    // Family member (same property, has AMENITY_BOOK, NOT owner or AMENITY_MANAGE) MUST be rejected with 403
    await request(app.getHttpServer())
      .post(`/api/v1/amenities/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${family.accessToken}`)
      .set("X-Tenant-Id", tenantId)
      .expect(403);

    // Owner cancels their own booking successfully
    const cancelRes = await request(app.getHttpServer())
      .post(`/api/v1/amenities/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${resident.accessToken}`)
      .set("X-Tenant-Id", tenantId)
      .expect(201);
    expect(cancelRes.body.data.status).toBe("CANCELLED");
  });

  it("resolves DEPARTMENT scope in JwtAuthGuard to grant scoped property access", async () => {
    const owner = await login("owner@uvg.example");
    const tenantId = owner.organisations[0].id;

    // Look up a seeded department in Apex Tech Business Park
    const dept = await prisma.withPlatform(async (tx) =>
      tx.officeDepartment.findFirst({ where: { tenantId } })
    );
    expect(dept).toBeTruthy();

    // Assign temporary DEPARTMENT scope on a custom role user and verify allowedPropertyIds includes dept.propertyId
    const email = `dept-scope-${Date.now()}@uvg.example`;
    const inviteRes = await request(app.getHttpServer())
      .post("/api/v1/organisations/invitations")
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .set("X-Tenant-Id", tenantId)
      .send({
        email,
        fullName: "Dept Scope Tester",
        roleCode: "DEPT_HEAD",
      })
      .expect(201);

    const acc = await request(app.getHttpServer())
      .post("/api/v1/auth/accept-invitation")
      .send({
        token: inviteRes.body.data.invitationToken,
        password: "DeptScope123!",
        consentAccepted: true,
      })
      .expect(201);

    const userId = acc.body.data.user.id as string;

    // Swap org scope on that assignment to DEPARTMENT scope pointing at dept.id
    await prisma.withPlatform(async (tx) => {
      const assignment = await tx.userRoleAssignment.findFirst({
        where: { tenantId, userId },
      });
      await tx.accessScope.deleteMany({ where: { assignmentId: assignment!.id } });
      await tx.accessScope.create({
        data: {
          tenantId,
          assignmentId: assignment!.id,
          scopeType: ScopeType.DEPARTMENT,
          scopeEntityId: dept!.id,
        },
      });
    });

    const meRes = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${acc.body.data.accessToken}`)
      .set("X-Tenant-Id", tenantId)
      .expect(200);

    expect(meRes.body.data.allowedPropertyIds).toEqual([dept!.propertyId]);
  });
});
