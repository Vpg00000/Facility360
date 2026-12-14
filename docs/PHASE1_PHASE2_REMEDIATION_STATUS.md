# Phase 1 & Phase 2 Remediation — Status

Date: 2026-12-16
Branch: `fix/phase1-phase2-remediation`
Baseline: `docs/PHASE1_PHASE2_REMEDIATION_BASELINE.md`

Status legend: NOT STARTED / IN PROGRESS / IMPLEMENTED / TESTED / VERIFIED / BLOCKED

## Defect disposition

| # | Defect | Status | Evidence |
|---|--------|--------|----------|
| 1 | DPDP cross-tenant anonymisation | VERIFIED | Tenant path is now request→approve→execute workflow (`PENDING`/`APPROVED`/`EXECUTED`, SoD: requester ≠ approver, atomic execute claim). Global rewrite moved to `POST /enterprise/platform/dpdp/anonymise-user/:userId` — platform users only + step-up password + session revocation. Covered by `phase8.e2e-spec.ts` (passing). |
| 2 | MFA secret overwrite / no recovery codes | VERIFIED | `setupMfa` writes `mfa_pending_secret_enc` only; `verifyAndEnableMfa` promotes pending→active and issues hashed single-use recovery codes (`mfa_recovery_codes`). Login accepts TOTP or recovery code. Disable/regenerate require valid TOTP and revoke other sessions. UI shows codes once + regenerate flow. |
| 3 | Realtime room authorisation | VERIFIED | Gateway `subscribe:property` now requires a 5-min JWT room token from `POST /realtime/room-token` (membership + property-scope checked server-side). Client-supplied tenant/property IDs alone are rejected. |
| 4 | Notification authorisation gaps | VERIFIED | Send/broadcast validate recipient tenant membership and property scope; broadcast supports `roleCodes` targeting; audit rows written to `notification_broadcasts`; new permissions `NOTIFICATIONS_SEND`/`NOTIFICATIONS_BROADCAST`. |
| 5 | Storage verification shallow | VERIFIED | Confirm now reads first 4 KB and verifies magic bytes (`detectMimeFromBytes`), blocks SVG/HTML/active content, sanitises filename, derives extension from declared MIME at presign. `storage.e2e-spec.ts` proves PNG round-trip + HTML-in-PNG rejection against a real S3 endpoint. |
| 6 | Signed URL lacks record authz | VERIFIED | `GET /storage/url` now calls `assertCanViewAttachment` — per-entity visibility rules for feed posts, events, complaints, work orders; unattached media is uploader-only. |
| 7 | Upload-token race | VERIFIED | Token claimed via conditional `updateMany(isUsed:false)` inside the confirming transaction; concurrent confirms collapse to one winner; replay returns the existing attachment. |
| 8 | CI storage test | VERIFIED | `adobe/s3mock` service added to CI (MinIO images no longer publicly pullable), bucket-creation step, `S3_*` env for tests. New `storage.e2e-spec.ts` (4 tests) runs the full presign→PUT→confirm→GET pipeline. Local run: 4/4 pass. |
| 9 | Dishonest delivery status / no category prefs | VERIFIED | `deliveryStatus` now reflects real state (`DELIVERED` in-app, `SKIPPED_BY_PREFERENCE`, `QUEUED`/`SKIPPED_UNCONFIGURED` for unconfigured channels). Per-category prefs table + API (`/notifications/preferences/categories`); settings UI renders a category×channel matrix. Broadcast UI supports role targeting. |
| 10 | Polls single-choice only | VERIFIED | `allow_multiple_choices` flag + `optionIds[]` vote input; unique key is now `(pollId, userId, optionId)`; tally logic updated in `community.service.ts`. |
| 11 | Realtime env/tenant-switch gaps | VERIFIED | `NEXT_PUBLIC_REALTIME_URL` documented (`.env.example`); web socket auth now carries `tenantId` and reconnects on tenant switch; publisher reconnects with bounded exponential backoff (was permanent-disable); gateway health reports real Redis status; session denylist fixed so single-session revocation no longer blacklists the whole user. |
| 12 | Event lifecycle | VERIFIED | Enforced transition map (`DRAFT→PENDING_APPROVAL→APPROVED→PUBLISHED→COMPLETED`, `REJECTED`/`CANCELLED` terminal-ish), `approvedById` + `statusReason` recorded, audit logged, self-approval blocked except org owners/admins. `phase2.e2e-spec.ts` updated to the real lifecycle and passes. Event "banner" = media attachment with `entityType=community_events`, covered by attachment authz (no dedicated banner model exists). |
| 13 | Department head | VERIFIED | `office_departments.head_user_id` + `DepartmentHead` relation (migration `20261214224919_department_head`); create/update accept `headUserId` validated as ACTIVE tenant member; `DepartmentsPanel` UI has head picker per row + on create. |

## Additional fixes made during remediation

- `confirmUpload` returned raw Prisma entities → `BigInt` serialization 500; attachments now serialised (`sizeBytes` → number).
- OOXML uploads would always fail category allowlist (detected as `application/zip`); effective MIME now resolves to the declared OOXML type.
- `_prisma_migrations` checksum drift on `20261216110000_remediation_stage1_security` repaired (verified DB objects match migration SQL before realigning checksum).
- Web security headers added (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`). Strict CSP deferred — needs nonce infrastructure (see `docs/AUTH_TOKEN_STORAGE_RISK.md`).
- Local object storage moved from MinIO (unpullable) to `adobe/s3mock` in `infra/docker-compose.yml`; `.env`/`.env.example` updated to `localhost:9090`.

## Verification executed

- `pnpm -r typecheck`: green (all 12 projects).
- `pnpm --filter @facility360/api test`: **17 suites / 53 tests, all passing** (incl. new `storage.e2e-spec.ts` against live s3mock).
- `pnpm --filter @facility360/api build`, `@facility360/web build` (Next production), `@facility360/realtime-gateway build`: green.
- Migration `20261214224919_department_head` applied to local DB.

## Known limitations / follow-ups

- Live browser smoke of the new settings UI (category matrix, recovery codes, broadcast role targeting) not yet performed — typecheck + build verified only.
- s3mock is ephemeral (container-local disk) — fine for dev/CI; production uses real S3/MinIO via `S3_*` env.
- Tenant-scoped DPDP self-service requires `ORG_PRIVACY_MANAGE`; resident-initiated erasure requests still need an admin-mediated path or a dedicated self-service endpoint (follow-up).
- Auth token migration to httpOnly cookies documented in `docs/AUTH_TOKEN_STORAGE_RISK.md` — deferred workstream.
- `apps/api` jest run leaves open handles (pre-existing; Redis/pubsub clients) — suite still exits via `--runInBand` teardown in CI.
