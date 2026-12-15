# FACILITY360 — Authentication API Reference

**Base Path:** `/api/v1`  
**Swagger Docs:** `/api/docs` (in non-restricted environments)

---

## 1. Public Authentication, Recovery & Activation Endpoints

| Method | Path | Throttle | Description & Notes |
|---|---|---|---|
| `GET` | `/auth/tenant-context` | 20/min | Resolves active tenant branding/status from verified `Host` header. |
| `POST` | `/auth/login` | 25/min | Authenticates `identifier`/`email` + `password` (+ optional inline `mfaCode`). Returns session payload + sets `HttpOnly` cookies `f360_at`, `f360_rt`, `f360_csrf`; or `401 MFA_REQUIRED` with `challengeToken`. |
| `POST` | `/auth/mfa/challenge` | 10/min | Completes two-step MFA login using `challengeToken` + TOTP `code` or `recoveryCode`. Sets cookies + returns tokens. |
| `POST` | `/auth/refresh` | 25/min | Rotates refresh token (from JSON body OR `f360_rt` cookie + `X-CSRF-Token`). Triggers family revocation on reuse (`401 REFRESH_TOKEN_REUSE_DETECTED`). |
| `POST` | `/auth/accept-invitation` | 10/min | Accepts invitation token, assigns roles + `AccessScope`, sets password, activates user & sets cookies. |
| `POST` | `/auth/forgot-password` | 5/min | Issues non-enumerating HTTP 204/200 response; creates hashed `PASSWORD_RESET` token (30m TTL) for eligible accounts. |
| `GET` | `/auth/reset-password/validate` | 10/min | Validates `token` existence/expiry/non-use before showing reset form. |
| `POST` | `/auth/reset-password` | 10/min | Resets password, checks `PasswordHistory`, stamps token `usedAt`, revokes all active sessions. |
| `POST` | `/auth/activation/request` | 5/min | Re-issues activation link (`ACCOUNT_ACTIVATION`) for pending accounts (non-enumerating). |
| `GET` | `/auth/activation/validate` | 10/min | Validates `ACCOUNT_ACTIVATION` token. |
| `POST` | `/auth/activation/complete` | 10/min | Sets user-chosen password, activates `PENDING_ACTIVATION` account (`ACTIVE`), records `emailVerified`, consumes token. |
| `POST` | `/auth/verification/email/complete` | 10/min | Consumes `EMAIL_VERIFICATION` token and marks `User.emailVerified = true`. |

---

## 2. Authenticated Session, MFA, Verification & Security Endpoints

*(Protected by `JwtAuthGuard`; cookie-authenticated state mutations require `X-CSRF-Token` matching `f360_csrf`.)*

| Method | Path | Description & Notes |
|---|---|---|
| `GET` | `/auth/me` | Returns canonical `ServerAuthContext` (`userId`, `email`, `emailVerified`, `phone`, `phoneVerified`, `mfaEnabled`, `activeTenantId`, `organisations`, `roles`, `permissions`, `scopes`, `navigationMode`). |
| `POST` | `/auth/switch-organisation` | Switches `activeTenantId` (verifying `OrganisationMember`), rotates session token & cookies. |
| `POST` | `/auth/change-password` | Validates `currentPassword`, checks `PasswordHistory`, updates Argon2id hash, optionally revokes other active sessions. |
| `POST` | `/auth/logout` | Revokes current session (`UserSession` + Redis `rt:revoked:sid`) and clears auth cookies. |
| `POST` | `/auth/logout-all` | Revokes every active session of the user across web, mobile & realtime, and clears cookies. |
| `GET` | `/auth/sessions` | Lists recent/active `UserSession` records (device name, IP, User-Agent, `authMethod`, `mfaCompletedAt`, `isCurrent`, `status`). |
| `PATCH` | `/auth/sessions/:sessionId/device` | Updates friendly `deviceName` on an owned session. |
| `DELETE` | `/auth/sessions/:sessionId` | Revokes a single owned session immediately. |
| `POST` | `/auth/sessions/revoke-other` | Revokes all active user sessions except current `sid`. |
| `GET` | `/auth/security-events` | Returns recent `LoginAttempt` and `SecurityEvent` audit timeline for the authenticated user. |
| `POST` | `/auth/verification/email/start` | Dispatches new `EMAIL_VERIFICATION` token for the signed-in user. |
| `POST` | `/auth/verification/phone/start` | Starts SMS OTP verification challenge (`60s` cooldown). |
| `POST` | `/auth/verification/phone/verify` | Verifies OTP challenge (`maxAttempts: 5`), sets `phoneVerified = true`. |
| `GET` | `/auth/mfa/status` | Returns MFA enabled state, pending setup state, unused recovery count, `passwordChangedAt`. |
| `POST` | `/auth/mfa/setup` | Generates pending Base32 secret (`mfaPendingSecretEnc`) + `otpauth://` URI. |
| `POST` | `/auth/mfa/enable` | Verifies TOTP code, activates `mfaEnabled = true`, returns 8 single-use recovery codes. |
| `POST` | `/auth/mfa/recovery-codes/regenerate` | Requires password + current TOTP/recovery code; replaces all unused recovery codes. |
| `POST` | `/auth/mfa/disable` | Requires password + valid TOTP/recovery code; disables MFA and deletes recovery codes. |

---

## 3. Platform User Lifecycle Administration Endpoints (`PLATFORM_USERS_MANAGE`)

| Method | Path | Description |
|---|---|---|
| `GET` | `/platform/users` | Searches users globally across tenants (email, name, `UserStatus`). |
| `POST` | `/platform/users/:userId/lock` | Locks user (`LOCKED`) + revokes active sessions. |
| `POST` | `/platform/users/:userId/unlock` | Unlocks user (`ACTIVE`), resets lockout counters. |
| `POST` | `/platform/users/:userId/suspend` | Suspends user (`SUSPENDED`) + reason + revokes all sessions. |
| `POST` | `/platform/users/:userId/reactivate` | Restores user (`ACTIVE`) + audit reason. |
| `POST` | `/platform/users/:userId/revoke-sessions` | Forces sign-out of all user sessions without altering `User.status`. |
