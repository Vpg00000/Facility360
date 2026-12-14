# Phase 3–8 Review Remediation — Status

Date: 2026-12-15
Branch: `main`
Baseline commit reviewed: `db74a28` (Phase 3–8 feature commit)
Work landed in: `1cffce3` (Phase 1–2 remediation), `f4e297e` (this remediation)

Status labels: NOT STARTED / IN PROGRESS / IMPLEMENTED / TESTED / VERIFIED / BLOCKED

---

## 1. Priority 1 — Global search data-access vulnerabilities

| Finding | Status | Evidence |
|---|---|---|
| 3.1 Employee search OR-collision leaked cross-property employees | VERIFIED | `search.service.ts` employee group now uses an explicit `AND` array: `{tenantId}`, `{status:"ACTIVE"}`, property-scope `OR{primaryPropertyId in scope, null}`, and the search-term `OR`. Regression: `search-security.e2e-spec.ts` — PM (Business Park scope) cannot find Emerald employee `UVG-EMP-104`, owner can. |
| 3.2 Invoice search missing property scope | VERIFIED | Invoice group now applies `propFilter` (`propertyId in allowedPropertyIds`); org-level (`propertyId null`) invoices are excluded for scoped users. Same spec: PM cannot find Emerald invoice `SRCH-EMR-*`, Emerald-scoped resident can. |
| 3.3 Audit of all 12 search groups | VERIFIED | Every group now carries an explicit `tenantId` filter (defence-in-depth — see §11 RLS note), the correct read permission, property scope where the model is property-scoped, deterministic `orderBy` with `take: 6`, and query length capped at 100 chars (min 2). |
| 3.4 Event visibility lifecycle | VERIFIED | Event group mirrors `CommunityService.listEvents`: non-approvers see only `PUBLISHED`/`COMPLETED` plus own submissions; `EVENT_APPROVE` holders see the full pipeline within property scope. Tested: resident cannot find `PENDING_APPROVAL` event, can find `PUBLISHED`; org-wide approver sees pending; property-scoped approver does not see out-of-scope pending events. |
| 3.5 Security regression tests | TESTED | `apps/api/test/search-security.e2e-spec.ts` — 10 tests covering cross-property employee/invoice isolation, org-wide access, missing-permission groups, tenant isolation (Horizon vs UVG), event visibility, query length limits. All pass. |

### Additional defect found & fixed during this stage

- **Tenant isolation relied solely on Postgres RLS**, but the application DB role (`facility360`) is a **superuser with `BYPASSRLS`** in both local dev and CI (`POSTGRES_USER` creates a superuser). RLS policies exist and `FORCE ROW LEVEL SECURITY` is set, yet they never filter for this role — proven by a raw psql test returning cross-tenant rows. Search was the only audited surface; all 12 groups now include explicit `tenantId` in their `where`. **Recommendation (§18):** run the API under a non-superuser role, or audit every module for explicit tenant filters. Tasks service already filters explicitly.

## 2. Priority 2 — Search results open the actual record

| Finding | Status | Evidence |
|---|---|---|
| 4.1 Record-level deep links | VERIFIED | `hrefFor(type, isStaff, recordId)` emits `?tab=<tab>&recordId=<id>` for all 12 entity types across staff (`property-admin`, `org-admin`) and portal destinations. Unit-tested in `SearchDialog.test.ts` (7 tests). |
| 4.2 Destination-page behaviour | VERIFIED (highlight model) | Pages read `recordId` once, pass `highlightId` to `ResponsiveTable` (new prop: matching row gets `id="rec-<id>"` + `.record-hit` outline and scrolls into view), highlight matching cards in `CommunityManager` (new `focusEventId` prop), `OrgErpTabs` vendor/invoice rows, and portal booking/event/notice cards. **There are no per-record detail panels anywhere in the app** — records are managed via inline table actions, so "open the record" is implemented as navigate-to-tab + highlight/scroll-to-row. Authorization is never delegated to the URL: lists are loaded through the same scoped APIs, so a forged `recordId` simply matches nothing. |
| 4.3 Keyboard & race safety | VERIFIED | Ctrl/⌘K, arrows, Enter (now passes `item.id`), Escape, mouse selection preserved. New monotonic `requestSeq` guard prevents slow earlier responses overwriting newer results; API failure now shows an explicit error message instead of a silent empty state. |

