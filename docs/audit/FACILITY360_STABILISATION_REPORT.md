# FACILITY360 — Post-Phase-21 Stabilisation & Verification Report

**Date:** 2026-12-19  
**Branch:** `main`  
**Starting Commit SHA:** `9d4ba2681d51dbc61240d7e41184d5427e9b19b6` (uncommitted local stabilisation edits present; not committed or pushed)  
**Company:** Facility360 Technologies Private Limited  
**Product:** FACILITY360 (*One Platform. Every Property. Complete Facility Management.*)  
**First Operational Customer Tenant:** Universal Venguard Group (UVG)

---

## A. Stabilisation Implementation Report

- **Files Inspected:**
  - `.github/workflows/ci.yml`
  - `apps/web/app/layout.tsx`, `apps/web/lib/session.tsx`, `apps/web/components/Toast.tsx`, `apps/web/components/ui.tsx`, `apps/web/app/property-admin/page.tsx`, `apps/web/app/workforce/page.tsx`, `apps/web/components/IntelligenceWorkspace.tsx`
  - `apps/api/test/prompt07-occupancy-lifecycle.e2e-spec.ts`, `apps/api/test/phaseA-hardening.e2e-spec.ts`
  - `packages/database/prisma/schema.prisma`, `packages/database/scripts/verify-rls-coverage.ts`, `packages/database/scripts/rls-role.sql`
  - `docs/FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md`, `07`, `09`, `docs/FACILITY360_MASTER_DOCUMENTATION_AND_RELEASE_RISK_REGISTER.md`, `docs/audit/FACILITY360_TEST_EVIDENCE_RECONCILIATION.md`
- **Files Modified / Added:**
  - `.github/workflows/ci.yml` — Fixed S3Mock readiness health check (`curl` → `wget -qO- http://localhost:9090/ >/dev/null || exit 1`).
  - `apps/api/test/prompt07-occupancy-lifecycle.e2e-spec.ts` — Fixed test isolation (`ownerships: { none: { isCurrent: true } }` + fallback isolated unit creation on `floorId` with `unitNumber: "P07-<runId>"`).
  - `apps/api/test/phaseA-hardening.e2e-spec.ts` — Fixed test isolation (selects an `ACTIVE` amenity and uses a far-future `dayOffset = 400 + random(300)` to avoid prior-run slot collisions).
  - `apps/web/components/ui.test.ts` — Added 4 Vitest unit tests covering `ResponsiveTable` (valid array, empty array, non-array paginated fallback) and `PageLoader` deterministic SSR output.
  - `docs/FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md`, `07`, `09` — Added dated reconciliation/supersession notices while preserving historical content.
  - `docs/FACILITY360_MASTER_DOCUMENTATION_AND_RELEASE_RISK_REGISTER.md`, `docs/audit/FACILITY360_TEST_EVIDENCE_RECONCILIATION.md`, and this report (`docs/audit/FACILITY360_STABILISATION_REPORT.md`).
- **Deliberately Left Unresolved (Requires Separate Architectural/Deployment Decision):**
  - Historical migration sequence (`20261214224919_department_head` failing on empty-DB `prisma migrate deploy` with `relation "mfa_recovery_codes" does not exist`) — left untouched per strict no-history-rewrite rule; requires forward-only consolidation/baseline decision before staging/CI fresh DB bootstrap.
  - External provider credentials (`CFG-001`–`CFG-004`), cloud Terraform provisioning, Playwright browser E2E suite, and mobile EAS/simulator builds.

---

## B. Hydration Investigation Report

