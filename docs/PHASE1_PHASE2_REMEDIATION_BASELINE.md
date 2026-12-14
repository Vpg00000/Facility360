# Phase 1 & Phase 2 Remediation — Baseline Audit

Date: 2026-12-15
Branch: `fix/phase1-phase2-remediation` (created from `main`)
Baseline commit: `d5b1f6b` (`fix(realtime-gateway): load repo-root .env so JWT auth works locally`)
Working tree at branch creation: clean.

## Repository structure

pnpm monorepo:

- `apps/web` — Next.js 15 (App Router) portals: `/portal`, `/property-admin`, `/org-admin`, `/super-admin`, `/workforce`, `/settings`
- `apps/api` — NestJS modular monolith, `/api/v1` prefix, 16 e2e suites
- `apps/mobile` — Expo app
- `services/realtime-gateway` — Socket.IO gateway on :4100, Redis-backed routing
- `services/background-workers` — worker service
- `packages/database` — Prisma schema + migrations + seed
- `packages/permissions`, `packages/validation` — shared RBAC + zod schemas

## Migrations

17 migrations applied locally, latest `20261216100000_office_department_is_active`.
Relevant tables: `users` (mfa_enabled, mfa_secret_enc), `media_attachments`,
`upload_tokens`, `tenant_storage_usage`, `storage_alert_logs`,
`community_events` (EventStatus: DRAFT/PENDING_APPROVAL/APPROVED/PUBLISHED/COMPLETED/CANCELLED),
`community_polls`/`poll_options`/`poll_votes` (`@@unique([pollId, userId])` — single-choice only),
`notification_preferences` (global channel booleans only — no per-category prefs),
`notifications` (deliveryStatus varchar, default DELIVERED),
`dpdp_privacy_requests` (status varchar, default COMPLETED),
`office_departments` (isActive; no head-assignment field),
`doc_number_sequences`, `audit_logs`, `login_audit_logs`, `user_sessions`.

## Authentication flow

- `POST /auth/register-organisation`, `POST /auth/login` (password → optional TOTP → JWT access 15 min + opaque refresh 30 d, refresh rotation on `/auth/refresh`)
- JWT payload: `{ sub, email, isPlatformUser }` signed with `JWT_ACCESS_SECRET`
- `GET /auth/me` returns roles/permissions/allowedPropertyIds
- Sessions in `user_sessions` (refreshTokenHash, revokedAt, ip/userAgent)
- MFA: `setupMfa` writes `mfaSecretEnc` directly; `verifyAndEnableMfa` sets `mfaEnabled`; `disableMfa` requires TOTP; `/auth/me` exposes `mfaEnabled`

## Tenant isolation

- `PrismaService.withTenant(tenantId, fn)` sets `app.tenant_id` for RLS
- `withPlatform` for cross-tenant auth paths
- Permission checks via `@RequirePermissions` + `ServerAuthContext` (roles, permissions, allowedPropertyIds)
- Property-scope filtering via `allowedPropertyIds` in services

## Media upload workflow (current)

1. `POST /storage/presign` (MEDIA_UPLOAD) → size cap per category (FEED_IMAGE 20 MB etc.) + quota pre-check → S3 presigned PUT (15 min) + `upload_tokens` row
2. Browser PUTs directly to S3/MinIO
3. `POST /storage/confirm` → HeadObject size/ContentType check → atomic `used_bytes` conditional UPDATE → `upload_tokens.isUsed=true` → `media_attachments` row (isConfirmed=true)
4. `GET /storage/url?key=` (MEDIA_READ) → tenant+confirmed check → 15-min signed GET

## Notification architecture

- `notifications` table per user/channel/category; `notification_preferences` per (tenant,user) global channel toggles
- `POST /notifications/send` (NOTICE_MANAGE) single recipient; `POST /notifications/broadcast` (NOTICE_MANAGE) org/property/role scoped
- `RealtimePublisher` publishes `notification:new` to Redis `facility360:events`; gateway routes to `user:{id}` rooms
- `deliveryStatus` written as `DELIVERED`/`SKIPPED_BY_PREFERENCE` — no provider adapters; nothing actually sent externally

## Realtime architecture

- Gateway: JWT auth middleware (`JWT_ACCESS_SECRET`), auto-join `user:{sub}` room, `subscribe:property` joins `tenant:{t}:property:{p}` trusting client-supplied IDs, subscribes to Redis `facility360:sos|gate|events`
- Web `PortalShell`: socket.io-client with token auth, refreshes bell + toast on `notification:new`

## Events & polls (current)

