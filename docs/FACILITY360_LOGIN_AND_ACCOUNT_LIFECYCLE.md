# FACILITY360 — Login & Account Lifecycle

**Product:** FACILITY360  
**Last Updated:** Master Prompt 03

---

## 1. User Account Status Model (`UserStatus`)

`packages/database/prisma/schema.prisma` defines the canonical `UserStatus` enum:

| Status | Login Allowed? | Refresh Allowed? | Entry / Transition Conditions |
|---|---|---|---|
| `INVITED` | No (`403 ACCOUNT_PENDING_ACTIVATION`) | No | Organisation invitation created for a new identity; transitions to `ACTIVE` upon `/auth/accept-invitation`. |
| `PENDING_ACTIVATION` | No (`403 ACCOUNT_PENDING_ACTIVATION`) | No | Created when Workforce (`workforce.service.ts`) or Occupant (`occupants.service.ts`) onboarding provisions a new identity; requires one-time `ACCOUNT_ACTIVATION` token completion. |
| `ACTIVE` | Yes | Yes | Normal operational identity with user-chosen password. |
| `LOCKED` | No (`429 ACCOUNT_LOCKED` temporary, `403` admin lock) | No | Triggered automatically after 5 failed password attempts (`lockedUntil` +15m) or manually via Platform Admin `POST /platform/users/:userId/lock`. |
| `SUSPENDED` | No (`403 ACCOUNT_SUSPENDED`) | No | Administrative suspension (`POST /platform/users/:userId/suspend`) immediately revokes all active sessions. |
| `DISABLED` | No (`403 ACCOUNT_DISABLED`) | No | Account disabled administratively; blocks login and refresh. |
| `DEACTIVATED` | No (`403 ACCOUNT_DEACTIVATED` or `401` after DPDP erasure) | No | Deactivated / DPDP anonymised (`anonymiseUserGlobal` clears `email`, `emailNormalized`, `phone`, `phoneNormalized`, `displayName`, and revokes all sessions). |

User `status` is strictly separated from `Organisation.status` and `OrganisationMember.status`: an active user may hold a `SUSPENDED` membership in one tenant while continuing to operate in another tenant.

---

## 2. Login Experience & Identifier Normalisation

- Accepts either `identifier` or legacy `email` (email address or normalised phone number).
- `normalizeEmail` trims and lowercases emails; `normalizePhone` strips formatting and normalises national/E.164 digits consistently across creation and login.
- **No Account Enumeration:** Invalid credentials return generic `401 INVALID_CREDENTIALS`. Lockouts return temporary lockout messaging only on repeated failures matching an existing account lock state.
- **Tenant Host Validation:** When logging in from a tenant subdomain or verified custom domain (`TenantDomainService`), `AuthService.login` verifies the user belongs to that organisation. Platform users logging in on platform hosts remain scoped to platform administration unless explicitly switching context.
- **No Demo Credential Backdoors:** Production/web UI (`/login`) contains no demo account quick-fill buttons or embedded demo passwords.

---

## 3. Account Activation Flow (Workforce, Occupants, Invitations)

Previously, workforce and occupant provisioning generated inaccessible random passwords and marked accounts `ACTIVE`. Both [`WorkforceService.createEmployee`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/workforce/workforce.service.ts) and [`OccupantsService.createOccupant`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/occupants/occupants.service.ts) now follow the secure onboarding lifecycle:

1. **Provisioning:** If no existing `User` matches `emailNormalized` / `phoneNormalized`, a new `User` is created with `status = PENDING_ACTIVATION` (and `emailVerified = false`).
2. **Existing Users:** If a matching identity already exists, no duplicate `User` is created; membership/role/scope assignment is linked cleanly to the existing identity.
3. **One-Time Activation Token:** `TokenVerificationService.issueAccountActionToken` generates a 32-byte cryptographically random token, stores only its SHA-256 `tokenHash` in `AccountActionToken` (`purpose: ACCOUNT_ACTIVATION`, 48h expiry), revokes prior unused activation tokens for that user/purpose, and invokes `AuthNotificationsService`.
4. **Activation Completion (`/activate-account` -> `POST /api/v1/auth/activation/complete`):**
   - Validates token via `GET /api/v1/auth/activation/validate`.
   - Enforces strong password policy (`strongPasswordSchema`).
   - Hashes password with Argon2id, marks `emailVerified = true` (when delivered via email), sets `status = ACTIVE`, stamps `token.usedAt = now()`, writes `PasswordHistory`, records `SecurityEvent`/`AuditLog`, and denies replay (`400 INVALID_OR_EXPIRED_TOKEN`).

---

## 4. Email & Phone Verification

- **Email Verification:** `POST /auth/verification/email/start` issues a single-use `EMAIL_VERIFICATION` `AccountActionToken` (24h expiry); `POST /auth/verification/email/complete` (mounted on `/verify-email`) consumes the token idempotently and sets `emailVerified = true`.
- **Phone OTP Verification:** `POST /auth/verification/phone/start` enforces a **60-second resend cooldown** per user/phone, stores only a SHA-256 hash (`codeHash`) in `OtpChallenge` (10m expiry, `maxAttempts: 5`), and rejects expired, exhausted, or mismatched codes cleanly via `POST /auth/verification/phone/verify` (mounted on `/verify-phone`).

---

## 5. Platform Admin User Lifecycle Controls

Authorised platform administrators (`PLATFORM_USERS_MANAGE`) can manage user lifecycle via:
- `GET /api/v1/platform/users` — search platform/tenant identities by name, email, or status.
- `POST /api/v1/platform/users/:userId/lock` — lock account (`UserStatus.LOCKED`) and revoke sessions.
- `POST /api/v1/platform/users/:userId/unlock` — unlock (`UserStatus.ACTIVE`), reset `failedLoginCount = 0` and `lockedUntil = null`.
- `POST /api/v1/platform/users/:userId/suspend` — suspend account (`UserStatus.SUSPENDED`) + mandatory reason + immediately revoke all active sessions.
- `POST /api/v1/platform/users/:userId/reactivate` — restore `UserStatus.ACTIVE` with reason.
- `POST /api/v1/platform/users/:userId/revoke-sessions` — terminate all sessions for incident response without altering `User.status`.

Self-targeting (`targetUserId === ctx.userId`) is rejected across destructive/lock/suspend actions.
