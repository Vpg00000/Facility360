# FACILITY360 — Test Evidence Reconciliation

**Audit Date:** 2026-12-19  
**Branch:** `main` (`63d86128adec60ad075a278bced34d755f633a8b`)  
**Reconciles:** `FACILITY360_FINAL_TEST_RESULTS.md`, `FACILITY360_FINAL_END_TO_END_TEST_PLAN.md`, `FACILITY360_FINAL_IMPLEMENTATION_AND_PRODUCTION_READINESS_REPORT.md`, `FACILITY360_PROMPT_21_IMPLEMENTATION_REPORT.md`, and `.github/workflows/ci.yml`.

---

## 1. Repository Test Asset Inventory (Actual Files on Disk)

| Workspace | Test Runner | Test Files on Disk | Total Test Cases (`it`/`test`) | Status Distinction |
|---|---|---|---|---|
| `apps/api/test/` | Jest (`--runInBand --forceExit`) | **39** suites (5 unit `.spec.ts`, 34 `.e2e-spec.ts`) | **136** | **Executed & Passed (39/39 suites, 136/136 tests)** on 2026-12-19 |
| `apps/web/` | Vitest (`vitest run`) | **6** test files | **33** | **Executed & Passed (6/6 files, 33/33 tests)** on 2026-12-19 |
| `apps/mobile/` | None configured | **0** | **0** | `tsc --noEmit` only; no automated tests or EAS/simulator run |
| `services/background-workers/` | None configured | **0** | **0** | Build & typecheck only; no automated worker test suite |
| `services/realtime-gateway/` | None configured | **0** | **0** | Build & typecheck only; no automated WebSocket test suite |
| Browser E2E (Playwright) | None configured | **0** | **0** | **NOT IMPLEMENTED / NOT EXECUTED** |

---

## 2. Reconciled Build & Verification Matrix

| Check | Scope | Recorded / Observed Outcome | Evidence Source |
|---|---|---|---|
| `pnpm typecheck` | 12/12 workspace packages | **PASSED** (reported at `368f3d7`; `@facility360/web` re-verified `tsc --noEmit` on 2026-12-19) | `FACILITY360_FINAL_TEST_RESULTS.md` + local run |
| `pnpm --filter @facility360/web test` | 5 files / 29 Vitest tests | **PASSED (29/29)** (re-verified on 2026-12-19) | Local Vitest run |
| `pnpm --filter @facility360/web build` | Next.js 15 production build | **PASSED (29/29 static pages)** (re-verified on 2026-12-19) | Local Next.js build |
| `pnpm --filter @facility360/api build` | NestJS API production build | **PASSED** (reported at `368f3d7`) | `FACILITY360_FINAL_TEST_RESULTS.md` |
| `pnpm --filter @facility360/realtime-gateway build` | Socket.IO gateway build | **PASSED** (reported at `368f3d7`) | `FACILITY360_FINAL_TEST_RESULTS.md` |
| `pnpm --filter @facility360/background-workers build` | BullMQ worker build | **PASSED** (reported at `368f3d7`) | `FACILITY360_FINAL_TEST_RESULTS.md` |
| `pnpm --filter @facility360/mobile typecheck` | Expo React Native TS check | **PASSED** (`tsc --noEmit` only; no native build) | `FACILITY360_FINAL_IMPLEMENTATION_AND_PRODUCTION_READINESS_REPORT.md` |
| `pnpm --filter @facility360/database db:verify-rls` | PostgreSQL 17 as `facility360_app` | **PASSED (360 tables inspected, 358 RLS+FORCE, 12 functions)** | `FACILITY360_FINAL_TEST_RESULTS.md` + `verify-rls-coverage.ts` |
| Targeted Phase 05 & 14–19 API E2E | 7 suites (`prompt05`, `prompt14`–`prompt19`) | **PASSED (7/7 suites, 13/13 tests)** | `FACILITY360_FINAL_TEST_RESULTS.md` |
| Full API Jest Suite (`pnpm --filter @facility360/api test`) | All 39 API suites | **36 passed, 3 failed** prior to `prompt05` fix; **`prompt07-occupancy-lifecycle.e2e-spec.ts` and `phaseA-hardening.e2e-spec.ts` remain FAILING** | `FACILITY360_FINAL_TEST_RESULTS.md` |
| Clean Empty-DB Migration Replay | `prisma migrate deploy` on empty DB | **UNVERIFIED on latest 42 migrations** (synthetic `20261220`–`20261228` sort after `20261219*`) | [Chronology Audit](./FACILITY360_CHRONOLOGY_AND_MIGRATION_AUDIT.md) |
| Browser E2E / Visual QA | Playwright / live browser flows | **NOT EXECUTED** | `FACILITY360_PROMPT_20_IMPLEMENTATION_REPORT.md` |
| Physical Device / Simulator | iOS / Android Expo builds | **NOT EXECUTED** | `FACILITY360_FINAL_IMPLEMENTATION_AND_PRODUCTION_READINESS_REPORT.md` |
| Staging Load & Backup Restore | Staging PostgreSQL/S3 restore drill | **NOT EXECUTED** | `FACILITY360_FINAL_IMPLEMENTATION_AND_PRODUCTION_READINESS_REPORT.md` |

---

## 3. GitHub Actions CI Failure Analysis (`63d86128adec60ad075a278bced34d755f633a8b`)

- **Workflow File:** `.github/workflows/ci.yml`
- **Observed Failure:** The CI job failed during **service container initialization** for `s3mock` (`image: adobe/s3mock:5.2.3`) before any checkout, build, or API test step executed.
- **Root Cause Evidenced in `.github/workflows/ci.yml` (lines 30–40):**
  ```yaml
  s3mock:
    image: adobe/s3mock:5.2.3
    ports:
      - 9090:9090
    options: >-
      --health-cmd "curl -fsS http://localhost:9090/favicon.ico"
      --health-interval 10s
      --health-timeout 5s
      --health-retries 10
  ```
  `adobe/s3mock:5.2.3` failed its container health check (`curl -fsS http://localhost:9090/favicon.ico` did not return HTTP 200 / `curl` unavailable or `/favicon.ico` absent).
- **Impact:** Application builds, `db:verify-rls`, Web tests, and API tests were **skipped** by GitHub Actions because the job aborted at container startup. This does **not** mean the application build failed, nor can CI be reported as **GREEN** until a fresh run passes end-to-end.
- **Proposed Engineering Fix (Not Applied Here — Documentation-Only Task):**
  - Replace the S3Mock health check with an endpoint/port check supported by the image (e.g., `wget`/`curl` against `/` or `/actuator/health` or a container-compatible readiness probe, or wait-for-port in a workflow step) and re-run CI on `main`.
