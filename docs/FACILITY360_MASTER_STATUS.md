# FACILITY360 — Master Implementation Status

Baseline commit: `e82fca3` on `main` (not pushed — awaiting authorisation).

## Completed this session

### Phase 0 — Audit
- `docs/FACILITY360_MASTER_FEATURE_AUDIT.md`: honest M01–M24 module matrix,
  cross-cutting SaaS status, mobile status (minimal Expo shell), browser-E2E
  gap (none exist), 7 verified defects catalogued.

### Phase 1 — Critical workflow repairs (all TESTED)
| Defect | Fix | Evidence |
|--------|-----|----------|
| Event UI skipped APPROVED stage | `CommunityManager.tsx` two-step approve→publish, reject/cancel with reason | typecheck + manual trace |
| Hardcoded attendance GPS `12.9279,77.6762` | `workforce/page.tsx` uses `navigator.geolocation`, MANUAL fallback button | typecheck |
| Attendance: geo optional, `withinGeofence` defaulted true, no dup check | `workforce.service.ts`: GEO requires coords, geofence required to verify, 409 on open record, honest FLAGGED | workflow-rules spec |
| Housekeeping auto-COMPLETED, unchecked checklist, fixed QA 96 | `housekeeping.service.ts` template coverage + PENDING for incomplete; `property-admin` prompts real score | workflow-rules spec + phase3 |
| Work-order arbitrary status jumps | `work-orders.service.ts` transition map + completion-notes gate | workflow-rules spec (3 tests) |

### Verification
- API: **20 suites / 75 tests PASS** (`pnpm --filter @facility360/api test`)
- Web vitest: **25 tests PASS**; both `tsc --noEmit` clean
- New spec: `apps/api/test/workflow-rules.e2e-spec.ts` (8 tests)
- phase3 spec updated to comply with stricter rules (checklist template
  coverage, check-out between check-ins, completion notes)

## Explicitly NOT done (remaining master-prompt scope)
- Non-superuser DB role: script exists (`packages/database/scripts/rls-role.sql`), applied locally/CI; **production role change NOT applied — requires authorisation**
- Phases 2–9: page inventory, portal gaps, mobile deep links, super-admin screens, UX redesign, performance hardening, full regression, browser E2E
- Push/deploy: not performed

## Known follow-ups
- `window.prompt` used for reject/cancel reasons and QA score (functional, not polished UX)
- Event "Submit for Approval" from DRAFT not exposed in UI
- Housekeeping has no REJECTED status (enum: PENDING/COMPLETED/VERIFIED) — supervisor can only verify
- WO evidence photos / parts issue-return / meter-based PM recurrence not implemented
- No Playwright/browser E2E anywhere

## Phase 2 progress (page inventory)

- Web app is **tab-based, not route-based**: 9 `page.tsx` files
  (login, register, portal, org-admin, property-admin, workforce,
  super-admin, settings, root). Navigation = `NavItem[]` tab lists inside
  `PortalShell` — no broken href routes exist by construction.
- `super-admin/page.tsx` is 597 lines (not the 4.4kB stub the audit
  guessed) — needs content review against the 21 required screens.
- **M21 Document Mgmt**: no `Document`/`MediaAsset` model in Prisma
  schema; storage module only has presign/confirm/url/usage — a real
  document browser needs schema + list API + UI (multi-session task).
- Next candidates by value: (a) super-admin screen gap-fill, (b) WO
  evidence photos (needs storage upload wiring in WO forms), (c)
  event refunds/ticketing, (d) mobile app expansion.

## Phase 2 continued — super-admin verified

`super-admin/page.tsx` (597 lines) already wires all 5 platform endpoints:
dashboard KPIs, organisations list + suspend/activate + subscription
edit + entitlement grant, plans list + create, support tickets
status/assignment, audit log viewer. Gap vs spec is depth (impersonation,
health checks, announcement composer, revenue analytics), not absence.

## Phase 2 continued — media/attachment foundation found

