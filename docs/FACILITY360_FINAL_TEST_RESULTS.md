# FACILITY360 — FINAL TEST RESULTS

**Audit Date:** 2026-12-19  
**Branch:** `main` (`368f3d7a0197835c822a76ffcf48758c910a4ce7`)

## 1. Executed Test & Build Commands
| Command | Scope | Outcome |
|---|---|---|
| `pnpm typecheck` | 12 of 12 workspace projects | **PASSED** (exit code 0) |
| `pnpm --filter @facility360/web test` | 5 Vitest files (29 tests) | **PASSED** (29/29) |
| `pnpm --filter @facility360/web build` | Next.js 15 production build | **PASSED** (29/29 static pages) |
| `pnpm --filter @facility360/api build && pnpm --filter @facility360/realtime-gateway build && pnpm --filter @facility360/background-workers build` | NestJS API, Realtime Gateway, Workers | **PASSED** (exit code 0) |
| `pnpm --filter @facility360/database db:verify-rls` | PostgreSQL 17 as `facility360_app` (`NOSUPERUSER NOBYPASSRLS`) | **PASSED** (360 tables inspected, 358 RLS+FORCE protected, 12 functions checked) |
| `pnpm --filter @facility360/api test -- test/prompt14-finance.e2e-spec.ts ... test/prompt19-platform-saas-governance.e2e-spec.ts test/prompt05-database-security.e2e-spec.ts` | Phases 05 & 14–19 E2E suites | **PASSED** (7/7 suites, 13/13 tests) |
| `pnpm --filter @facility360/api test` (full 39-suite run prior to RLS fix) | All API Jest suites | **36 passed, 3 failed** (`prompt05-database-security` subsequently fixed & passed; `prompt07-occupancy-lifecycle.e2e-spec.ts` and `phaseA-hardening.e2e-spec.ts` failed — pre-existing) |
