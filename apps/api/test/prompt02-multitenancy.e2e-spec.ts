import crypto from "crypto";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  extractSubdomainSlug,
  isPlatformHost,
  isReservedDomain,
  isReservedSlug,
  normalizeHost,
} from "@facility360/tenancy";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";
import { TenantDomainService } from "../src/modules/organisations/tenant-domain.service";

describe("Master Prompt 02 — Multi-Tenant SaaS, Lifecycle, Hierarchy, Domains & RLS (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let domainService: TenantDomainService;
  const runId = crypto.randomBytes(3).toString("hex");
  const createdOrgIds: string[] = [];
  const createdUserEmails: string[] = [];
  const createdDomainIds: string[] = [];
  const createdBranchIds: string[] = [];
  const createdBuIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    await app.init();
    prisma = app.get(PrismaService);
    domainService = app.get(TenantDomainService);
  });

  afterAll(async () => {
    // Cleanup synthetic test records cleanly
    await prisma.withPlatform(async (tx) => {
      if (createdDomainIds.length > 0) {
        await tx.tenantDomain.deleteMany({ where: { id: { in: createdDomainIds } } });
      }
      if (createdBranchIds.length > 0) {
        await tx.organisationBranch.deleteMany({ where: { id: { in: createdBranchIds } } });
      }
      if (createdBuIds.length > 0) {
        await tx.businessUnit.deleteMany({ where: { id: { in: createdBuIds } } });
      }
      if (createdOrgIds.length > 0) {
        await tx.organisation.deleteMany({ where: { id: { in: createdOrgIds } } });
      }
      if (createdUserEmails.length > 0) {
        await tx.user.deleteMany({ where: { email: { in: createdUserEmails } } });
      }
    });
    await app.close();
  });

  async function login(email: string, password = "Facility360@Demo!") {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password })
      .expect(200);
    return res.body.data as {
      accessToken: string;
      refreshToken: string;
      user: { id: string; email: string };
      organisations: Array<{ id: string; slug: string; name: string; status: string }>;
    };
  }

  it("validates reserved slugs, hosts, subdomains, and custom domain guards", () => {
    expect(isReservedSlug("admin")).toBe(true);
    expect(isReservedSlug("billing")).toBe(true);
    expect(isReservedSlug("acme-ifm")).toBe(false);
    expect(normalizeHost("Evil.Com:3000/../../etc")).toBeNull();
    expect(normalizeHost("UVG.360FACILITY.COM:443")).toBe("uvg.360facility.com");
    expect(isPlatformHost("app.360facility.com", "360facility.com")).toBe(true);
    expect(isPlatformHost("uvg.360facility.com", "360facility.com")).toBe(false);
    expect(extractSubdomainSlug("uvg.360facility.com", "360facility.com")).toBe("uvg");
    expect(extractSubdomainSlug("admin.360facility.com", "360facility.com")).toBeNull();
    expect(isReservedDomain("test.360facility.com", "360facility.com")).toBe(true);
    expect(isReservedDomain("portal.clientco.com", "360facility.com")).toBe(false);
  });

  it("executes multi-step registration draft, KYC S3 upload, platform review & suspension blocking", async () => {
    const slug = `p02-review-${runId}`;
    const ownerEmail = `p02-owner-${runId}@example.com`;
    createdUserEmails.push(ownerEmail);

    // 1. Save draft & verify email
    const draftRes = await request(app.getHttpServer())
      .post("/api/v1/auth/registration-drafts")
      .send({
        organisationName: "Prompt02 Logistics Park",
        slug,
        orgType: "WAREHOUSE_LOGISTICS",
        ownerEmail,
        payload: { organisationName: "Prompt02 Logistics Park", slug, ownerEmail },
      })
      .expect(201);
    const draftToken = draftRes.body.data.draftToken as string;
    expect(draftToken).toBeTruthy();

    await request(app.getHttpServer())
      .get(`/api/v1/auth/registration-drafts/current?token=${encodeURIComponent(draftToken)}`)
      .expect(200);

    const codeRes = await request(app.getHttpServer())
      .post("/api/v1/auth/registration-drafts/send-verification")
      .send({ draftToken })
      .expect(201);
    const previewCode = codeRes.body.data.devPreviewCode as string;
    expect(previewCode).toMatch(/^\d{6}$/);

    const verifyRes = await request(app.getHttpServer())
      .post("/api/v1/auth/registration-drafts/verify-email")
      .send({ draftToken, code: previewCode })
      .expect(201);
    expect(verifyRes.body.data.emailVerified).toBe(true);

    // 2. Register with submitForReview = true -> PENDING_VERIFICATION
    const regRes = await request(app.getHttpServer())
      .post("/api/v1/auth/register-organisation")
      .send({
        organisationName: "Prompt02 Logistics Park",
        slug,
        orgType: "WAREHOUSE_LOGISTICS",
        draftToken,
        submitForReview: true,
        ownerFullName: "P02 Owner",
        ownerEmail,
        password: "Password123!",
        consentAccepted: true,
      })
      .expect(201);

    const orgId = regRes.body.data.organisation.id as string;
    createdOrgIds.push(orgId);
    expect(regRes.body.data.organisation.status).toBe("PENDING_VERIFICATION");

    const ownerLogin = await login(ownerEmail, "Password123!");

    // Operational route (/properties) is BLOCKED while PENDING_VERIFICATION!
    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${ownerLogin.accessToken}`)
      .expect(403);

    // Onboarding status route IS allowed (@AllowRestrictedTenant)
    const statusRes = await request(app.getHttpServer())
      .get("/api/v1/organisations/current/onboarding-status")
      .set("Authorization", `Bearer ${ownerLogin.accessToken}`)
      .expect(200);
    expect(statusRes.body.data.organisation.status).toBe("PENDING_VERIFICATION");
    expect(statusRes.body.data.domains.some((d: { domain: string }) => d.domain.startsWith(`${slug}.`))).toBe(true);

    // 3. Upload real PDF magic bytes via S3 presign/confirm and link KYC document
    const pdfBytes = Buffer.from("%PDF-1.4\n%Facility360 KYC Test\n%%EOF\n");
    const presignRes = await request(app.getHttpServer())
      .post("/api/v1/storage/presign")
      .set("Authorization", `Bearer ${ownerLogin.accessToken}`)
      .send({
        category: "ORG_KYC_DOCUMENT",
        fileName: "incorporation.pdf",
        mimeType: "application/pdf",
        sizeBytes: pdfBytes.length,
      })
      .expect(201);

    const putResp = await fetch(presignRes.body.data.presignedUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/pdf" },
      body: pdfBytes,
    });
    expect(putResp.ok).toBe(true);

    const confirmRes = await request(app.getHttpServer())
      .post("/api/v1/storage/confirm")
      .set("Authorization", `Bearer ${ownerLogin.accessToken}`)
      .send({
        objectKey: presignRes.body.data.objectKey,
        entityType: "organisation_kyc_documents",
        entityId: orgId,
      })
      .expect(201);

    const kycRes = await request(app.getHttpServer())
      .post("/api/v1/organisations/kyc-documents")
      .set("Authorization", `Bearer ${ownerLogin.accessToken}`)
      .send({
        docType: "CERTIFICATE_OF_INCORPORATION",
        title: "COI Prompt02",
        mediaAttachmentId: confirmRes.body.data.id,
        objectKey: presignRes.body.data.objectKey,
        fileName: "incorporation.pdf",
        mimeType: "application/pdf",
        sizeBytes: pdfBytes.length,
      })
      .expect(201);
    const kycDocId = kycRes.body.data.id as string;

    // Cross-tenant isolation: Horizon owner CANNOT download or delete Prompt02 KYC doc
    const horizonAuth = await login("owner@horizon.example");
    await request(app.getHttpServer())
      .get(`/api/v1/organisations/kyc-documents/${kycDocId}/download`)
      .set("Authorization", `Bearer ${horizonAuth.accessToken}`)
      .expect(404);

    // 4. Platform Super Admin reviews KYC document & approves organisation
    const superAdmin = await login("superadmin@facility360.in");
    await request(app.getHttpServer())
      .get("/api/v1/platform/applications")
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/platform/kyc-documents/${kycDocId}/review`)
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ status: "APPROVED", reviewNotes: "Verified MCA COI" })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/platform/organisations/${orgId}/lifecycle`)
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ action: "APPROVE", reason: "KYC Complete" })
      .expect(201);

    // Operational access now SUCCEEDS!
    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${ownerLogin.accessToken}`)
      .expect(200);

    // 5. Platform suspends org -> existing token MUST be rejected EVEN WITHOUT X-Tenant-Id!
    await request(app.getHttpServer())
      .post(`/api/v1/platform/organisations/${orgId}/lifecycle`)
      .set("Authorization", `Bearer ${superAdmin.accessToken}`)
      .send({ action: "SUSPEND", reason: "Compliance hold test" })
      .expect(201);

    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Authorization", `Bearer ${ownerLogin.accessToken}`)
      .expect(403);
  });

  it("fixes acceptInvitation multi-property same-role AccessScope defect and supports org switching + logout sid check", async () => {
    const uvgOwner = await login("owner@uvg.example");
    const horizonOwner = await login("owner@horizon.example");
    const uvgId = uvgOwner.organisations[0].id;
    const horizonId = horizonOwner.organisations[0].id;

    // Fetch two UVG properties
    const uvgProps = await prisma.withTenant(uvgId, (tx) =>
      tx.property.findMany({ where: { tenantId: uvgId, deletedAt: null }, take: 2 })
    );
    expect(uvgProps.length).toBeGreaterThanOrEqual(2);
    const prop1 = uvgProps[0];
    const prop2 = uvgProps[1];

    const multiEmail = `multi-mgr-${runId}@example.com`;
    createdUserEmails.push(multiEmail);

    // Invite 1: PROPERTY_MANAGER on UVG Property 1
    const inv1 = await request(app.getHttpServer())
      .post("/api/v1/organisations/invitations")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .set("X-Tenant-Id", uvgId)
      .send({
        email: multiEmail,
        fullName: "Multi Property Mgr",
        roleCode: "PROPERTY_MANAGER",
        scopeType: "PROPERTY",
        propertyId: prop1.id,
      })
      .expect(201);

    const acc1 = await request(app.getHttpServer())
      .post("/api/v1/auth/accept-invitation")
      .send({
        token: inv1.body.data.invitationToken,
        password: "Password123!",
        consentAccepted: true,
      })
      .expect(201);

    // Invite 2: SAME role (PROPERTY_MANAGER) on UVG Property 2 (previously dropped silently!)
    const inv2 = await request(app.getHttpServer())
      .post("/api/v1/organisations/invitations")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .set("X-Tenant-Id", uvgId)
      .send({
        email: multiEmail,
        fullName: "Multi Property Mgr",
        roleCode: "PROPERTY_MANAGER",
        scopeType: "PROPERTY",
        propertyId: prop2.id,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/auth/accept-invitation")
      .send({
        token: inv2.body.data.invitationToken,
        consentAccepted: true,
      })
      .expect(201);

    // Verify user now sees BOTH prop1 AND prop2 via GET /auth/me
    const meMulti = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${acc1.body.data.accessToken}`)
      .expect(200);
    expect(meMulti.body.data.allowedPropertyIds).toContain(prop1.id);
    expect(meMulti.body.data.allowedPropertyIds).toContain(prop2.id);

    // Invite 3: Horizon Realty Group -> user now belongs to TWO independent organisations
    const invHorizon = await request(app.getHttpServer())
      .post("/api/v1/organisations/invitations")
      .set("Authorization", `Bearer ${horizonOwner.accessToken}`)
      .set("X-Tenant-Id", horizonId)
      .send({
        email: multiEmail,
        fullName: "Multi Property Mgr",
        roleCode: "ORG_OPS_MANAGER",
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/auth/accept-invitation")
      .send({
        token: invHorizon.body.data.invitationToken,
        consentAccepted: true,
      })
      .expect(201);

    // Switch organisation via /auth/switch-organisation -> revokes old sid & binds new sid to Horizon
    const switched = await request(app.getHttpServer())
      .post("/api/v1/auth/switch-organisation")
      .set("Authorization", `Bearer ${acc1.body.data.accessToken}`)
      .send({ tenantId: horizonId })
      .expect(200);

    expect(switched.body.data.activeTenantId).toBe(horizonId);

    // Old access token whose sid was revoked must now get 401 SESSION_REVOKED!
    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${acc1.body.data.accessToken}`)
      .expect(401);

    // New switched access token sees Horizon as active without even passing X-Tenant-Id
    const meSwitched = await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${switched.body.data.accessToken}`)
      .expect(200);
    expect(meSwitched.body.data.activeTenantId).toBe(horizonId);
  });

  it("enforces host resolution security, blocks spoofed/unverified hosts, and tests DNS TXT verification honestly", async () => {
    const uvgOwner = await login("owner@uvg.example");
    const uvgId = uvgOwner.organisations[0].id;
    const horizonOwner = await login("owner@horizon.example");
    const horizonId = horizonOwner.organisations[0].id;

    // 1. Unknown spoofed host rejected
    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Host", "spoofed-evil.attacker.com")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(403);

    // 2. Host matches uvg.360facility.com while X-Tenant-Id tries to spoof Horizon -> 403 mismatch
    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Host", "uvg.360facility.com")
      .set("X-Tenant-Id", horizonId)
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(403);

    // 3. Registered subdomain resolves tenant cleanly when user is a member
    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Host", "uvg.360facility.com")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(200);

    // 4. Custom domain DNS challenge: real lookup fails honestly (no fake active!), stubbed matching TXT passes to VERIFIED
    const customHostname = `portal-${runId}.testclient.invalid`;
    const addRes = await request(app.getHttpServer())
      .post("/api/v1/organisations/domains")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .set("X-Tenant-Id", uvgId)
      .send({ domain: customHostname })
      .expect(201);
    const domainId = addRes.body.data.domain.id as string;
    createdDomainIds.push(domainId);
    const challengeVal = addRes.body.data.dnsChallenge.value as string;

    // Unverified custom domain cannot serve tenant requests
    await request(app.getHttpServer())
      .get("/api/v1/properties")
      .set("Host", customHostname)
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .expect(403);

    // Live DNS verification against .invalid TLD fails honestly
    const failedVerify = await request(app.getHttpServer())
      .post(`/api/v1/organisations/domains/${domainId}/verify`)
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .set("X-Tenant-Id", uvgId)
      .expect(201);
    expect(failedVerify.body.data.verificationStatus).toBe("FAILED");
    expect(failedVerify.body.data.lastError).toBeTruthy();

    // Verify challenge validation logic with matching TXT answer (token never stored in plaintext!)
    const dbDomain = await prisma.withTenant(uvgId, (tx) =>
      tx.tenantDomain.findUnique({ where: { id: domainId } })
    );
    expect(dbDomain?.verificationTokenHash).not.toBe(challengeVal);

    const verified = await domainService.verifyCustomDomain(
      {
        userId: uvgOwner.user.id,
        email: uvgOwner.user.email,
        fullName: "UVG Owner",
        isPlatformUser: false,
        activeTenantId: uvgId,
        activePropertyId: null,
        roles: ["ORG_OWNER"],
        permissions: ["org:domains:manage"],
        allowedPropertyIds: null,
        allowedBusinessUnitIds: null,
        allowedDepartmentIds: null,
        allowedUnitIds: null,
        isSelfScopedOnly: false,
      },
      domainId,
      async () => [[challengeVal]]
    );
    expect(["VERIFIED", "ACTIVE"]).toContain(verified.verificationStatus);
  });

  it("manages business hierarchy CRUD and proves non-superuser PostgreSQL RLS isolation on new tables", async () => {
    const uvgOwner = await login("owner@uvg.example");
    const horizonOwner = await login("owner@horizon.example");
    const uvgId = uvgOwner.organisations[0].id;
    const horizonId = horizonOwner.organisations[0].id;

    // Create BU, Branch, Department in UVG
    const buRes = await request(app.getHttpServer())
      .post("/api/v1/organisations/hierarchy/business-units")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .set("X-Tenant-Id", uvgId)
      .send({ name: `North Ops ${runId}`, code: `BU_${runId.toUpperCase()}` })
      .expect(201);
    const buId = buRes.body.data.id as string;
    createdBuIds.push(buId);

    const brRes = await request(app.getHttpServer())
      .post("/api/v1/organisations/hierarchy/branches")
      .set("Authorization", `Bearer ${uvgOwner.accessToken}`)
      .set("X-Tenant-Id", uvgId)
      .send({
        businessUnitId: buId,
        name: `Delhi Branch ${runId}`,
        code: `DEL_${runId.toUpperCase()}`,
        city: "New Delhi",
      })
      .expect(201);
    createdBranchIds.push(brRes.body.data.id as string);

    // Non-superuser DB role check + active RLS isolation test
    const roleMeta = await prisma.client.$queryRawUnsafe<
      Array<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean }>
    >(`SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'facility360_app'`);
    expect(roleMeta).toHaveLength(1);
    expect(roleMeta[0].rolsuper).toBe(false);
    expect(roleMeta[0].rolbypassrls).toBe(false);

    // Simulate runtime queries as non-superuser `facility360_app` scoped to Horizon:
    // MUST NOT see UVG's newly created BusinessUnit!
    const horizonSeenUvgBu = await prisma.client.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL ROLE facility360_app`);
      await tx.$executeRawUnsafe(`SELECT set_config('app.rls_bypass', 'false', true)`);
      await tx.$executeRawUnsafe(`SELECT set_config('app.current_tenant_id', $1, true)`, horizonId);
      return tx.businessUnit.findMany({ where: { id: buId } });
    });
    expect(horizonSeenUvgBu).toHaveLength(0);

    // Scoped to UVG as non-superuser `facility360_app`: MUST see UVG's BusinessUnit!
    const uvgSeenBu = await prisma.client.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL ROLE facility360_app`);
      await tx.$executeRawUnsafe(`SELECT set_config('app.rls_bypass', 'false', true)`);
      await tx.$executeRawUnsafe(`SELECT set_config('app.current_tenant_id', $1, true)`, uvgId);
      return tx.businessUnit.findMany({ where: { id: buId } });
    });
    expect(uvgSeenBu).toHaveLength(1);
  });
});