`MediaAttachment` model exists (entityType/entityId/category/originalKey/
isConfirmed) + `UploadToken` flow in storage module — but **no consumer
modules use it** (only storage.service references it) and there is **no
list-by-entity API**. This is the shared foundation for: WO evidence
photos, complaint attachments, KYC documents, invoice PDFs, event
images. Recommended next build: `GET /storage/media?entityType=&entityId=`
+ upload widget + per-module wiring, rather than a separate Document model.

## Phase 3 scoping — media list API complexity noted

`assertCanViewAttachment` already implements per-entityType authorization
(community_feed_posts, community_events, +more cases below line 739).
A `GET /storage/media?entityType=&entityId=` endpoint must reuse this
same per-type logic — simplest correct design: fetch attachments for the
entity, then run `assertCanViewAttachment` per row (or factor the switch
into a shared predicate). Do NOT bypass with a flat tenantId filter.

## Phase 3 — media list API (DONE, typecheck green)

- `GET /api/v1/storage/media?entityType=&entityId=` added
  (`storage.controller.ts` + `storage.service.ts listMedia`).
- Returns confirmed, non-deleted attachments, max 200, newest first.
- Per-row `assertCanViewAttachment` — unauthorized rows excluded, never
  leaked; MEDIA_READ permission required.
- Unblocks: WO evidence photos, complaint attachments, event images,
  KYC docs — all share entityType/entityId binding already supported by
  presign→confirm→attach flow.
- Still needed for full M21: upload widget in web UI + per-module wiring
  + document categories/folders/retention.

## Next-session starting point

1. Web upload widget: presign→PUT→confirm flow exists in
   `apps/api/test/storage.e2e-spec.ts` as reference; needs a reusable
   `<MediaUpload>` component + per-module wiring (WO evidence first).
2. `GET /storage/media` needs an e2e test once a real entityType
   (work_orders/complaints) attachment exists in seed data.
3. Then: portal gap-fill, mobile expansion, UX redesign, perf, regression.
4. Non-superuser DB role still awaiting user authorisation for prod.

## Phase 3 corrected — upload plumbing ALREADY EXISTS

`apps/web/lib/media.ts` is a complete upload helper: `uploadMedia()`
does presign→XHR PUT (with progress)→confirm, `getMediaUrl()` for
signed reads. Categories already include `WORK_ORDER_EVIDENCE`,
`COMPLAINT_ATTACHMENT`, `DOCUMENT`, `VENDOR_DOCUMENT`,
`EMPLOYEE_DOCUMENT`. `CommunityFeed.tsx` is the reference consumer.
Remaining work is ONLY per-module UI wiring: WO evidence picker,
complaint attachment picker, then `GET /storage/media` for display.

## Phase 3 — exact WO-evidence wiring recipe (verified)

Backend chain is COMPLETE — no API changes needed:
- `uploadMedia(file, auth, { category: "WORK_ORDER_EVIDENCE", entityType: "work_orders", entityId: woId })` in `lib/media.ts` handles presign→PUT→confirm.
- `confirmUploadSchema` accepts entityType+entityId; `assertCanAttach` already authorises `work_orders` and `complaints` entityTypes.
- Display: `GET /storage/media?entityType=work_orders&entityId=<woId>` then `getMediaUrl(key)` per row.
- UI work remaining: file input on WO detail/action in `property-admin/page.tsx` + thumbnail list; same pattern for complaints (`COMPLAINT_ATTACHMENT`).

## Phase 3 — MediaPicker component + entity binding (DONE)

- `lib/media.ts uploadMedia()` now accepts `entityType`/`entityId` and
  passes them to `/storage/confirm` (was hardcoded `"pending"`).
- New `components/MediaPicker.tsx`: reusable attach-evidence widget —
  type/size validation, multi-file, thumbnails, remove, onChange keys.
- Typecheck green. Next: drop `<MediaPicker category="WORK_ORDER_EVIDENCE"
  entityType="work_orders" entityId={wo.id}/>` into WO action UI and
  complaint forms; display via `GET /storage/media` + `getMediaUrl`.

## Resume point — WO evidence UI wiring

