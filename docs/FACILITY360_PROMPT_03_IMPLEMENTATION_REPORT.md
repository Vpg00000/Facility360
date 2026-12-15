# FACILITY360 — Master Prompt 03 Implementation Report

**Scope:** Complete Login & Authentication Architecture (Identity, Activation, Recovery, Verification, MFA, Sessions, Cookies, Web & Mobile Auth, Realtime Revocation)  
**Company:** Facility360 Technologies Private Limited  
**Product:** FACILITY360 (`360facility.com`)

---

## Section A — Executive Summary

Master Prompt 03 upgrades FACILITY360's authentication layer from prototype token handling into a modular, security-hardened, multi-tenant authentication architecture across PostgreSQL (`@facility360/database`), NestJS API (`@facility360/api`), Socket.IO Realtime Gateway (`@facility360/realtime-gateway`), Next.js Web (`@facility360/web`), and Expo Mobile (`@facility360/mobile`).

Key outcomes:
- Eliminated browser `localStorage` token persistence (`apps/web`) and plain `AsyncStorage` token storage (`apps/mobile`), replacing them with `HttpOnly` cookies + double-submit CSRF + in-memory access tokens on Web and `expo-secure-store` keychain encryption on Mobile.
- Eliminated unusable random-password `ACTIVE` user creation in Workforce and Occupants onboarding: new accounts now start as `PENDING_ACTIVATION` and activate via cryptographically random, single-use hashed `AccountActionToken` links.
- Implemented refresh-token `familyId` lineage tracking with atomic claim rotation and automatic family-wide revocation upon token reuse (`REFRESH_TOKEN_REUSE_DETECTED`).
- Implemented progressive 5-attempt lockout, non-enumerating forgot/reset password with `PasswordHistory` reuse blocking, email/phone OTP verification, two-step `MFA_REQUIRED` challenge flow, active device session management, platform admin user lifecycle controls, and DPDP `emailNormalized`/`phoneNormalized` anonymisation fix.

---

## Section B — Architecture & Separation of Concerns

Authentication logic was refactored out of a single monolithic service into clear modules inside [`apps/api/src/modules/auth/`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth):
- `password-policy.util.ts` — Argon2id (`64 MiB`, `t=3`, `p=1`), `needsPasswordRehash`, weak-password blocklist, identifier normalisation.
- `totp.util.ts` — RFC 6238 TOTP & AES-256-GCM secret encryption.
- `auth-notifications.service.ts` — Honest SMTP/SMS dispatch adapter (`QUEUED` vs `SKIPPED_UNCONFIGURED`, non-prod preview only).
- `session-security.service.ts` — JWT (`iss`/`aud`) + opaque refresh issuance, cookie helpers, atomic rotation + family reuse revocation, Redis revocation pub/sub, session/device management, security event history.
- `token-verification.service.ts` — Single-use hashed `AccountActionToken`, `OtpChallenge` (60s cooldown, max 5 attempts), and `PasswordHistory` checks.
- `auth.service.ts` & `auth.controller.ts` — Login, lockout, 2-step MFA challenge, org switching, password changes, verification orchestration.

---

## Section C — Schema, Migrations & Shared Packages (`@facility360/*`)

| Component | Changes Applied | Status |
|---|---|---|
| `packages/database/prisma/schema.prisma` | Extended `UserStatus` (`INVITED`, `PENDING_ACTIVATION`, `ACTIVE`, `LOCKED`, `SUSPENDED`, `DISABLED`, `DEACTIVATED`); added `AccountTokenPurpose`, `OtpChannel`; added `User` security/normalised columns; added `UserSession.familyId`/`parentSessionId`/`authMethod`/`mfaCompletedAt`/`deviceId`/`revocationReason`; added models `AccountActionToken`, `OtpChallenge`, `MfaChallenge`, `PasswordHistory`. | **VERIFIED** |
| Migration `20261219000000_prompt03_auth_identity_sessions_tokens` | Deployed cleanly alongside `rls-role.sql` (`facility360_app` non-superuser role, 23 migrations total). | **VERIFIED** |
| `packages/permissions/src/index.ts` | Added `PLATFORM_USERS_MANAGE` and `PLATFORM_SECURITY_READ`. | **VERIFIED** |
| `packages/validation/src/index.ts` | Added Zod validation schemas for login, strong passphrases, MFA challenge, forgot/reset/change password, activation, email/phone verification, device rename, and platform user lifecycle actions. | **VERIFIED** |

---

## Section D — Account Lifecycle, Activation & Verification