- Events: create (EVENT_CREATE) → status transitions via `PATCH /community/events/:id/status` (EVENT_APPROVE); EventStatus enum exists; banner: `CommunityManager` has banner upload via media pipeline per prior report — needs verification
- Polls: create (NOTICE_MANAGE), vote `POST /community/polls/:id/vote` (NOTICE_READ); single-choice enforced by `@@unique([pollId,userId])`; no `allowMultipleChoices` field

## MFA implementation (current)

- TOTP via `totp.util.ts` (base32 secret, encrypted `mfa_secret_enc` with `MFA_ENCRYPTION_KEY`)
- **Defect confirmed**: `setupMfa` overwrites `mfaSecretEnc` unconditionally — an active MFA secret can be silently replaced; no pending-secret state, no recovery codes

## DPDP implementation (current)

- `GET /enterprise/dpdp/requests` (ORG_MEMBERS_MANAGE), `POST /dpdp/export-my-data` (self), `POST /dpdp/anonymise-user/:userId` (ORG_MEMBERS_MANAGE)
- **Defect confirmed**: `anonymiseUserSubject` verifies tenant membership then globally rewrites `users.email/phone/status=DEACTIVATED`, profile, and revokes ALL sessions — cross-tenant impact for multi-org users; executes immediately with no approval workflow

## Test coverage

- 16 suites / 49 tests, all passing locally (`pnpm --filter @facility360/api test`, ~10 s)
- Suites: phase1–10 e2e, community-feed, security, tenancy-validation, billing-gst, entitlement-engine, mobile-sdk, phase10-performance

## Current build/test status (local)

- `pnpm -r typecheck`: green (all packages)
- `next build`: green
- API tests: 49/49 green locally
- Live smoke (this session): login, `/search`, `/tasks/*`, realtime socket + `notification:new` delivery all verified working

## CI status

- `.github/workflows/ci.yml`: postgres+redis services, install → db:generate → db:migrate → db:seed → typecheck → api build → web build → gateway build → workers build → api test
- **Known failure**: run `49403882912` — `community-feed.e2e-spec.ts` test "Storage: presign returns objectKey and presignedUrl for authenticated user" expected 201, got 503 (`STORAGE_NOT_CONFIGURED`). Correct behaviour when S3 env is absent; test needs S3 mocking. No MinIO service in CI.

## Confirmed defects (verified by inspection this audit)

1. **DPDP cross-tenant anonymisation** — org admin can globally deactivate/anonymise any member's account across all tenants; no approval workflow; immediate irreversible execution.
2. **MFA secret overwrite** — `setupMfa` replaces `mfaSecretEnc` even when `mfaEnabled=true`; no pending secret, no recovery codes, no step-up on sensitive ops.
3. **Realtime room authorisation** — `subscribe:property` trusts client-supplied tenantId/propertyId; no server-side membership/scope validation.
4. **Notification authorisation gaps** — send/broadcast gated by `NOTICE_MANAGE` (no dedicated send permission); broadcast propertyId not validated against sender's property scope; client can pass explicit recipient IDs.
5. **Storage verification shallow** — confirm uses `HeadObject` metadata only; no magic-byte/signature check; SVG/HTML not blocked; filename not sanitised separately from key.
6. **Signed URL lacks record authz** — `GET /storage/url` checks tenant+confirmed only, not parent-record visibility.
7. **Upload-token race** — `isUsed` checked on a stale fetch outside the confirming transaction; `update` not conditional → duplicate confirms possible under concurrency.
8. **CI storage test** — expects presign success without S3; needs mocked S3 + separate MinIO integration job.
9. **Notification delivery status dishonest** — `DELIVERED` written without any provider; no per-category preferences; no QUEUED/SENT/FAILED/SKIPPED_UNCONFIGURED states.
10. **Polls single-choice only** — schema `@@unique([pollId,userId])`; no multi-choice support.
11. **Realtime env/tenant-switch gaps** — hardcoded `localhost:4100` fallback in web; no `NEXT_PUBLIC_REALTIME_URL`; socket not re-scoped on tenant switch; publisher disables permanently after one Redis error.
12. **Event lifecycle** — enum supports full lifecycle but transition validation/approver recording/banner association need verification.
13. **Department head** — `office_departments` has no head field; panel is name/code/isActive only.

## Known limitations carried forward

- MinIO not running locally during earlier verification (media upload code-verified only)
- Session tokens in localStorage (XSS risk) — migration deferred, plan doc required
- Recharts bundle weight (~160 kB) — `next/dynamic` candidate
- Dense ERP/super-admin tables remain scroll-only on mobile