### Gaps closed while wiring deep links

- `property-admin` workforce tab never rendered the loaded `employees` array — added an **Employee Directory** table (also makes employee deep links land somewhere).
- `property-admin` work-orders tab loaded `pmSchedules` but never displayed them — added a **Preventive Maintenance Schedules** table.
- `org-admin` properties deep link auto-opens the property structure explorer for the matching property.

## 3. Priority 2 — Task Centre

| Finding | Status | Evidence |
|---|---|---|
| 5.1 Record-level task navigation | VERIFIED | `TaskCentre` strips `event-`/`booking-`/`pm-` id prefixes and passes the record id to `hrefFor`. complaint→complaints, work_order/pm_due→work-orders, event_approval/event→community, booking→amenities; portal users get portal tabs. |
| 5.2 Loading/error/empty states | VERIFIED | Replaced `Promise.all` + silent `.catch(() => empty)` with `Promise.allSettled`: genuine loading skeleton, true empty states, per-panel error boxes with **Retry**, and a partial-data notice when only one endpoint fails. A failed query can no longer masquerade as "Nothing needs your attention". |
| 5.3 `days` validation | VERIFIED | `tasks.controller.ts` now requires a strict integer 1–90 (default 30); `days=abc`, `0`, `-5`, `1.5`, `91` all return HTTP 400. Service retains its own clamp as defence-in-depth. Tests: `tasks-calendar.e2e-spec.ts` (4 tests). |
| 5.4 Task security | VERIFIED | All four summary sections and three calendar queries already carry `tenantId` + `propertyScopeWhere(ctx)` + permission gates + bounded `take`. Verified by inspection; covered indirectly by tenant-isolation search tests and existing phase suites. |

## 4. Priority 2 — CSV export security

| Finding | Status | Evidence |
|---|---|---|
| 6 Formula injection | VERIFIED | `escapeCell` now prefixes any string whose first meaningful char (after whitespace/control chars incl. tab/CR smuggling) is `=`, `+`, `-`, `@` with `'`. Genuine `number` values bypass string handling so negative amounts export cleanly. Headers are escaped identically. `safeFilename()` strips path separators/control chars; `revokeObjectURL` deferred 1s so the download is never cancelled. BOM preserved. Tests: `lib/csv.test.ts` — 8 tests covering `=HYPERLINK`, `+SUM`, `-1+2` string, `@SUM`, tab/space/CR-smuggled formulas, formula headers, negatives, commas/quotes/newlines, INR, Hindi+English unicode, null/empty. |

## 5. Priority 2 — Chart timezone correctness

| Finding | Status | Evidence |
|---|---|---|
| 7.1 Timezone handling | VERIFIED | New `apps/web/lib/dates.ts`: `zonedDateKey`, `zonedMonthKey`, `recentDayKeys`, `timezoneLabel`, `finiteNumber` — all `Intl`-based in an explicit timezone (default `Asia/Kolkata`, overridable per property/org via new optional `timeZone` prop). `DailyCheckinsChart`, `MonthlyExpenseTrend`, `UtilityReadingsChart` no longer use `toISOString()` UTC slicing or browser-local getters; each displays a "Reporting timezone: …" caption. Invalid/missing timestamps and non-numeric readings are skipped, never plotted as NaN. `ExpenseCategoryChart`/`MonthlyBillingChart` NaN-guarded. Portal date-picker defaults now use `zonedDateKey`. Tests: `lib/dates.test.ts` — 10 tests (India midnight, UTC-midnight boundaries, multiple timezones, invalid/missing, month/year boundary, consecutive-day buckets). |