- **Workforce (`apps/api/src/modules/workforce/workforce.service.ts`):** Creating a new employee creates `User` in `PENDING_ACTIVATION` (reusing existing users if matched by normalised email/phone) and dispatches an `ACCOUNT_ACTIVATION` token.
- **Occupants (`apps/api/src/modules/occupants/occupants.service.ts`):** Onboarding an owner/tenant/family occupant provisions new identities as `PENDING_ACTIVATION` with a single-use activation link.
- **Activation UI (`apps/web/app/activate-account/page.tsx`):** Validates token upfront (`GET /auth/activation/validate`), rejects invalid/replayed links gracefully, and activates with user-chosen passphrase (`POST /auth/activation/complete`).
- **Verification UI (`apps/web/app/verify-email/page.tsx`, `/verify-phone/page.tsx`):** Handles email token completion and 6-digit phone OTP verification with cooldown and attempt caps.
- **Platform Admin Controls (`platform.service.ts`, `platform.controller.ts`):** Added `/platform/users` search plus `lock`, `unlock`, `suspend`, `reactivate`, and `revoke-sessions` endpoints.
- **DPDP Fix (`apps/api/src/modules/enterprise/enterprise.service.ts`):** Fixed `anonymiseUserGlobal` to also anonymise `emailNormalized`, `phoneNormalized`, and `displayName` when erasing a user.

---

## Section E — Password Policy, Brute-Force Lockout & Recovery

- Minimum 10-character passphrase policy (up to 128 chars), breached password blocklist, and `PasswordHistory` reuse rejection across last 5 hashes.
- 5 consecutive failed logins trigger temporary 15-minute `lockedUntil` (`429 ACCOUNT_LOCKED`).
- Generic non-enumerating `/forgot-password` -> 30-minute single-use `PASSWORD_RESET` token -> `/reset-password` atomically updates password hash, logs history, clears lockout, and revokes all active sessions.

---

## Section F — MFA & Two-Step Challenge

- `POST /auth/login` for MFA-enabled accounts without inline `mfaCode` throws `401 MFA_REQUIRED` with a short-lived `MfaChallenge.challengeToken` (`5m`, `5` attempts) without minting cookies/tokens.
- `POST /auth/mfa/challenge` validates TOTP or single-use SHA-256 recovery code and stamps `authMethod: "PASSWORD_MFA"` + `mfaCompletedAt` on the issued `UserSession`.

---

## Section G — Session, Cookie, CSRF & Realtime Hardening

- **Cookies (`SessionSecurityService`):** `f360_at` (`HttpOnly`, `SameSite=Lax`, `/api`), `f360_rt` (`HttpOnly`, `SameSite=Lax`, `/api/v1/auth`), `f360_csrf` (double-submit JS token).
- **Guard (`JwtAuthGuard`):** Falls back to `f360_at` when no `Bearer` header is present, enforces `X-CSRF-Token` on cookie-authenticated mutations (`POST`/`PUT`/`PATCH`/`DELETE`), validates `issuer` (`facility360-api`) and `audience` (`facility360-clients`), checks `User.status === ACTIVE`, and stamps `lastActivityAt`.
- **Web (`apps/web/lib/api.ts`, `session.tsx`, `/login`, `/settings`, `AccountSecurityPanel.tsx`):** Zero `localStorage` tokens, demo quick-fill buttons removed from `/login`, Email/Phone input + Show/Hide password toggle + MFA challenge + Multi-Org selector, plus live Identity Verification, Change Password, Active Sessions & Devices, and Security Events UI in `/settings`.
- **Realtime Gateway (`services/realtime-gateway/src/main.ts`):** Extracts `Bearer` or `f360_at` cookie, verifies `issuer`/`audience`, and enforces Redis session revocation at handshake, on `rt:revoked:sid` pub/sub events, and inside `subscribe:property`.

---

## Section H — Mobile Authentication (`apps/mobile`)

- Replaced plain `AsyncStorage` token storage with encrypted `expo-secure-store@~14.2.4` in `apps/mobile/src/lib/mobile-api.ts`, keeping `mobileOfflineQueue` separate.
- Upgraded `apps/mobile/App.tsx` with silent session restore + rotation, Email/Phone sign-in + Show/Hide toggle, 2-step MFA challenge view, Forgot Password & Activate Account screens, multi-org picker (`ORG_PICKER`) + Switch Org, and server-side Sign Out / Sign Out All (`IMPLEMENTED` + TypeScript `VERIFIED`; live native device runtime noted below).

---

## Section I — Latest Observed Test & Build Results (Post-Final-Edit)

