import crypto from "crypto";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/common/prisma.service";
import { computeTotp } from "../src/modules/auth/totp.util";

describe("Master Prompt 03 — Authentication, Lifecycle, MFA, Sessions & Cookies (e2e)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const runId = crypto.randomBytes(3).toString("hex");
  const createdEmails: string[] = [];
  const createdEmployeeCodes: string[] = [];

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
      if (createdEmployeeCodes.length > 0) {
        await tx.employee.deleteMany({ where: { employeeCode: { in: createdEmployeeCodes } } });
      }
      if (createdEmails.length > 0) {
        await tx.user.deleteMany({ where: { email: { in: createdEmails } } });
      }
    });
    await app.close();
  });

  function loginAs(identifier: string, password = "Facility360@Demo!", mfaCode?: string) {
    return request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ identifier, password, ...(mfaCode ? { mfaCode } : {}) });
  }

  function extractCookieMap(setCookieHeader: string[] | string | undefined): Record<string, string> {
    const out: Record<string, string> = {};
    const list = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : setCookieHeader
        ? [setCookieHeader]
        : [];
    for (const raw of list) {
      const pair = raw.split(";")[0];
      const idx = pair.indexOf("=");
      if (idx > 0) {
        out[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
      }
    }
    return out;
  }

  it("enforces workforce PENDING_ACTIVATION and real one-time activation + replay protection", async () => {
    const ownerRes = await loginAs("owner@uvg.example").expect(200);
    const ownerToken = ownerRes.body.data.accessToken as string;
    const uvgId = ownerRes.body.data.organisations[0].id as string;

    const empEmail = `p03-emp-${runId}@example.com`;
    const empCode = `P03_${runId.toUpperCase()}`;
    createdEmails.push(empEmail);
    createdEmployeeCodes.push(empCode);

    const empRes = await request(app.getHttpServer())
      .post("/api/v1/workforce/employees")
      .set("Authorization", `Bearer ${ownerToken}`)
      .set("X-Tenant-Id", uvgId)
      .send({
        fullName: "Prompt03 Technician",
        email: empEmail,
        phone: `+919820${Math.floor(100000 + Math.random() * 899999)}`,
        employeeCode: empCode,
        department: "Maintenance",
        designation: "Technician",
        roleCode: "TECHNICIAN",
      })
      .expect(201);

    expect(empRes.body.data.activationStatus).toBe("PENDING_ACTIVATION");
    const activationToken = empRes.body.data.devActivationToken as string;
    expect(activationToken).toBeTruthy();

    // Unactivated employee CANNOT sign in
    await loginAs(empEmail, "Anything1234!").expect(401);

    // Validate & complete activation with user-chosen passphrase
    await request(app.getHttpServer())
      .get(`/api/v1/auth/activation/validate?token=${encodeURIComponent(activationToken)}`)
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/v1/auth/activation/complete")
      .send({
        token: activationToken,
        password: "MyStrongPassphrase2026",
        consentAccepted: true,
      })
      .expect(200);

    // Replay MUST fail
    await request(app.getHttpServer())
      .post("/api/v1/auth/activation/complete")
      .send({
        token: activationToken,
        password: "AnotherStrongPassword2026",
        consentAccepted: true,
      })
      .expect(400);

    // Now employee can log in with email AND with normalized phone!
    const empLogin = await loginAs(empEmail, "MyStrongPassphrase2026").expect(200);
    expect(empLogin.body.data.accessToken).toBeTruthy();

    // Verify phone OTP flow on this activated user
    const phoneNum = `+919811${Math.floor(100000 + Math.random() * 899999)}`;
    const phoneStart = await request(app.getHttpServer())
      .post("/api/v1/auth/phone-verification/start")
      .set("Authorization", `Bearer ${empLogin.body.data.accessToken}`)
      .send({ phone: phoneNum })
      .expect(201);
    const otpCode = phoneStart.body.data.devPreviewCode as string;
    expect(otpCode).toMatch(/^\d{6}$/);

    // Wrong OTP fails cleanly
    await request(app.getHttpServer())
      .post("/api/v1/auth/phone-verification/verify")
      .set("Authorization", `Bearer ${empLogin.body.data.accessToken}`)
      .send({ phone: phoneNum, code: "000000" })
      .expect(400);

    // Valid OTP verifies & enables phone login
    await request(app.getHttpServer())
      .post("/api/v1/auth/phone-verification/verify")
      .set("Authorization", `Bearer ${empLogin.body.data.accessToken}`)
      .send({ phone: phoneNum, code: otpCode })
      .expect(200);

    // OTP replay rejected
    await request(app.getHttpServer())
      .post("/api/v1/auth/phone-verification/verify")
      .set("Authorization", `Bearer ${empLogin.body.data.accessToken}`)
      .send({ phone: phoneNum, code: otpCode })
      .expect(400);

    await loginAs(phoneNum, "MyStrongPassphrase2026").expect(200);
  });

  it("enforces brute-force lockout, forgot/reset password, password history & session revocation", async () => {
    const email = `p03-sec-${runId}@example.com`;
    createdEmails.push(email);

    await request(app.getHttpServer())
      .post("/api/v1/auth/register-organisation")
      .send({
        organisationName: `P03 Org ${runId}`,
        slug: `p03-org-${runId}`,
        orgType: "CORPORATE",
        ownerFullName: "P03 Security User",
        ownerEmail: email,
        password: "InitialPassphrase!99",
        consentAccepted: true,
      })
      .expect(201);

    // Unknown user returns generic success on forgot-password (zero enumeration!)
    const unknownForgot = await request(app.getHttpServer())
      .post("/api/v1/auth/forgot-password")
      .send({ identifier: "nobody-here-99999@example.com" })
      .expect(200);
    expect(unknownForgot.body.data.accepted).toBe(true);
    expect(unknownForgot.body.data.devPreviewToken).toBeUndefined();

    const firstLogin = await loginAs(email, "InitialPassphrase!99").expect(200);
    const activeToken = firstLogin.body.data.accessToken as string;

    // 5 failed attempts trigger temporary lockout (429 ACCOUNT_LOCKED)
    for (let i = 0; i < 4; i++) {
      await loginAs(email, "WrongPassword!99").expect(401);
    }
    await loginAs(email, "WrongPassword!99").expect(429);

    // Forgot password resets password, rejects password reuse, and revokes old sessions!
    const forgotRes = await request(app.getHttpServer())
      .post("/api/v1/auth/forgot-password")
      .send({ identifier: email })
      .expect(200);
    const resetToken = forgotRes.body.data.devPreviewToken as string;
    expect(resetToken).toBeTruthy();

    // Reuse of current password rejected
    await request(app.getHttpServer())
      .post("/api/v1/auth/reset-password")
      .send({ token: resetToken, newPassword: "InitialPassphrase!99" })
      .expect(400);

    await request(app.getHttpServer())
      .post("/api/v1/auth/reset-password")
      .send({ token: resetToken, newPassword: "RotatedPassphrase!2026" })
      .expect(200);

    // Old session token revoked immediately by reset!
    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${activeToken}`)
      .expect(401);

    // Reset token cannot be replayed
    await request(app.getHttpServer())
      .post("/api/v1/auth/reset-password")
      .send({ token: resetToken, newPassword: "SecondReset!2026" })
      .expect(400);

    // Clean login succeeds with new password (unlocks ACCOUNT_LOCKED)
    const afterReset = await loginAs(email, "RotatedPassphrase!2026").expect(200);

    // Change password with valid current password works
    await request(app.getHttpServer())
      .post("/api/v1/auth/change-password")
      .set("Authorization", `Bearer ${afterReset.body.data.accessToken}`)
      .send({
        currentPassword: "RotatedPassphrase!2026",
        newPassword: "FinalPassphrase!2026",
        revokeOtherSessions: true,
      })
      .expect(200);

    await loginAs(email, "FinalPassphrase!2026").expect(200);

    // Cleanup synthetic org
    await prisma.withPlatform((tx) =>
      tx.organisation.deleteMany({ where: { slug: `p03-org-${runId}` } })
    );
  });

  it("enforces two-step MFA challenge, HttpOnly cookies + CSRF, and refresh token reuse family revocation", async () => {
    const email = `p03-mfa-${runId}@example.com`;
    createdEmails.push(email);

    await request(app.getHttpServer())
      .post("/api/v1/auth/register-organisation")
      .send({
        organisationName: `P03 MFA Org ${runId}`,
        slug: `p03-mfa-${runId}`,
        orgType: "RESIDENTIAL_SOCIETY",
        ownerFullName: "P03 MFA Owner",
        ownerEmail: email,
        password: "MfaPassphrase!2026",
        consentAccepted: true,
      })
      .expect(201);

    const baseLogin = await loginAs(email, "MfaPassphrase!2026").expect(200);

    // Verify HttpOnly cookies were issued + double-submit CSRF enforcement on cookie requests
    const cookies = extractCookieMap(baseLogin.headers["set-cookie"]);
    expect(cookies.f360_at).toBeTruthy();
    expect(cookies.f360_rt).toBeTruthy();
    expect(cookies.f360_csrf).toBeTruthy();

    const cookieHeader = `f360_at=${cookies.f360_at}; f360_rt=${cookies.f360_rt}; f360_csrf=${cookies.f360_csrf}`;

    // Cookie GET succeeds
    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Cookie", cookieHeader)
      .expect(200);

    // Cookie POST without X-CSRF-Token MUST fail 403!
    await request(app.getHttpServer())
      .post("/api/v1/auth/sessions/revoke-other")
      .set("Cookie", cookieHeader)
      .send({})
      .expect(403);

    // Cookie POST WITH matching X-CSRF-Token succeeds!
    await request(app.getHttpServer())
      .post("/api/v1/auth/sessions/revoke-other")
      .set("Cookie", cookieHeader)
      .set("X-CSRF-Token", cookies.f360_csrf)
      .send({})
      .expect(201);

    // Enable MFA
    const setupRes = await request(app.getHttpServer())
      .post("/api/v1/auth/mfa/setup")
      .set("Authorization", `Bearer ${baseLogin.body.data.accessToken}`)
      .expect(201);
    const mfaSecret = setupRes.body.data.secret as string;

    await request(app.getHttpServer())
      .post("/api/v1/auth/mfa/enable")
      .set("Authorization", `Bearer ${baseLogin.body.data.accessToken}`)
      .send({ code: computeTotp(mfaSecret) })
      .expect(201);

    // Login without mfaCode returns 401 MFA_REQUIRED + challengeToken
    const mfaPrompt = await loginAs(email, "MfaPassphrase!2026").expect(401);
    expect(mfaPrompt.body.error.code).toBe("MFA_REQUIRED");
    const challengeToken = mfaPrompt.body.error.details?.challengeToken as string;
    expect(challengeToken).toBeTruthy();

    // Complete 2-step MFA challenge
    const mfaComplete = await request(app.getHttpServer())
      .post("/api/v1/auth/mfa/challenge")
      .send({ challengeToken, code: computeTotp(mfaSecret), deviceName: "E2E Laptop" })
      .expect(200);
    const rt1 = mfaComplete.body.data.refreshToken as string;

    // Replay same challengeToken fails
    await request(app.getHttpServer())
      .post("/api/v1/auth/mfa/challenge")
      .send({ challengeToken, code: computeTotp(mfaSecret) })
      .expect(401);

    // Session list & device rename
    const sessList = await request(app.getHttpServer())
      .get("/api/v1/auth/sessions")
      .set("Authorization", `Bearer ${mfaComplete.body.data.accessToken}`)
      .expect(200);
    expect(sessList.body.data.some((s: { deviceName: string | null }) => s.deviceName === "E2E Laptop")).toBe(true);

    // Refresh rotation: rt1 -> rt2
    const rotated = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: rt1 })
      .expect(200);
    const rt2 = rotated.body.data.refreshToken as string;
    const at2 = rotated.body.data.accessToken as string;

    // Reuse detection: presenting old rotated rt1 revokes ENTIRE family (so rt2 & at2 stop working too!)
    const reuseRes = await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: rt1 })
      .expect(401);
    expect(reuseRes.body.error.code).toBe("REFRESH_TOKEN_REUSE_DETECTED");

    await request(app.getHttpServer())
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: rt2 })
      .expect(401);

    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${at2}`)
      .expect(401);

    // Cleanup synthetic org
    await prisma.withPlatform((tx) =>
      tx.organisation.deleteMany({ where: { slug: `p03-mfa-${runId}` } })
    );
  });

  it("supports platform admin user lock, unlock, and forced session revocation", async () => {
    const superAdmin = await loginAs("superadmin@facility360.in").expect(200);
    const saToken = superAdmin.body.data.accessToken as string;

    const email = `p03-adm-${runId}@example.com`;
    createdEmails.push(email);
    const reg = await request(app.getHttpServer())
      .post("/api/v1/auth/register-organisation")
      .send({
        organisationName: `P03 Admin Org ${runId}`,
        slug: `p03-adm-${runId}`,
        orgType: "FM_COMPANY",
        ownerFullName: "P03 Admin Target",
        ownerEmail: email,
        password: "TargetPassphrase!2026",
        consentAccepted: true,
      })
      .expect(201);
    const userId = reg.body.data.owner.id as string;

    const userLogin = await loginAs(email, "TargetPassphrase!2026").expect(200);

    // Platform suspends account -> revokes all user sessions immediately!
    await request(app.getHttpServer())
      .post(`/api/v1/platform/users/${userId}/suspend`)
      .set("Authorization", `Bearer ${saToken}`)
      .send({ reason: "Security investigation" })
      .expect(201);

    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${userLogin.body.data.accessToken}`)
      .expect(401);

    await loginAs(email, "TargetPassphrase!2026").expect(403);

    // Platform reactivates account -> login succeeds again
    await request(app.getHttpServer())
      .post(`/api/v1/platform/users/${userId}/reactivate`)
      .set("Authorization", `Bearer ${saToken}`)
      .send({ reason: "Cleared" })
      .expect(201);

    await loginAs(email, "TargetPassphrase!2026").expect(200);

    // Verify logout revokes access token, clears cookies, and marks session revoked for realtime gateway
    const logoutLogin = await loginAs(email, "TargetPassphrase!2026").expect(200);
    const logoutCookies = extractCookieMap(logoutLogin.headers["set-cookie"]);
    await request(app.getHttpServer())
      .post("/api/v1/auth/logout")
      .set("Cookie", `f360_at=${logoutCookies.f360_at}; f360_rt=${logoutCookies.f360_rt}; f360_csrf=${logoutCookies.f360_csrf}`)
      .set("X-CSRF-Token", logoutCookies.f360_csrf)
      .send({})
      .expect(200);

    await request(app.getHttpServer())
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${logoutLogin.body.data.accessToken}`)
      .expect(401);

    await prisma.withPlatform((tx) =>
      tx.organisation.deleteMany({ where: { slug: `p03-adm-${runId}` } })
    );
  });
});