- **Affected Route:** `http://localhost:3000/property-admin` (`PropertyAdminPage` → `PageLoader` `"Loading Property Operations…"`), plus `/workforce` and `/`.
- **Exact Components Investigated:** `RootLayout` (`apps/web/app/layout.tsx`), `SessionProvider` (`apps/web/lib/session.tsx`), `ToastProvider` (`apps/web/components/Toast.tsx`), `PageLoader` (`apps/web/components/ui.tsx`), `PropertyAdminPage` (`apps/web/app/property-admin/page.tsx`).
- **Browser Extension Injection Confirmed:** **YES.** The user's trace contained `bis_skin_checked="1"`, `bis_register="..."`, and `__processed_<UUID>__="true"` on `<body>` and every `<div>` (including Next.js's internal metadata boundary `<div hidden={true}>`), which are injected by a Bitdefender / privacy browser extension prior to React hydration.
- **Application-Generated Mismatch Confirmed:** **NO.** All `localStorage` reads in `SessionProvider` run inside `useEffect`, `loading` initializes to `true` deterministically on server and client, and `PageLoader` renders identical static markup (`ui.test.ts` verified).
- **Clean-Browser Test Results (Built-in Chromium, zero extensions, Next.js dev server on `:3000`):**
  - Visited `http://localhost:3000/property-admin`, `http://localhost:3000/`, and `http://localhost:3000/workforce`, plus browser refreshes.
  - **0** hydration warnings (`"A tree hydrated..."`), **0** `[bis_skin_checked]` elements in DOM, **0** Next.js error overlays, **0** `console.error` entries.
  - Only expected `net::ERR_CONNECTION_REFUSED` network requests to `http://localhost:4000/api/v1/*` (API server intentionally not started for isolated frontend hydration check); unauthenticated routes redirected cleanly to `/login`.
- **Changes Made:** None to `layout.tsx` or `PageLoader` (no global `suppressHydrationWarning` shortcut applied). Added deterministic SSR unit test in `apps/web/components/ui.test.ts`.

---

## C. CI Remediation Report

- **S3Mock Root Cause:** `.github/workflows/ci.yml` configured `adobe/s3mock:5.2.3` with `--health-cmd "curl -fsS http://localhost:9090/favicon.ico"`. Inspection inside the local `facility360-s3mock` container confirmed **`curl` is not installed** (`command -v curl` → `NO_CURL`), causing the container health check to fail every retry and abort the CI job before checkout/build/tests.
- **Verified Supported Readiness Check:** `wget` is present at `/usr/bin/wget` inside the container, and `wget -qO- http://localhost:9090/` returns **HTTP 200** with S3 XML (`<ListAllMyBucketsResult>`).
- **Workflow Change:** Updated `.github/workflows/ci.yml` line 37 to `--health-cmd "wget -qO- http://localhost:9090/ >/dev/null || exit 1"`.
- **Workflow Execution Result:** **NOT YET EXECUTED ON GITHUB ACTIONS** (changes are local and uncommitted per no-commit/no-push rule). Local equivalent steps executed with results below.

---

## D. Database and Security Verification Report

- **Schema & RLS Verification (`db:verify-rls` as `facility360_app` on PostgreSQL 17.12):** **PASSED** — **360** tables inspected, **358** protected with `ENABLE` + `FORCE ROW LEVEL SECURITY` and policies, **12** functions checked, `facility360_app` & `facility360_worker` confirmed `NOSUPERUSER NOBYPASSRLS`, audit tables immutable (`REVOKE UPDATE, DELETE`).
- **Policy Semantic Inspection (`pg_policies`):** **385** policies inspected across `public`. **13** `SELECT` policies (`ref_read_policy`) intentionally use `qual = 'true'` on global read-only reference tables (`permissions`, `subscription_plans`, `plan_features`, `subscription_addons`, etc.) while write/delete policies require `app.rls_bypass = 'true'`. **18** `SELECT`/`DELETE` policies have `with_check IS NULL` (expected in PostgreSQL since `WITH CHECK` applies to `INSERT`/`UPDATE`). Tenant-scoped policies enforce `tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')`.
- **Exception Tables Explained:**
  1. `users`: Global identity anchor (a single user may belong to multiple organisations via `organisation_members`).
  2. `_TicketAgentMessages`: Prisma implicit many-to-many join table between `Ticket` and `TicketMessage` (both parent tables are tenant-RLS-protected).
  *(Note: `user_profiles`, the 3rd entry in `INTENTIONALLY_GLOBAL_OR_USER_SCOPED_TABLES`, already has `ENABLE ROW LEVEL SECURITY`.)*
