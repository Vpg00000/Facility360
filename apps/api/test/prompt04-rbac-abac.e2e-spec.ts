import crypto from "crypto";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ScopeType, UserStatus } from "@facility360/database";
import { PERMISSIONS, SYSTEM_ROLE_DEFINITIONS } from "@facility360/permissions";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";
import { hashPassword } from "../src/modules/auth/password-policy.util";

describe("Master Prompt 04 — RBAC, ABAC, Scope Isolation, Delegations & Approvals (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const runId = crypto.randomBytes(3).toString("hex");
  const orgSlug = `p04-iam-${runId}`;
  const scSlug = `p04-sc-${runId}`;
  const createdEmails: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.withPlatform(async (tx) => {
      const orgs = await tx.organisation.findMany({
        where: { slug: { in: [orgSlug, scSlug] } },
        select: { id: true },
      });
      const orgIds = orgs.map((o) => o.id);
      if (orgIds.length > 0) {
        await tx.purchaseOrderItem.deleteMany({ where: { tenantId: { in: orgIds } } });
        await tx.purchaseOrder.deleteMany({ where: { tenantId: { in: orgIds } } });
        await tx.workOrder.deleteMany({ where: { tenantId: { in: orgIds } } });
        await tx.complaint.deleteMany({ where: { tenantId: { in: orgIds } } });
        await tx.visitorInvitation.deleteMany({ where: { tenantId: { in: orgIds } } });
        await tx.organisation.deleteMany({ where: { id: { in: orgIds } } });
      }
      if (createdEmails.length > 0) {
        await tx.user.deleteMany({ where: { email: { in: createdEmails } } });
      }
    });
    await app.close();
  });

  function loginAs(identifier: string, password = "Facility360@Demo!") {
    return request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ identifier, password });
  }

  it("verifies all 38 seeded blueprint roles and platform vs tenant role boundaries", async () => {
    const rolesInDb = await prisma.withPlatform((tx) =>
      tx.role.findMany({ where: { tenantId: null, isSystem: true } })
    );
    expect(rolesInDb.length).toBeGreaterThanOrEqual(SYSTEM_ROLE_DEFINITIONS.length);
    for (const def of SYSTEM_ROLE_DEFINITIONS) {
      expect(rolesInDb.some((r) => r.code === def.code)).toBe(true);
    }

    const superAdminLogin = await loginAs("superadmin@facility360.in").expect(200);
    const saToken = superAdminLogin.body.data.accessToken as string;

    const platformRolesRes = await request(app.getHttpServer())
      .get("/api/v1/platform/roles")
      .set("Authorization", `Bearer ${saToken}`)
      .expect(200);
    expect(platformRolesRes.body.data.length).toBe(6);

    // Create a fresh PLATFORM_AUDITOR user and confirm read-only platform access
    const auditorEmail = `p04-aud-${runId}@example.com`;
    createdEmails.push(auditorEmail);
    const auditorPassHash = await hashPassword("AuditorPass!2026");
    await prisma.withPlatform(async (tx) => {
      const auditorRole = await tx.role.findFirst({ where: { tenantId: null, code: "PLATFORM_AUDITOR" } });
      const audUser = await tx.user.create({
        data: {
          email: auditorEmail,
          emailNormalized: auditorEmail,
          emailVerified: true,
          passwordHash: auditorPassHash,
          isPlatformUser: true,
          status: UserStatus.ACTIVE,
          profile: { create: { fullName: "Platform Auditor E2E" } },
        },
      });
      const ura = await tx.userRoleAssignment.create({
        data: { userId: audUser.id, roleId: auditorRole!.id },
      });
      await tx.accessScope.create({
        data: { assignmentId: ura.id, scopeType: ScopeType.PLATFORM },
      });
    });

    const audLogin = await loginAs(auditorEmail, "AuditorPass!2026").expect(200);
    const audToken = audLogin.body.data.accessToken as string;

    // Auditor can inspect platform audit logs (200)
    await request(app.getHttpServer())
      .get("/api/v1/platform/audit-logs")
      .set("Authorization", `Bearer ${audToken}`)
      .expect(200);

    // Auditor CANNOT manage platform plans or suspend users (403 INSUFFICIENT_PERMISSIONS)
    await request(app.getHttpServer())
      .post(`/api/v1/platform/users/${superAdminLogin.body.data.user.id}/suspend`)
      .set("Authorization", `Bearer ${audToken}`)
      .send({ reason: "Forbidden test" })
      .expect(403);
  });

  it("supports custom roles, cloning, immutable system role protection, and anti-escalation controls", async () => {
    const ownerEmail = `p04-owner-${runId}@example.com`;
    const opsEmail = `p04-ops-${runId}@example.com`;
    createdEmails.push(ownerEmail, opsEmail);

    const reg = await request(app.getHttpServer())
      .post("/api/v1/auth/register-organisation")
      .send({
        organisationName: `P04 IAM Org ${runId}`,
        slug: orgSlug,
        orgType: "FM_COMPANY",
        ownerFullName: "P04 Org Owner",
        ownerEmail,
        password: "OwnerStrongPass!2026",
        consentAccepted: true,
      })
      .expect(201);

    const tenantId = reg.body.data.organisation.id as string;
    const ownerLogin = await loginAs(ownerEmail, "OwnerStrongPass!2026").expect(200);
    const ownerToken = ownerLogin.body.data.accessToken as string;

    // Tenant admin CANNOT hit platform endpoints (403)
    await request(app.getHttpServer())
      .get("/api/v1/platform/roles")
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(403);

    // Permission catalogue grouped by module works
    const permRes = await request(app.getHttpServer())
      .get("/api/v1/organisations/permissions")
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    expect(Object.keys(permRes.body.data.groupedByModule).length).toBeGreaterThanOrEqual(8);

    // Cannot modify immutable system role
    const rolesRes = await request(app.getHttpServer())
      .get("/api/v1/organisations/roles")
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    const sysPropMgr = rolesRes.body.data.find((r: { code: string }) => r.code === "PROPERTY_MANAGER");
    expect(sysPropMgr).toBeTruthy();

    await request(app.getHttpServer())
      .patch(`/api/v1/organisations/roles/${sysPropMgr.id}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Hijacked Name" })
      .expect(403);

    // Clone system role into custom tenant role, edit it, and inspect detail
    const clonedRes = await request(app.getHttpServer())
      .post(`/api/v1/organisations/roles/${sysPropMgr.id}/clone`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        code: `NIGHT_SUP_${runId}`.toUpperCase(),
        name: "Night Shift Supervisor",
      })
      .expect(201);
    const customRoleId = clonedRes.body.data.id as string;
    const customRoleCode = clonedRes.body.data.code as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/organisations/roles/${customRoleId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Night Shift Operations Lead",
        permissionCodes: [
          PERMISSIONS.PROPERTY_READ,
          PERMISSIONS.ORG_ROLES_MANAGE,
          PERMISSIONS.ORG_MEMBERS_MANAGE,
          PERMISSIONS.WORK_ORDER_READ,
        ],
      })
      .expect(200);

    // Create secondary non-owner admin user holding this custom role (no FINANCE_REFUND, no ORG_OWNER)
    const opsPass = await hashPassword("OpsPassphrase!2026");
    let opsMemberId = "";
    await prisma.withPlatform(async (tx) => {
      const opsUser = await tx.user.create({
        data: {
          email: opsEmail,
          emailNormalized: opsEmail,
          emailVerified: true,
          passwordHash: opsPass,
          status: UserStatus.ACTIVE,
          profile: { create: { fullName: "Ops Delegated Admin" } },
        },
      });
      const mem = await tx.organisationMember.create({
        data: { tenantId, userId: opsUser.id, memberType: "STAFF", status: UserStatus.ACTIVE },
      });
      opsMemberId = mem.id;
      const ura = await tx.userRoleAssignment.create({
        data: { tenantId, userId: opsUser.id, roleId: customRoleId },
      });
      await tx.accessScope.create({
        data: { tenantId, assignmentId: ura.id, scopeType: ScopeType.ORGANISATION, scopeEntityId: tenantId },
      });
    });

    const opsLogin = await loginAs(opsEmail, "OpsPassphrase!2026").expect(200);
    const opsToken = opsLogin.body.data.accessToken as string;

    // Privilege escalation check 1: Ops Admin CANNOT assign ORG_OWNER to themselves
    await request(app.getHttpServer())
      .post(`/api/v1/organisations/members/${opsMemberId}/roles`)
      .set("Authorization", `Bearer ${opsToken}`)
      .send({ roleCode: "ORG_OWNER", scopeType: "ORGANISATION" })
      .expect(403);

    // Privilege escalation check 2: Ops Admin CANNOT create custom role with FINANCE_REFUND they do not hold
    await request(app.getHttpServer())
      .post("/api/v1/organisations/roles")
      .set("Authorization", `Bearer ${opsToken}`)
      .send({
        code: `ESC_FIN_${runId}`.toUpperCase(),
        name: "Escalated Finance",
        tier: "ORGANISATION",
        permissionCodes: [PERMISSIONS.FINANCE_REFUND],
      })
      .expect(403);

    // Ops Admin CANNOT create PLATFORM_ role
    await request(app.getHttpServer())
      .post("/api/v1/organisations/roles")
      .set("Authorization", `Bearer ${opsToken}`)
      .send({
        code: "PLATFORM_HACK",
        name: "Platform Hack",
        tier: "ORGANISATION",
        permissionCodes: [PERMISSIONS.PROPERTY_READ],
      })
      .expect(403);

    // Owner inspects User Access Overview, then deactivates custom role -> cache invalidates!
    const overviewRes = await request(app.getHttpServer())
      .get(`/api/v1/organisations/members/${opsMemberId}/access-overview`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);
    expect(overviewRes.body.data.effective.roles).toContain(customRoleCode);

    await request(app.getHttpServer())
      .delete(`/api/v1/organisations/roles/${customRoleId}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    // Subsequent call by ops user loses ORG_ROLES_MANAGE immediately (403)!
    await request(app.getHttpServer())
      .get("/api/v1/organisations/roles")
      .set("Authorization", `Bearer ${opsToken}`)
      .expect(403);
  });

  it("enforces UNIT scope on residents, department scope on DEPT_HEAD, technician WO locks, delegations, and SoD approvals", async () => {
    const ownerEmail = `p04-scowner-${runId}@example.com`;
    const res1Email = `p04-res1-${runId}@example.com`;
    const res2Email = `p04-res2-${runId}@example.com`;
    const proc1Email = `p04-proc1-${runId}@example.com`;
    const proc2Email = `p04-proc2-${runId}@example.com`;
    const techEmail = `p04-tech-${runId}@example.com`;
    createdEmails.push(ownerEmail, res1Email, res2Email, proc1Email, proc2Email, techEmail);

    const scReg = await request(app.getHttpServer())
      .post("/api/v1/auth/register-organisation")
      .send({
        organisationName: `P04 Scoped Org ${runId}`,
        slug: scSlug,
        orgType: "FM_COMPANY",
        ownerFullName: "P04 Scope Owner",
        ownerEmail,
        password: "OwnerStrongPass!2026",
        consentAccepted: true,
      })
      .expect(201);

    const ownerLogin = await loginAs(ownerEmail, "OwnerStrongPass!2026").expect(200);
    const ownerToken = ownerLogin.body.data.accessToken as string;
    const tenantId = scReg.body.data.organisation.id as string;

    // Provision Property A (2 units) and Property B (1 unit) + Client + Vendor
    const propARes = await request(app.getHttpServer())
      .post("/api/v1/properties")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        name: "Tower Alpha",
        code: `TA_${runId}`,
        categoryCode: "RESIDENTIAL",
        addressLine1: "1 Alpha Rd",
        city: "Lucknow",
        state: "Uttar Pradesh",
        postalCode: "226001",
      })
      .expect(201);
    const propAId = propARes.body.data.id as string;

    const bldgARes = await request(app.getHttpServer())
      .post("/api/v1/properties/buildings")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ propertyId: propAId, name: "Block A", code: "BLK_A", totalFloors: 2 })
      .expect(201);
    const floorARes = await request(app.getHttpServer())
      .post("/api/v1/properties/floors")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ buildingId: bldgARes.body.data.id, floorNumber: 1, label: "Floor 1" })
      .expect(201);

    const u204 = await request(app.getHttpServer())
      .post("/api/v1/properties/units")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ floorId: floorARes.body.data.id, unitNumber: "204", unitType: "APARTMENT" })
      .expect(201);
    const u205 = await request(app.getHttpServer())
      .post("/api/v1/properties/units")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ floorId: floorARes.body.data.id, unitNumber: "205", unitType: "APARTMENT" })
      .expect(201);

    // Onboard Residents to Unit 204 and Unit 205 -> must receive ScopeType.UNIT!
    const occ204 = await request(app.getHttpServer())
      .post("/api/v1/occupants")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        propertyId: propAId,
        unitId: u204.body.data.id,
        fullName: "Resident 204",
        email: res1Email,
        phone: `+9198${crypto.randomInt(10000000, 99999999)}`,
        occupancyRole: "RESIDENT",
      })
      .expect(201);
    const occ205 = await request(app.getHttpServer())
      .post("/api/v1/occupants")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        propertyId: propAId,
        unitId: u205.body.data.id,
        fullName: "Resident 205",
        email: res2Email,
        phone: `+9197${crypto.randomInt(10000000, 99999999)}`,
        occupancyRole: "TENANT",
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/auth/activation/complete")
      .send({ token: occ204.body.data.devActivationToken, password: "Res204Strong!2026", consentAccepted: true })
      .expect(200);
    await request(app.getHttpServer())
      .post("/api/v1/auth/activation/complete")
      .send({ token: occ205.body.data.devActivationToken, password: "Res205Strong!2026", consentAccepted: true })
      .expect(200);

    const res1Login = await loginAs(res1Email, "Res204Strong!2026").expect(200);
    const res1Token = res1Login.body.data.accessToken as string;
    const res2Login = await loginAs(res2Email, "Res205Strong!2026").expect(200);
    const res2Token = res2Login.body.data.accessToken as string;

    // Confirm Unit 204 resident has allowedUnitIds = [u204] (NOT null property-wide!)
    expect(res1Login.body.data.accessToken).toBeTruthy();
    const res1Me = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${res1Token}`)
      .expect(200);
    expect(res1Me.body.data.allowedUnitIds).toEqual([u204.body.data.id]);

    // Resident 205 files a private complaint + invites a visitor
    await request(app.getHttpServer())
      .post("/api/v1/complaints")
      .set("Authorization", `Bearer ${res2Token}`)
      .send({
        propertyId: propAId,
        unitId: u205.body.data.id,
        title: "PrivateSafeLeak205",
        description: "Bedroom AC leak details",
        priority: "MEDIUM",
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/visitors")
      .set("Authorization", `Bearer ${res2Token}`)
      .send({
        propertyId: propAId,
        unitId: u205.body.data.id,
        visitorName: "Guest205Secret",
        visitorPhone: "+919111222333",
        purpose: "Family visit",
        validFrom: new Date(Date.now() - 3600_000).toISOString(),
        validTo: new Date(Date.now() + 7200_000).toISOString(),
      })
      .expect(201);

    // Search by Resident 204 MUST NOT return Resident 205's complaint or visitor phone!
    const sComplaint = await request(app.getHttpServer())
      .get("/api/v1/search?q=PrivateSafeLeak205")
      .set("Authorization", `Bearer ${res1Token}`)
      .expect(200);
    expect(sComplaint.body.data.groups).toHaveLength(0);

    const sVisitor = await request(app.getHttpServer())
      .get("/api/v1/search?q=Guest205Secret")
      .set("Authorization", `Bearer ${res1Token}`)
      .expect(200);
    expect(sVisitor.body.data.groups).toHaveLength(0);

    // Create 2 Procurement Managers for Approval Authority + Segregation of Duties tests
    const procPass = await hashPassword("ProcStrong!2026");
    let proc1Id = "";
    let proc2Id = "";
    await prisma.withPlatform(async (tx) => {
      const procRole = await tx.role.findFirst({ where: { tenantId: null, code: "ORG_PROCUREMENT_MANAGER" } });
      for (const [idx, em] of [proc1Email, proc2Email].entries()) {
        const u = await tx.user.create({
          data: {
            email: em,
            emailNormalized: em,
            emailVerified: true,
            passwordHash: procPass,
            status: UserStatus.ACTIVE,
            profile: { create: { fullName: `Procurement ${idx + 1}` } },
          },
        });
        if (idx === 0) proc1Id = u.id;
        else proc2Id = u.id;
        await tx.organisationMember.create({
          data: { tenantId, userId: u.id, memberType: "STAFF", status: UserStatus.ACTIVE },
        });
        const ura = await tx.userRoleAssignment.create({
          data: { tenantId, userId: u.id, roleId: procRole!.id },
        });
        await tx.accessScope.create({
          data: { tenantId, assignmentId: ura.id, scopeType: ScopeType.ORGANISATION, scopeEntityId: tenantId },
        });
      }
    });

    // Configure ABAC Approval Authority Rule: maxAmountInr = 10000, preventSelfApproval = true
    await request(app.getHttpServer())
      .put("/api/v1/organisations/approval-rules")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        module: "PROCUREMENT",
        action: "APPROVE",
        minAmountInr: 0,
        maxAmountInr: 10000,
        requiredRoleCode: "ORG_PROCUREMENT_MANAGER",
        requiredPermission: PERMISSIONS.PROCUREMENT_APPROVE,
        preventSelfApproval: true,
      })
      .expect(200);

    const proc1Token = (await loginAs(proc1Email, "ProcStrong!2026").expect(200)).body.data.accessToken as string;
    const proc2Token = (await loginAs(proc2Email, "ProcStrong!2026").expect(200)).body.data.accessToken as string;

    // Seed vendor + store + item directly under tenant for clean PO test
    const { vendorId, storeId, itemId } = await prisma.withTenant(tenantId, async (tx) => {
      const vendor = await tx.vendor.create({
        data: {
          tenantId,
          name: "Clean Supplies Co",
          category: "ELECTRICAL",
          contactName: "Vendor Contact",
          contactEmail: `vendor-${runId}@example.com`,
        },
      });
      const store = await tx.inventoryStore.create({
        data: {
          tenantId,
          propertyId: propAId,
          name: "Main Store A",
          code: `STR-${runId}`,
        },
      });
      const item = await tx.inventoryItem.create({
        data: {
          tenantId,
          sku: `SKU-${runId}`,
          name: "LED Panel",
          category: "ELECTRICAL",
          hsnCode: "8539",
          uom: "PCS",
        },
      });
      return { vendorId: vendor.id, storeId: store.id, itemId: item.id };
    });

    const poSmall = await request(app.getHttpServer())
      .post("/api/v1/procurement/purchase-orders")
      .set("Authorization", `Bearer ${proc1Token}`)
      .send({
        vendorId,
        storeId,
        propertyId: propAId,
        items: [{ itemId, quantity: 2, unitPriceInr: 2500 }], // ₹5,000
      })
      .expect(201);

    const poBig = await request(app.getHttpServer())
      .post("/api/v1/procurement/purchase-orders")
      .set("Authorization", `Bearer ${proc1Token}`)
      .send({
        vendorId,
        storeId,
        propertyId: propAId,
        items: [{ itemId, quantity: 10, unitPriceInr: 2500 }], // ₹25,000 (> ₹10,000 limit)
      })
      .expect(201);

    // Segregation of duties: proc1 CANNOT approve their own ₹5,000 PO (403 SEGREGATION_OF_DUTIES_VIOLATION)
    const sodErr = await request(app.getHttpServer())
      .post(`/api/v1/procurement/purchase-orders/${poSmall.body.data.id}/approve`)
      .set("Authorization", `Bearer ${proc1Token}`)
      .expect(403);
    expect(sodErr.body.error.code).toBe("SEGREGATION_OF_DUTIES_VIOLATION");

    // Threshold limit: proc2 CANNOT approve ₹25,000 PO above ₹10,000 tier (403 APPROVAL_AUTHORITY_DENIED)
    const tierErr = await request(app.getHttpServer())
      .post(`/api/v1/procurement/purchase-orders/${poBig.body.data.id}/approve`)
      .set("Authorization", `Bearer ${proc2Token}`)
      .expect(403);
    expect(tierErr.body.error.code).toBe("APPROVAL_AUTHORITY_DENIED");

    // Valid SoD approval within limit: proc2 CAN approve proc1's ₹5,000 PO!
    await request(app.getHttpServer())
      .post(`/api/v1/procurement/purchase-orders/${poSmall.body.data.id}/approve`)
      .set("Authorization", `Bearer ${proc2Token}`)
      .expect(201);

    // Time-bound Delegation + immediate Redis invalidation test
    // Owner delegates FINANCE_INVOICE_APPROVE temporarily to proc2
    const delRes = await request(app.getHttpServer())
      .post("/api/v1/organisations/delegations")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        delegateUserId: proc2Id,
        permissionCodes: [PERMISSIONS.FINANCE_INVOICE_APPROVE],
        scopeType: "PROPERTY",
        scopeEntityId: propAId,
        reason: "Month-end invoice cover",
        endsAt: new Date(Date.now() + 3600_000).toISOString(),
      })
      .expect(201);

    const meAfterDel = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${proc2Token}`)
      .expect(200);
    expect(meAfterDel.body.data.permissions).toContain(PERMISSIONS.FINANCE_INVOICE_APPROVE);
    expect(meAfterDel.body.data.delegationCount).toBe(1);

    // Revoking delegation immediately revokes permission in Redis cache too
    await request(app.getHttpServer())
      .delete(`/api/v1/organisations/delegations/${delRes.body.data.id}`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .expect(200);

    const meAfterRevoke = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${proc2Token}`)
      .expect(200);
    expect(meAfterRevoke.body.data.permissions).not.toContain(PERMISSIONS.FINANCE_INVOICE_APPROVE);
    expect(meAfterRevoke.body.data.delegationCount).toBe(0);

    // Department Head scope test (Dept A vs Dept B) + Technician WO reassignment block
    const deptA = await request(app.getHttpServer())
      .post("/api/v1/workplace/departments")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ propertyId: propAId, name: "Maint Dept", code: `DEP_A_${runId}` })
      .expect(201);
    const deptB = await request(app.getHttpServer())
      .post("/api/v1/workplace/departments")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ propertyId: propAId, name: "Finance Dept", code: `DEP_B_${runId}` })
      .expect(201);

    const deptPass = await hashPassword("DeptHead!2026");
    const deptHeadEmail = `p04-dh-${runId}@example.com`;
    createdEmails.push(deptHeadEmail);
    await prisma.withPlatform(async (tx) => {
      const dhRole = await tx.role.findFirst({ where: { tenantId: null, code: "DEPT_HEAD" } });
      const oaRole = await tx.role.findFirst({ where: { tenantId: null, code: "OFFICE_ADMIN" } });
      const dh = await tx.user.create({
        data: {
          email: deptHeadEmail,
          emailNormalized: deptHeadEmail,
          emailVerified: true,
          passwordHash: deptPass,
          status: UserStatus.ACTIVE,
          profile: { create: { fullName: "Dept A Head" } },
        },
      });
      await tx.organisationMember.create({
        data: { tenantId, userId: dh.id, memberType: "OCCUPANT", status: UserStatus.ACTIVE },
      });
      // Give WORKPLACE_MANAGE + DEPARTMENT scope for deptA only
      const ura1 = await tx.userRoleAssignment.create({
        data: { tenantId, userId: dh.id, roleId: dhRole!.id },
      });
      await tx.accessScope.create({
        data: { tenantId, assignmentId: ura1.id, scopeType: ScopeType.DEPARTMENT, scopeEntityId: deptA.body.data.id },
      });
      const ura2 = await tx.userRoleAssignment.create({
        data: { tenantId, userId: dh.id, roleId: oaRole!.id },
      });
      await tx.accessScope.create({
        data: { tenantId, assignmentId: ura2.id, scopeType: ScopeType.DEPARTMENT, scopeEntityId: deptA.body.data.id },
      });
    });

    const dhToken = (await loginAs(deptHeadEmail, "DeptHead!2026").expect(200)).body.data.accessToken as string;
    await request(app.getHttpServer())
      .post("/api/v1/workplace/workstations")
      .set("Authorization", `Bearer ${dhToken}`)
      .send({ propertyId: propAId, departmentId: deptA.body.data.id, deskCode: `D-A-${runId}` })
      .expect(201);
    await request(app.getHttpServer())
      .post("/api/v1/workplace/workstations")
      .set("Authorization", `Bearer ${dhToken}`)
      .send({ propertyId: propAId, departmentId: deptB.body.data.id, deskCode: `D-B-${runId}` })
      .expect(403);

    // Technician assignedToId anti-reassignment check
    const techPass = await hashPassword("TechPass!2026");
    let techId = "";
    await prisma.withPlatform(async (tx) => {
      const tRole = await tx.role.findFirst({ where: { tenantId: null, code: "TECHNICIAN" } });
      const tu = await tx.user.create({
        data: {
          email: techEmail,
          emailNormalized: techEmail,
          emailVerified: true,
          passwordHash: techPass,
          status: UserStatus.ACTIVE,
          profile: { create: { fullName: "Tech E2E" } },
        },
      });
      techId = tu.id;
      await tx.organisationMember.create({
        data: { tenantId, userId: tu.id, memberType: "WORKFORCE", status: UserStatus.ACTIVE },
      });
      const ura = await tx.userRoleAssignment.create({
        data: { tenantId, userId: tu.id, roleId: tRole!.id },
      });
      await tx.accessScope.create({
        data: { tenantId, assignmentId: ura.id, scopeType: ScopeType.PROPERTY, scopeEntityId: propAId },
      });
    });

    const woRes = await request(app.getHttpServer())
      .post("/api/v1/work-orders")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({
        propertyId: propAId,
        title: "Repair Pump",
        description: "Check pump seal",
        priority: "MEDIUM",
        assignedToId: techId,
      })
      .expect(201);

    const techToken = (await loginAs(techEmail, "TechPass!2026").expect(200)).body.data.accessToken as string;
    const woErr = await request(app.getHttpServer())
      .patch(`/api/v1/work-orders/${woRes.body.data.id}`)
      .set("Authorization", `Bearer ${techToken}`)
      .send({ status: "IN_PROGRESS", assignedToId: proc1Id })
      .expect(403);
    expect(woErr.body.error.code).toBe("WO_REASSIGN_DENIED");
    expect(proc1Id).toBeTruthy();
  });
});
