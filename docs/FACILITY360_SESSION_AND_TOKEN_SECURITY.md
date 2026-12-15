# FACILITY360 — Session & Token Security

**Product:** FACILITY360  
**Modules:** [`apps/api/src/modules/auth/session-security.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/session-security.service.ts), [`apps/api/src/common/guards/jwt-auth.guard.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/guards/jwt-auth.guard.ts), [`services/realtime-gateway/src/main.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/services/realtime-gateway/src/main.ts)

---

## 1. Dual-Channel Token Architecture (Web Cookies vs Mobile Bearer)

| Client Type | Access Token Transport | Refresh Token Transport | CSRF Defence |
|---|---|---|---|
| **Web (`apps/web`)** | Short-lived in-memory variable (`session.tsx`) + `HttpOnly` `f360_at` cookie (`SameSite=Lax`, `Path=/api`) | `HttpOnly` `f360_rt` cookie (`SameSite=Lax`, `Path=/api/v1/auth`) | Non-HttpOnly `f360_csrf` cookie echoed in `X-CSRF-Token` header on state-changing cookie requests |
| **Mobile (`apps/mobile`)** | `Authorization: Bearer <accessToken>` from OS keychain (`expo-secure-store`) | Explicit JSON body `refreshToken` stored in `expo-secure-store` | Not applicable (`Authorization` bearer header, non-cookie) |

- **Zero `localStorage` Token Storage:** `apps/web/lib/api.ts` and `apps/web/lib/session.tsx` were purged of `localStorage` access/refresh token writes (`clearLegacyLocalStorageTokens()` actively clears any legacy keys on mount).
- **Silent Session Restoration:** On browser reload, `SessionProvider` calls `POST /api/v1/auth/refresh` with `credentials: "include"` and `X-CSRF-Token`, restoring the user session seamlessly from `f360_rt` without storing refresh secrets in JS-accessible storage.

---

## 2. JWT Claims & Verification Hardening

Access tokens are signed JWTs carrying:
- `sub` (`userId`), `sid` (`UserSession.id`), `jti` (unique token ID), `activeTenantId`
- `iss`: `"facility360-api"`
- `aud`: `"facility360-clients"`
- Short TTL (`JWT_ACCESS_EXPIRES_IN` defaulting to `15m`)

`JwtAuthGuard` rejects any token failing `issuer` or `audience` checks, validates `UserSession.revokedAt IS NULL && UserSession.expiresAt > now()`, and verifies `User.status === "ACTIVE"`.

---

## 3. Refresh Token Rotation & Reuse Family Revocation

Each login creates a `UserSession` root with a UUID `familyId` (`UserSession.familyId`, defaulted in DB via `gen_random_uuid()`):

1. When `POST /api/v1/auth/refresh` runs with refresh token `rt1`:
   - `SessionSecurityService.refresh` hashes `rt1` and locates the matching `UserSession` (`s1`).
   - **Reuse Detection:** If `s1.revokedAt !== null` (already rotated, logged out, or revoked), **all active sessions sharing `s1.familyId`** are immediately revoked (`revocationReason: "REFRESH_TOKEN_REUSE_DETECTED"`), a `SecurityEvent` is recorded, Redis `rt:revoked:sid:<id>` keys are published for every affected session, and `401 REFRESH_TOKEN_REUSE_DETECTED` is thrown.
   - **Atomic Rotation:** Inside a transaction (`prisma.withPlatform`), `s1` is atomically claimed (`updateMany` where `id = s1.id AND revokedAt IS NULL`), ensuring concurrent duplicate refresh calls cannot mint two valid successors; a new `UserSession` (`s2`) is inserted linking `parentSessionId: s1.id` and `familyId: s1.familyId`, preserving `activeTenantId`, `deviceId`, `deviceName`, `authMethod`, and `mfaCompletedAt`.

---

## 4. Device Management, Logout & Realtime Revocation

- **Endpoints:**
  - `GET /api/v1/auth/sessions` — lists recent & active sessions (excluding token hashes) with `isCurrent` flag, IP, User-Agent, `deviceName`, `authMethod`, `mfaCompletedAt`, and `lastActivityAt`.
  - `PATCH /api/v1/auth/sessions/:sessionId/device` — renames a device (`deviceName`).
  - `DELETE /api/v1/auth/sessions/:sessionId` — revokes a specific session immediately (`revocationReason: "USER_REVOKED_SESSION"`).
  - `POST /api/v1/auth/sessions/revoke-other` — signs out all active sessions except the current `sid`.
  - `POST /api/v1/auth/logout` — revokes current session, publishes Redis revocation, and clears `f360_at`, `f360_rt`, `f360_csrf` cookies.
  - `POST /api/v1/auth/logout-all` — revokes every active session belonging to the user + clears cookies.
- **Realtime Gateway Enforcement ([`services/realtime-gateway/src/main.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/services/realtime-gateway/src/main.ts)):** Socket.IO handshake accepts either `Authorization`/`auth.token` OR `f360_at` from the Cookie header, verifies `issuer` & `audience`, checks Redis `rt:revoked:sid:<sid>`, listens to Redis `facility360:session:revoked` pub/sub to disconnect active sockets immediately upon logout/revocation/suspension, and re-verifies `isRevoked(sid)` inside `subscribe:property`.
