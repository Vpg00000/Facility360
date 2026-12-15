# FACILITY360 — Multi-Factor Authentication (MFA) Implementation

**Product:** FACILITY360  
**Modules:** [`apps/api/src/modules/auth/totp.util.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/totp.util.ts), [`apps/api/src/modules/auth/auth.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/auth.service.ts), [`apps/web/app/settings/page.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/app/settings/page.tsx)

---

## 1. TOTP Cryptography & Secret Storage

- **Algorithm:** RFC 6238 TOTP (HMAC-SHA1, 6 digits, 30-second step, `±1` step skew tolerance).
- **Secret Protection:** Shared secrets are generated as 20 random bytes Base32-encoded and encrypted at rest using **AES-256-GCM** (`encryptTotpSecret` / `decryptTotpSecret`) derived from `JWT_ACCESS_SECRET` + domain separation salt before storage in `User.mfaPendingSecretEnc` or `User.mfaSecretEnc`.
- **Setup Staging:** `POST /api/v1/auth/mfa/setup` writes only `mfaPendingSecretEnc` and `mfaPendingAt` without activating MFA until the user proves possession of a live TOTP code via `POST /api/v1/auth/mfa/enable`.

---

## 2. Recovery Codes

- Enabling MFA (`POST /api/v1/auth/mfa/enable`) generates **8 single-use backup recovery codes** (`XXXX-XXXX` formatted alphanumeric codes).
- Only cryptographic **SHA-256 hashes** of normalised codes are stored in `MfaRecoveryCode` (`usedAt` nullable timestamp).
- Plaintext codes are returned once on enable/regeneration (`POST /api/v1/auth/mfa/recovery-codes/regenerate`), never retrievable later.
- Using a recovery code atomically stamps `usedAt = now()` so it cannot be replayed.

---

## 3. Two-Step Challenge Login Flow (`MFA_REQUIRED`)

Instead of forcing MFA-enabled users to re-submit their password when prompted for a 6-digit code, FACILITY360 uses a dedicated `MfaChallenge` record:

1. **Step 1 (`POST /api/v1/auth/login`):**
   - Verifies email/phone + Argon2id password.
   - If `user.mfaEnabled === true` and no `mfaCode` was supplied inline:
     - Creates a single-use `MfaChallenge` (5-minute TTL, `maxAttempts: 5`, storing hashed `challengeToken`, intended `activeTenantId`, IP, User-Agent).
     - Logs `LoginAttempt` (`MFA_REQUIRED`).
     - Throws `401 Unauthorized` with machine-readable code `MFA_REQUIRED` and `details: { challengeToken, expiresAt, methods: ["TOTP", "RECOVERY_CODE"] }`.
     - Zero access or refresh cookies/tokens are issued yet!
2. **Step 2 (`POST /api/v1/auth/mfa/challenge`):**
   - Validates `challengeToken` (unused, unexpired, `attempts < maxAttempts`).
   - Verifies either 6-digit `code` against decrypted `mfaSecretEnc` **OR** `recoveryCode` against unused `MfaRecoveryCode` hashes.
   - On failure: increments `attempts`; locks challenge after 5 wrong codes.
   - On success: stamps `MfaChallenge.consumedAt = now()`, sets `authMethod: "PASSWORD_MFA"` and `mfaCompletedAt = now()` on the newly issued `UserSession`, and issues full `HttpOnly` auth cookies + session payload.

---

## 4. MFA Lifecycle & Administrative Safety

- **Status Inspection:** `GET /api/v1/auth/mfa/status` returns `{ enabled, pendingSetup, unusedRecoveryCodes, passwordChangedAt }`.
- **Disable MFA:** `POST /api/v1/auth/mfa/disable` requires both `password` verification AND a valid TOTP/recovery code.
- **Session Visibility:** Every `UserSession` records `authMethod` and `mfaCompletedAt`, allowing audit inspection of whether a session completed second-factor verification.