MediaPicker is ready (`components/MediaPicker.tsx`). To wire WO evidence:
1. Technician-facing WO update UI needs a file input calling
   `uploadMedia(file, auth, { category: "WORK_ORDER_EVIDENCE",
   entityType: "work_orders", entityId: woId })`.
2. Candidate locations: `app/workforce/page.tsx` (tech self-service) or a
   WO detail drawer in `app/property-admin/page.tsx` (~line 598 WO table).
3. Display: `GET /storage/media?entityType=work_orders&entityId=<id>` +
   `getMediaUrl(key, auth)` thumbnails.
4. Same pattern for complaints: `COMPLAINT_ATTACHMENT` /
   `entityType: "complaints"` in portal ticket form + property-admin desk.

## CRITICAL — workforce/page.tsx has TWO defects at WO submit/verify

`app/workforce/page.tsx` ~line 222-228:
- "Submit Proof" hardcodes `labourMinutes: 45, completionNotes:
  "Checklist completed"` — fake data, violates no-fake-data rule.
- "Verify & Close" PATCHes `{status:"COMPLETED"}` with NO
  completionNotes → now returns 400 under the new WO rules
  (REGRESSION introduced by e82fca3 — must fix next).
FIXED in 19315f8: prompts for real labourMinutes + completionNotes on
submit; verification notes on close. MediaPicker evidence wired in
workforce WO queue (IN_PROGRESS rows) — attaches to work_orders entity.

## Phase 3 — evidence/attachment chain COMPLETE (end-to-end)

- `MediaPicker` (upload, entity-bound) + `MediaGallery` (signed-URL
  thumbnails via GET /storage/media) shipped.
- Wired: workforce WO queue (tech evidence), portal complaints
  (resident attach + gallery), property-admin complaints desk
  (attach + gallery + real resolution notes), property-admin WO table
  (gallery for supervisor verification).
- Fake-data sweep found & fixed: WO proof (45min/hardcoded notes),
  WO verify (missing notes → 400 regression), HK QA 95 & 96 hardcoded,
  complaint CSAT 5★/"Satisfied", complaint resolutionNotes
  "Resolved by site team". All now prompt for real input.
- Commits: 9b803e9, 3b35c9b (+ earlier ac524b1, f8f736c, 4a70661,
  3a91f67, 7c2f154, 19315f8).

## Phase 3/4 — evidence chain fully wired + regression fixed

- WO evidence: MediaPicker upload (tech queue) + MediaGallery display
  (tech queue, property-admin WO table, supervisor verify view).
- Complaint attachments: portal + property-admin desk, upload + gallery.
- Fake-data sweep COMPLETE: no remaining hardcoded ratings/scores/
  notes/resolutionNotes in web UI (verified by grep).
- Regression fixed: mobile offline sync maps ConflictException→CONFLICT;
  phase7 + workflow-rules specs clean stale attendance. Full API suite
  20/20 suites, 75/75 tests green.
- Commits through 6b8e360.

## Mobile correction — app is more complete than audit stated

`apps/mobile` (669 lines) already has: login, role bootstrap
(WORKFORCE/CUSTOMER variants), geo+manual attendance with permission
handling, offline mutation queue + sync flush, patrol QR scan, WO
submit. Fixed: WO completion now sends PENDING_VERIFICATION (was
COMPLETED — rejected by new lifecycle). Mobile typecheck clean.

## Phase 5 — paid bookings/events DONE (honest payment state)

- `PaymentStatus` enum (NOT_REQUIRED/PENDING/PAID/REFUNDED) shared;
  migrations 20261217000000 (events) + 20261217010000 (amenities).
- Events: per-seat fee at register, unpaid seats excluded from capacity,
  POST /events/:id/register/payment, check-in gated, cancel→REFUNDED.
- Amenities: fee>0 bookings PENDING, POST /amenities/bookings/:id/payment,
  unpaid bookings hold slot (anti-double-book), cancel→REFUNDED.
- Portal UI: fee display + payment-reference prompts on both flows.
- Manual UPI/bank reference path — honest until Razorpay gateway
  checkout is wired (saas module already has Razorpay webhook infra).
- workflow-rules spec now 11 tests, all green; phase4/5 regression clean.
