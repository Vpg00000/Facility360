# FACILITY360 — Password & Recovery Security

**Product:** FACILITY360  
**Module:** [`apps/api/src/modules/auth/password-policy.util.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/password-policy.util.ts), [`apps/api/src/modules/auth/token-verification.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/token-verification.service.ts)

---

## 1. Password Hashing & Rehash Policy

- **Algorithm:** Argon2id (`argon2.argon2id`) configured with `memoryCost: 65536` (64 MiB), `timeCost: 3`, `parallelism: 1`.
- **Transparent Parameter Upgrade:** On successful login (`AuthService.login`), `needsPasswordRehash(user.passwordHash)` inspects stored PHC parameters (`argon2id`, `m=65536`, `t=3`). Legacy hashes from lower parameters are automatically rehashed with Argon2id without interrupting the user's login.
- **Zero Plaintext Storage:** Passwords are never logged, persisted to audit events, or stored in browser storage.

---

## 2. Password & Passphrase Policy (`strongPasswordSchema` & `validatePasswordStrength`)

- **Length:** Minimum **10 characters**, maximum **128 characters** (passphrase-friendly; password managers and paste supported in Web and Mobile UI).
- **Composition Rules (Pragmatic):** Requires at least 3 character classes unless the password is a long passphrase (>= 14 chars). Avoids brittle punctuation rules that degrade memorability.
- **Breached / Weak Blocklist:** Rejects known weak/breached defaults (e.g., `password`, `123456`, `facility360`, `admin123`, `qwerty`) and rejects passwords containing the user's email local-part or full phone digits.
- **Password History (`PasswordHistory`):** Stores recent Argon2 hashes (`KEEP_HISTORY_COUNT = 5`). Password changes and resets compare the candidate password against current and stored historical hashes and reject reuse (`400 PASSWORD_REUSED`).

---

## 3. Brute-Force Protection & Lockout

- **Threshold:** `MAX_FAILED_ATTEMPTS = 5` consecutive incorrect password logins.
- **Lockout Action:** Sets `failedLoginCount`, `lastFailedLoginAt`, and `lockedUntil = now + 15 minutes` (temporary lockout -> `429 ACCOUNT_LOCKED`).
- **Reset:** Successful authentication (including passing MFA when enabled) resets `failedLoginCount = 0` and clears `lockedUntil`.
- **Login Auditability:** Every login attempt inserts a `LoginAttempt` record with outcome (`SUCCESS`, `INVALID_CREDENTIALS`, `ACCOUNT_LOCKED`, `MFA_REQUIRED`, `ACCOUNT_RESTRICTED`), redacted identifier/userId, IP, and User-Agent.

---

## 4. Forgot Password & Password Reset Flow

1. **Request (`POST /api/v1/auth/forgot-password`, throttled 5/min):**
   - Accepts registered `identifier` (`email` or normalised `phone`).
   - Always returns HTTP 204/200 generic acknowledgement (`"If an eligible account matches that identifier, password reset instructions have been issued."`) regardless of whether an account exists, preventing email/phone enumeration.
   - When an eligible account (`ACTIVE` or `LOCKED` or `PENDING_ACTIVATION`) exists, revokes prior active `PASSWORD_RESET` tokens, creates a new hashed `AccountActionToken` (30-minute TTL), and invokes `AuthNotificationsService`.
2. **Validate (`GET /api/v1/auth/reset-password/validate?token=...`):**
   - Verifies SHA-256 hash matches an unused, unrevoked, non-expired token (`usedAt IS NULL && revokedAt IS NULL && expiresAt > now()`).
3. **Complete (`POST /api/v1/auth/reset-password`, throttled 10/min):**
   - Validates strong password policy + checks `PasswordHistory` non-reuse.
   - Atomically updates `passwordHash`, `passwordChangedAt`, clears `failedLoginCount`/`lockedUntil`, marks `token.usedAt = now()`, appends `PasswordHistory`, and **revokes all active sessions** (`UserSession` + Redis `rt:revoked:sid:*`) so compromised tokens cannot survive a reset.

---

## 5. Authenticated Change Password Flow

- **Endpoint:** `POST /api/v1/auth/change-password` (`JwtAuthGuard`, throttled 6/min).
- **Controls:** Verifies `currentPassword` via Argon2 before allowing change; checks policy & `PasswordHistory`; optionally revokes all other active sessions (`revokeOtherSessions = true` default in Web Settings UI).
