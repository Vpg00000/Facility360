# FACILITY360 — Mobile Authentication Architecture

**Product:** FACILITY360 Mobile (`apps/mobile`, `@facility360/mobile`)  
**SDK:** Expo (~52) + React Native + TypeScript + `expo-secure-store@~14.2.4` + `@facility360/mobile-sdk`

---

## 1. Secure Token Storage (`expo-secure-store`)

Previously, `apps/mobile/src/lib/mobile-api.ts` stored access and refresh tokens in unencrypted `AsyncStorage`. Prompt 03 replaces token persistence cleanly:

- **Encrypted Keychain Storage:** Access tokens (`f360_mobile_at`), refresh tokens (`f360_mobile_rt`), and active organisation (`f360_mobile_org`) are persisted via `expo-secure-store` (`Keychain` on iOS, `EncryptedSharedPreferences` / Keystore on Android), with graceful fallback only for unsupported non-native environments such as Expo Web if used during local preview.
- **Offline Queue Separation:** `mobileOfflineQueue` (`f360_mobile_offline_queue`) remains cleanly separated in `AsyncStorage` (non-credential operational mutations queued via `OfflineMutationQueue` from `@facility360/mobile-sdk`).
- **One-Time Legacy Migration:** `readSecureTokens()` cleans up any prior plaintext token entries if present.

---

## 2. Mobile Authentication Flows (`apps/mobile/App.tsx`)

1. **Cold Launch Session Restore & Silent Refresh:**
   - Reads stored tokens from `expo-secure-store`.
   - Calls `GET /api/v1/auth/me`; if `401` (expired access JWT), transparently calls `POST /api/v1/auth/refresh` using the stored `refreshToken`, rotates both tokens back into `expo-secure-store`, and re-hydrates `/api/v1/auth/me`.
   - Failed refresh clears stored credentials cleanly and returns the user to `LOGIN`.
2. **Email / Phone Sign-In & Two-Step MFA:**
   - Supports Email or Phone login (`identifier` + `password`) with Show/Hide password toggle.
   - Detects `MFA_REQUIRED` (`MobileApiError` carrying `details.challengeToken`) and transitions smoothly to the in-app **MFA Verification** screen (`POST /api/v1/auth/mfa/challenge`), supporting both 6-digit authenticator codes and recovery codes.
3. **Self-Service Recovery & Activation:**
   - Built-in **Forgot Password** (`POST /api/v1/auth/forgot-password` + `POST /api/v1/auth/reset-password`) and **Activate Account** (`GET /api/v1/auth/activation/validate` + `POST /api/v1/auth/activation/complete`) views inside the mobile auth navigator.
4. **Multi-Organisation Picker & Context Switcher:**
   - If the authenticated user holds memberships in multiple organisations and has not chosen an explicit target, renders the `ORG_PICKER` screen.
   - Authenticated header includes **Switch Org** (`POST /api/v1/auth/switch-organisation`) which atomically updates `activeTenantId` and rotates tokens in `expo-secure-store`.
5. **Real Server Sign-Out & Sign Out All Devices:**
   - `Sign Out` invokes `POST /api/v1/auth/logout` with `{ refreshToken }` before wiping `expo-secure-store`.
   - `Sign Out All` invokes `POST /api/v1/auth/logout-all`, revoking mobile, web, and realtime sessions server-wide.

---

## 3. Role-Adaptive Navigation

Post-authentication UI experience is resolved via `resolveMobileExperience(me)` from `@facility360/mobile-sdk`:
- Guard / Security roles -> **Guard Operations** (Gate Pass QR scanner, Visitor checkin, Incident alerts).
- Technician / Housekeeping / Supervisor roles -> **Technician & Operations** (Work Orders, PM Tasks, Evidence upload).
- Resident / Owner / Tenant / Family / Office Employee roles -> **Resident & Occupant** (My Unit, Pre-approved Visitor Passes, Service Requests).
- Offline action queue (`OfflineMutationQueue`) flushes cleanly upon reconnect.
