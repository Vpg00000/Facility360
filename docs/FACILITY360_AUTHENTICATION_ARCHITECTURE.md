# FACILITY360 — Authentication Architecture

**Product:** FACILITY360 (`360facility.com`)  
**Company:** Facility360 Technologies Private Limited  
**Scope:** Multi-Tenant Identity, Authentication, Activation, MFA, Sessions & Transport Security

---

## 1. Architectural Separation of Concerns

Authentication establishes **who the user is** across the platform independently of any single organisation or property. Authorisation determines **what that user can do** inside a specific tenant (`Organisation`) and `AccessScope` (`TENANT`, `PORTFOLIO`, `PROPERTY`, `BUILDING`, `DEPARTMENT`, `UNIT`, `SELF`).

The authentication subsystem is decomposed into cohesive modules under [`apps/api/src/modules/auth/`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth):

- **[`password-policy.util.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/password-policy.util.ts):** Argon2id hashing (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`), `needsPasswordRehash`, breached/weak password blocklist checks, 10–128 char passphrase strength validation, `normalizeEmail`, and `normalizePhone` (`E.164`-aligned).
- **[`totp.util.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/totp.util.ts):** RFC 6238 Base32 TOTP generation/verification (`computeTotp`, `verifyTotp`, `generateBase32Secret`, `buildOtpAuthUri`) and AES-256-GCM secret encryption (`encryptTotpSecret`, `decryptTotpSecret`).
- **[`auth-notifications.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/auth-notifications.service.ts):** Delivery adapter for activation links, email verification, password reset links, phone OTP codes, and security alerts. Reads `SMTP_URL`/`SMTP_HOST` and `SMS_PROVIDER_KEY`; returns explicit `QUEUED` vs `SKIPPED_UNCONFIGURED` status (`devActionUrl` / `devPreviewCode` / `devPreviewToken` returned only in non-production environments when providers are unconfigured).
- **[`session-security.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/session-security.service.ts):** Access JWT (`facility360-api` issuer, `facility360-clients` audience, 15m TTL) + opaque refresh token issuance, `familyId` lineage tracking, atomic rotation with `REFRESH_TOKEN_REUSE_DETECTED` family-wide revocation, Redis realtime revocation publishing (`rt:revoked:sid:<sid>`), `HttpOnly` cookie helpers (`f360_at`, `f360_rt`, `f360_csrf`), session device management, and `listSecurityEvents`.
- **[`token-verification.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/token-verification.service.ts):** Cryptographically random SHA-256 hashed one-time `AccountActionToken` flows (`ACCOUNT_ACTIVATION`, `PASSWORD_RESET`, `EMAIL_VERIFICATION`), phone/email `OtpChallenge` generation/verification (60s resend cooldown, max 5 attempts, timing-safe hash comparison), and `PasswordHistory` reuse prevention.
- **[`auth.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/auth.service.ts) & [`auth.controller.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/auth.controller.ts):** Public & authenticated API orchestration, progressive 5-failure lockout, two-step `MFA_REQUIRED` challenge exchange, organisation context resolution/switching, and audit/event logging.
- **[`JwtAuthGuard`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/guards/jwt-auth.guard.ts):** Extracts `Bearer` token or `f360_at` `HttpOnly` cookie fallback, enforces double-submit `X-CSRF-Token === f360_csrf` on cookie-authenticated mutations, validates `issuer`/`audience`/`sid` session liveness, verifies `User.status === ACTIVE`, resolves host-verified tenant boundaries, and updates `lastActivityAt`.

---

## 2. Authentication Architecture Diagram

```mermaid
flowchart LR
  Web["Web App (Next.js)\nIn-memory AT + HttpOnly AT/RT cookies + f360_csrf"] -->|HTTPS + Credentials + X-CSRF-Token| Guard["JwtAuthGuard"]
  Mobile["Mobile App (Expo)\nexpo-secure-store AT/RT + Bearer header"] -->|Authorization: Bearer| Guard
  WS["Realtime Gateway (Socket.IO :4100)\nBearer or f360_at Cookie"] -->|Redis rt:revoked:sid| Redis["Redis Pub/Sub & Store"]
  Guard --> AuthSvc["AuthService / SessionSecurityService"]
  AuthSvc --> TokenSvc["TokenVerificationService"]
  AuthSvc --> NotifSvc["AuthNotificationsService"]
  AuthSvc --> DB["PostgreSQL + Prisma (RLS + Global User)"]
  SessionSvc["SessionSecurityService"] -->|Revoke SID| Redis
```

---

## 3. Global User Identity & Multi-Tenant Context

- A `User` row is platform-global (`emailNormalized` unique, `phoneNormalized` optional unique) and holds credentials (`passwordHash`, `mfaEnabled`, `mfaSecretEnc`, `status`, `failedLoginCount`, `lockedUntil`, `passwordChangedAt`).
- Tenant access is modelled separately via `OrganisationMember` (status, joined/invited dates), `MemberRoleAssignment` -> `Role` -> `Permission`, and `AccessScope`.
- Authenticated sessions store `activeTenantId` on `UserSession`, preserving seamless multi-organisation switching via `POST /api/v1/auth/switch-organisation` while verifying verified tenant host rules (`TENANT_HOST_MISMATCH`, `UNKNOWN_TENANT_HOST`, `UNVERIFIED_TENANT_DOMAIN`).
- Client applications resolve post-login routes via shared logic in [`apps/web/lib/auth-routing.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/lib/auth-routing.ts) (`resolvePostLoginRoute`) and [`packages/mobile-sdk/src/index.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/mobile-sdk/src/index.ts) (`resolveMobileExperience`), while backend endpoints enforce permissions and `AccessScope` independently of UI navigation.
