# Auth Token Storage — Risk Assessment & Migration Plan

Date: 2026-12-16
Status: ACCEPTED RISK (documented, migration deferred)

## Current state

- `apps/web` stores the JWT access token and tenant selection in `localStorage`
  (see `apps/web/lib/session.ts`). The refresh token is held by the API-side
  session row (`user_sessions.refresh_token_hash`); the client keeps the opaque
  refresh token alongside the access token in web storage.
- Access tokens are short-lived (15 min, `JWT_ACCESS_TTL_SECONDS=900`) and the
  refresh token rotates on every `/auth/refresh` call.
- Session revocation is enforced server-side (`user_sessions.revoked_at` +
  Redis denylist `rt:revoked:*` checked by the realtime gateway), so a stolen
  token can be killed, but cannot be prevented from being *read* by XSS.

## Risk

Any successful XSS in the web origin can exfiltrate both tokens. Impact is
bounded by:

- 15-minute access-token lifetime.
- Refresh rotation + reuse detection window (a stolen refresh token used by the
  attacker invalidates the legitimate session on next refresh).
- Per-session revocation and the realtime denylist.

Residual risk remains for the refresh-token lifetime (30 days) if the attacker
uses it before the legitimate client does.

## Why deferred

Moving to `httpOnly; Secure; SameSite=Strict` cookies requires:

1. CSRF protection (SameSite alone is insufficient for state-changing POSTs).
2. Cookie-aware CORS credentials on the API (`Access-Control-Allow-Credentials`
   + explicit origin, already partially in place).
3. Socket.IO gateway auth via cookie or a short-lived ticket instead of the
   bearer token in `handshake.auth`.
4. Mobile app (`apps/mobile`) keeps bearer tokens — a dual-mode auth contract.

This is a cross-cutting change touching web, API, gateway, and mobile; it was
deferred from the Phase 1/2 remediation to avoid destabilising the auth path
during security fixes. It is scheduled as a dedicated hardening workstream.

## Migration plan (when scheduled)

1. API: add `POST /auth/session` cookie mode — set `__Host-` prefixed
   `httpOnly; Secure; SameSite=Strict` cookies for access + refresh tokens;
   keep bearer mode for mobile.
2. API: add CSRF token endpoint (`GET /auth/csrf`) + `X-CSRF-Token` validation
   on mutating cookie-authenticated requests.
3. Web: `credentials: "include"` in `apiRequest`; drop localStorage tokens.
4. Gateway: accept a one-time socket ticket minted by `POST /realtime/ticket`
   (cookie-authenticated) instead of the raw JWT.
5. Migration window: dual-accept bearer + cookie for one release, then remove
   bearer for web origins.

## Interim mitigations (already in place)

- CSP headers should be verified in `apps/web/next.config.ts` / deployment
  proxy — no inline-script allowances beyond Next.js requirements.
- All user-generated content rendered via React escaping; no
  `dangerouslySetInnerHTML` for remote content (verify per release).
- Refresh-token rotation limits the window of a stolen token.