- **Tenant Isolation Negative Tests (`prompt05-database-security.e2e-spec.ts` + `prompt08`):** **PASSED** — Verified `facility360_app` cannot create objects in `public`, cannot alter `properties`, cannot `UPDATE`/`DELETE` audit tables, cannot `INSERT` cross-tenant rows into `properties` or `role_permissions` (RLS `42501`), and cross-tenant FK triggers block `visitor_passes`, `work_orders`, `complaints`, `purchase_orders`, and `user_role_assignments` (`23503`).
- **Clean Empty-DB Migration Replay (`prisma migrate deploy` on fresh `facility360_replay_test`):** **FAILED** at migration #10 (`20261214224919_department_head`) with `P3018` / `42P01: relation "mfa_recovery_codes" does not exist`. **Critical blocker** for fresh CI/staging database initialization.

---

## E. Updated Master Readiness & Verification Matrix

| Check | Outcome | Evidence |
|---|---|---|
| `pnpm --filter @facility360/database exec prisma validate` | **PASSED** | Schema valid |
| `pnpm --filter @facility360/database db:verify-rls` (`facility360_app`) | **PASSED** | 358/360 RLS+FORCE, 12 functions |
| Clean Empty-DB `prisma migrate deploy` | **FAILED** | `20261214224919_department_head` (`42P01: mfa_recovery_codes`) |
| `pnpm typecheck` (12/12 workspace projects, incl. `apps/mobile`) | **PASSED** | Exit code 0 |
| `pnpm lint` | **FAILED** | `apps/web` `next lint` prompts interactively (ESLint config missing) |
| `pnpm --filter @facility360/api exec jest --runInBand --forceExit` | **PASSED** | **39/39 suites, 136/136 tests** |
| `pnpm --filter @facility360/web test` (Vitest) | **PASSED** | **6/6 files, 33/33 tests** |
| `pnpm --filter @facility360/api build` | **PASSED** | NestJS build clean |
| `pnpm --filter @facility360/realtime-gateway build` | **PASSED** | TypeScript build clean |
| `pnpm --filter @facility360/background-workers build` | **PASSED** | TypeScript build clean |
| `NODE_ENV=production pnpm --filter @facility360/web build` | **PASSED** | 29/29 static pages built |
| Clean-Browser Hydration Check (`/property-admin`, `/workforce`, `/`) | **PASSED** | 0 hydration errors, 0 `bis_skin_checked` |
| GitHub Actions CI Run (post-`ci.yml` fix) | **NOT RUN** | Requires commit & push |
| Mobile EAS / Simulator / Device Build | **NOT RUN** | Typecheck only |
| Staging Infra / Backup Restore / Load Test | **NOT RUN** | Terraform/K8s unapplied; `CONFIGURATION REQUIRED` |

See also [`docs/FACILITY360_MASTER_CAPABILITY_AND_READINESS_MATRIX.md`](../FACILITY360_MASTER_CAPABILITY_AND_READINESS_MATRIX.md) for all 21 phases.

---

## F. Final Release Recommendation

**CONDITIONALLY READY FOR CONTROLLED TESTING**

**Justification:**
- All **39/39** API test suites (**136/136** tests), **6/6** Web Vitest suites (**33/33** tests), **12/12** workspace typechecks, all **4** production builds, `db:verify-rls` (**358/360** RLS+FORCE), and clean-browser hydration verification passed.
- However, the product is **NOT** ready for Staging or Production approval until:
  1. Clean empty-DB `prisma migrate deploy` replay (`20261214224919_department_head` / migration ordering) is fixed so fresh CI and staging databases can initialize cleanly.
  2. The updated `.github/workflows/ci.yml` passes end-to-end on GitHub Actions.
  3. Staging cloud infrastructure, external provider credentials (`CONFIGURATION REQUIRED`), Playwright E2E, mobile builds, and PostgreSQL/S3 backup restore drills are completed and verified.