## 6. Priority 2 — Chart integration & ResponsiveTable audit

| Finding | Status | Evidence |
|---|---|---|
| 8.1 Charts use real data | VERIFIED | Audited every call site: `property-admin` dashboard (complaints/bills/attendance from scoped APIs), `OrgErpTabs` finance (expenses + `/finance/profitability`), `OrgIntelligenceTab` (utility readings). No placeholder data; empty states are truthful; INR formatting throughout. |
| 8.2 ResponsiveTable | VERIFIED | Single column-definition source renders desktop table + mobile cards; `display:none` keeps the inactive representation out of the a11y tree; action buttons live inside cells (no duplicate-ID risk); empty states preserved; overflow via `.table-wrap`. New `highlightId` prop adds `rec-<id>` anchors + `.record-hit` styling without altering columns/sorting. No filtering/sorting/pagination existed to lose. Manual viewport testing not performed — structural audit only (see §17). |
| 8.3 Design system | VERIFIED | `EmptyState`, `ErrorState` (with retry), `Skeleton`, `KpiCard`, `ExportCsvButton`, `PageLoader` reviewed; `:focus-visible` and `prefers-reduced-motion` rules exist in `globals.css`. No defects requiring change found. |

## 7. Priority 2 — Search & task performance

| Finding | Status | Evidence |
|---|---|---|
| 9 Search efficiency | VERIFIED | Query length 2–100 chars; `take: 6`/group; deterministic `orderBy` with `id` tiebreaks; per-group permission gate avoids queries entirely; failures logged by entity type + error name only. Groups run sequentially inside `withTenant` transactions — bounded and pool-friendly. Global `ThrottlerGuard` (120 req/min) covers the endpoint. `contains`+`insensitive` cannot use btree indexes — trigram (`pg_trgm`) indexes are a possible future optimisation (§18). |
| 9 Task efficiency | VERIFIED | All queries bounded (`take` 8–100), tenant+property+assignee filtered, deterministic ordering, 90-day horizon cap, items sliced to 100. No unbounded calendar loads. |

## 8. Priority 1 — CI stabilisation

| Finding | Status | Evidence |
|---|---|---|
| 10 S3/storage test failure | VERIFIED | Resolved in the Phase 1–2 remediation (`adobe/s3mock` service + bucket step + `S3_*` env); `storage.e2e-spec.ts` passes locally against a live S3 endpoint (4/4). This session pinned `adobe/s3mock:5.2.3` in `ci.yml` and `infra/docker-compose.yml` (was `latest`). Added `pnpm --filter @facility360/web test` (vitest) to CI so the 25 new frontend tests are enforced. MinIO itself remains unpullable (documented previously); s3mock is the deterministic stand-in for both unit-path and real-S3-path tests. |

## 9. Phase 1–2 remediation re-verification

- `docs/PHASE1_PHASE2_REMEDIATION_STATUS.md` findings spot-checked against current code: storage confirm/URL auth, realtime room tokens, MFA lifecycle, DPDP approval flow, notification prefs — all still present; **full API suite (19 suites / 67 tests) green**, including `storage`, `community-feed`, `phase8` specs.
- No Phase 1–2 regressions introduced.

## 10. Files changed (this remediation, commit `f4e297e`)