| Check | Command | Exact Observed Result | Status |
|---|---|---|---|
| **Monorepo Typecheck** | `pnpm typecheck` | Exited 0 across all **12 / 12** workspace projects (`billing`, `realtime-gateway`, `shared-types`, `permissions`, `validation`, `tenancy`, `database`, `mobile-sdk`, `web`, `mobile`, `background-workers`, `api`). | **VERIFIED** |
| **Web Unit Tests** | `pnpm --filter @facility360/web test` | Exited 0 — **5 test files, 29 / 29 tests passed** (including `lib/auth-routing.test.ts`, `lib/tenancy.test.ts`, `lib/dates.test.ts`, `lib/csv.test.ts`, `components/SearchDialog.test.ts`). | **VERIFIED** |
| **Full API Jest Suite** | `pnpm --filter @facility360/api exec jest --runInBand --forceExit` | Exited 0 — **23 / 23 test suites passed, 94 / 94 tests passed**, including `test/prompt03-authentication.e2e-spec.ts` (4/4), `test/prompt02-multitenancy.e2e-spec.ts`, `test/phase1.e2e-spec.ts`, `test/phase8.e2e-spec.ts`, and `test/mobile-sdk.spec.ts`. | **VERIFIED** |
| **Production Builds** | `NODE_ENV=production pnpm --filter @facility360/web build && pnpm --filter @facility360/api build && pnpm --filter @facility360/realtime-gateway build && pnpm --filter @facility360/background-workers build` | Exited 0 cleanly across all 4 runnable services/apps (18 Next.js static app routes built cleanly). | **VERIFIED** |
| **Live Browser Verification** | Subagent browser run against `http://localhost:3000` (API `:4000`) | Verified `/login` (no demo credentials, Email/Phone input, Show/Hide password toggle), `/forgot-password` (HTTP 204 generic response), `/activate-account?token=invalid-test-token` (HTTP 400 handled safely), `owner@uvg.example` sign-in redirect to `/org-admin`, full `page.reload()` silent persistence via `POST /api/v1/auth/refresh` (HTTP 200), and `/settings` (`MFA`, `Identity Verification Status`, `Change Password`, `Active Sessions & Devices`, `Recent Account Security Activity`) with HTTP 200 responses and 0 console errors. | **TESTED** |

---

## Section J — Honest Limitations, Blockers & Production Notes

1. **External Email / SMS Providers (`SKIPPED_UNCONFIGURED`):** Local `.env` has no `SMTP_URL`/`SMTP_HOST` or `SMS_PROVIDER_KEY`. `AuthNotificationsService` reports `SKIPPED_UNCONFIGURED` cleanly without simulating external email/SMS delivery. Production must set real credentials.
2. **Browser Sandbox `document.cookie` / `localStorage` Introspection Restriction:** In the isolated Playwright/WebView verification tool, direct JS DOM eval calls (`window.localStorage` / `document.cookie`) are disabled by sandbox policy. Cookie transport and zero-`Authorization`-header session restoration were confirmed via HTTP network telemetry (`POST /auth/refresh -> 200`, `GET /auth/me -> 200`) and code inspection of `apps/web/lib/api.ts` and `session.tsx`.
3. **Mobile Native Device Runtime:** `apps/mobile` (`expo-secure-store`) passed strict `tsc --noEmit` across the workspace; execution on physical iOS/Android hardware (`Expo Go` / Dev Client) was not launched inside this macOS CLI environment (**IMPLEMENTED / TYPECHECK-VERIFIED; NATIVE DEVICE RUNTIME PENDING**).
4. **Realtime Socket Disconnect Live Client Test:** `services/realtime-gateway` compiled (`tsc -p tsconfig.json` + `pnpm typecheck`) cleanly and logout/suspension Redis revocation keys are written in tested backend paths, while a dedicated multi-socket end-to-end Socket.IO client harness against `:4100` was not added to the Jest runner (**IMPLEMENTED / BUILD-VERIFIED**).

---

## Section K — Documentation Deliverables Created

1. `docs/FACILITY360_AUTHENTICATION_ARCHITECTURE.md`
2. `docs/FACILITY360_LOGIN_AND_ACCOUNT_LIFECYCLE.md`
3. `docs/FACILITY360_PASSWORD_AND_RECOVERY_SECURITY.md`
4. `docs/FACILITY360_MFA_IMPLEMENTATION.md`
5. `docs/FACILITY360_SESSION_AND_TOKEN_SECURITY.md`
6. `docs/FACILITY360_MOBILE_AUTHENTICATION.md`
7. `docs/FACILITY360_AUTHENTICATION_API_REFERENCE.md`
8. `docs/FACILITY360_AUTHENTICATION_THREAT_MODEL.md`
9. `docs/FACILITY360_PROMPT_03_IMPLEMENTATION_REPORT.md`