- `apps/api/src/modules/search/search.service.ts` — tenantId filters, employee AND-structure, invoice/event scoping
- `apps/api/src/modules/tasks/tasks.controller.ts` — strict `days` validation
- `apps/api/test/search-security.e2e-spec.ts` — new (10 tests)
- `apps/api/test/tasks-calendar.e2e-spec.ts` — new (4 tests)
- `apps/web/components/SearchDialog.tsx` — recordId links, race guard, error state
- `apps/web/components/TaskCentre.tsx` — record links, settled-state error/retry UI
- `apps/web/components/ui.tsx` — `ResponsiveTable.highlightId`
- `apps/web/components/CommunityManager.tsx` — `focusEventId`
- `apps/web/components/OrgErpTabs.tsx` — `highlightId` on vendor/invoice rows
- `apps/web/components/charts.tsx` — timezone-aware grouping + NaN guards + tz captions
- `apps/web/lib/csv.ts` — formula-injection protection, safeFilename, deferred revoke
- `apps/web/lib/dates.ts` — new timezone utilities
- `apps/web/lib/csv.test.ts`, `lib/dates.test.ts`, `components/SearchDialog.test.ts` — new (25 tests)
- `apps/web/app/{property-admin,org-admin,portal}/page.tsx` — recordId plumbing, employee & PM tables, highlights
- `apps/web/app/globals.css` — `.record-hit`
- `apps/web/vitest.config.ts`, `package.json` — vitest + `test` script
- `.github/workflows/ci.yml` — pinned s3mock, web test step
- `infra/docker-compose.yml` — pinned s3mock
- `pnpm-lock.yaml`

No database migrations. No permission changes.

## 11. Commands executed & actual results

- `pnpm jest test/search-security.e2e-spec.ts` → **10/10 pass**
- `pnpm jest test/tasks-calendar.e2e-spec.ts` → **4/4 pass**
- `pnpm jest --runInBand` (full API suite) → **19 suites / 67 tests pass**
- `pnpm vitest run` (web) → **3 files / 25 tests pass**
- `pnpm --filter @facility360/web typecheck` → clean
- `pnpm --filter @facility360/api typecheck` / `build` → clean
- `NODE_ENV=production pnpm --filter @facility360/web build` → clean (12 routes)
- `pnpm --filter @facility360/api build` → clean

## 12. Security decisions

- Explicit `tenantId` in every search `where` (RLS bypass by superuser role makes it mandatory, not optional).
- Invoice property scope excludes `propertyId = null` for scoped users per the review's business rule.
- Employee scope includes org-level employees (`primaryPropertyId = null`) — org-wide staff visible to all property scopes; flagged for product confirmation.
- Search returns minimal fields (no emails unless they are the display name fallback; visitor phone/vendor email only behind their read permissions).
- Deep links never authorize — destination lists come from scoped APIs; unknown/forbidden `recordId` simply doesn't match.

## 13. Remaining limitations

- "Open record" = tab navigation + row highlight; there is no record detail page/panel in the app to open.
- `LIKE '%…%'` search can't use btree indexes; fine at current scale, consider `pg_trgm` later.
- Search groups run sequentially (12 round-trips worst case); acceptable, parallelising would multiply transaction pool pressure.
- Chart `timeZone` prop defaults to `Asia/Kolkata`; property/org timezone is not yet plumbed from the backend (no such field consumed) — the prop exists for when it is.

## 14. Unverified integrations

- Live browser click-through of deep links/highlights (typecheck + unit tests only).
- CI run on GitHub for this commit (local equivalents all green).
- ResponsiveTable at real device widths (structural audit only).

## 15. Outstanding blockers

- **RLS bypass**: app DB role is superuser in dev and CI. Search/tasks now filter explicitly, but any module relying solely on RLS is exposed in these environments. Recommend a dedicated non-superuser application role — requires infra/credential decision (approval needed).

## 16. Recommended next steps

1. Create non-superuser `facility360_app` DB role for the API; keep superuser only for migrations.
2. Add `pg_trgm` indexes on hot search columns if search latency becomes visible.
3. Introduce real record detail drawers/pages so deep links can open full records, not just highlight rows.
4. Plumb organisation/property timezone into chart `timeZone` props.
5. Run the new vitest suite in CI (already added) and do a staging click-through of search → record highlight.
