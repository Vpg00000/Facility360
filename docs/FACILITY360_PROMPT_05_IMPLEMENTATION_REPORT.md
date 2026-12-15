# FACILITY360 — Master Prompt 05 Implementation Report
## Database Security, PostgreSQL Row Level Security (RLS), Multi-Tenant Data Isolation, Data Integrity & Database Hardening

**Product:** FACILITY360 | **Company:** Facility360 Technologies Private Limited  
**Target State:** PostgreSQL 17.12 + Prisma 6.19.3 executing live runtime & CI test suites under non-superuser, `NOBYPASSRLS` role `facility360_app`

---

## A. Executive Summary
Master Prompt 05 hardened PostgreSQL from an owner-bypassed local database (`facility360`) into a verified multi-tenant security boundary enforced on runtime connections (**`facility360_app`**). Across **126** domain tables, **124** now enforce `ENABLE + FORCE ROW LEVEL SECURITY` (**145** active policies), **6** cross-tenant referential integrity triggers prevent cross-tenant linking even under privileged writes, audit log tables reject `UPDATE`/`DELETE` at the PostgreSQL privilege layer, and all **25** API Jest test suites (**104/104** tests) pass directly under `facility360_app`.

## B. Architecture Gaps Identified & Fixed During Prompt 05
1. **Runtime Connection Used Superuser Owner (`facility360`):** `.env`, `.env.example`, `.github/workflows/ci.yml`, and `infra/ci-cd/ci.yml` previously ran API runtime & tests as `facility360` (`rolsuper = true`, `rolbypassrls = true`), silently neutering RLS. Runtime and CI tests now execute as **`facility360_app`** (`rolsuper = false`, `rolbypassrls = false`), leaving `facility360` strictly for `MIGRATION_DATABASE_URL` migrations and seeds.
2. **Unprotected Auth/Tenant/Catalogue Tables:** Added `ENABLE + FORCE ROW LEVEL SECURITY` to `account_action_tokens`, `mfa_challenges`, `user_sessions`, `user_devices`, `mfa_recovery_codes`, `password_history`, `consent_records`, `otp_challenges`, `login_audit_logs`, `organisations`, `role_permissions`, `organisation_registration_drafts`, `system_settings`, `permissions`, `subscription_plans`, `plan_features`, and `subscription_addons`.
3. **Unscoped `loginAuditLog.create()` Failures Exposed by `FORCE RLS`:** Testing under `facility360_app` revealed 4 call sites in `apps/api/src/modules/auth/auth.service.ts` (lines `521`, `537`, `558`, `702`) failing PostgreSQL `42501` because Prisma `INSERT ... RETURNING` checks `SELECT` policies. Hardened to use `withPlatform` (unknown user) and `withUser(user.id, ...)` (known user).
4. **Over-Broad `withPlatform` & Unscoped Service Calls:** Migrated MFA user operations (`auth.service.ts`), device registration (`mobile.service.ts`), realtime membership verification (`realtime.controller.ts`), workforce creation (`workforce.service.ts`), occupant creation (`occupants.service.ts`), and background worker PM/birthday sweeps (`services/background-workers/src/main.ts`) to `withUser` or strict per-tenant `withTenant`.
5. **Cross-Tenant FK Linking & Mutable Function `search_path`:** Added `SECURITY INVOKER` triggers with `SET search_path = pg_catalog, public` (`trg_f360_work_order_tenant`, `trg_f360_complaint_tenant`, `trg_f360_occupancy_tenant`, `trg_f360_purchase_order_tenant`, `trg_f360_invoice_tenant`, `trg_f360_role_assignment_tenant`) and locked `search_path` on `next_doc_number(UUID, TEXT)`.

## C. Database Role & Privilege Hardening (`packages/database/scripts/rls-role.sql`)
- `facility360_app` and `facility360_worker`: `NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`.
- `REVOKE CREATE ON SCHEMA public FROM PUBLIC, facility360_app, facility360_worker`.
- `REVOKE UPDATE, DELETE ON "audit_logs", "login_audit_logs", "organisation_lifecycle_events" FROM facility360_app, facility360_worker`.
- Automated CI guard added (`pnpm --filter @facility360/database db:verify-rls` -> `scripts/verify-rls-coverage.ts`).

## D. Files Created / Modified
- **Migration:** `packages/database/prisma/migrations/20261221000000_prompt05_database_security_rls_integrity/migration.sql` (25th migration, additive only).
- **Database Context & Scripts:** `packages/database/src/index.ts`, `packages/database/scripts/rls-role.sql`, `packages/database/scripts/verify-rls-coverage.ts`, `packages/database/package.json`.
- **API & Workers:** `apps/api/src/common/prisma.service.ts`, `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/mobile/mobile.service.ts`, `apps/api/src/modules/realtime/realtime.controller.ts`, `apps/api/src/modules/workforce/workforce.service.ts`, `apps/api/src/modules/occupants/occupants.service.ts`, `services/background-workers/src/main.ts`.
- **Config & CI:** `.env.example`, `.env` (runtime switched to `facility360_app` with `MIGRATION_DATABASE_URL` preserved), `.github/workflows/ci.yml`, `infra/ci-cd/ci.yml`.
- **Tests:** `apps/api/test/prompt05-database-security.e2e-spec.ts`, `apps/api/test/search-security.e2e-spec.ts`.
- **Documentation Suite:** All 10 Prompt 05 architecture, RLS, role, table inventory, integrity, platform access, migration, backup, test results, and report documents in `docs/`.

## E. Honest Verification Status & Residual Scope
- **Verified Live:** PostgreSQL 17.12 least-privilege runtime (`facility360_app`), `124/126` RLS+FORCE coverage, audit immutability, pool rollback safety, 6 cross-tenant triggers, `db:verify-rls`, `pnpm typecheck`, Web Vitest (`29/29`), all 4 production builds, full API Jest suite (**`25/25` suites, `104/104` tests**), `pg_dump` schema+RLS verification (`10,593` lines), and live dev API health + web login (`200`).
- **IaC / Infrastructure Prerequisites (Defined in Terraform/K8s, Not Provisioned Locally):** Multi-AZ RDS encrypted storage with AWS KMS, 35-day automated RDS PITR backups, Secrets Manager rotation, external RDS TLS (`sslmode=verify-full`), and managed PgBouncer pooling in production.
- **Future Scale Optimization Recommended:** Convert legacy `(tenant_id)::text` RLS predicates to a `STABLE` UUID helper function when tables grow beyond 100k+ rows so the planner avoids sequential filters on small-cardinality predicates without explicit SQL `WHERE tenant_id`.
- **Repository Hygiene:** Changes are cleanly scoped and unpushed; awaiting explicit user approval before commit/push or proceeding to Master Prompt 06.

## F. Prompt 05 Documentation Deliverables
1. [FACILITY360_DATABASE_SECURITY_ARCHITECTURE.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_DATABASE_SECURITY_ARCHITECTURE.md)
2. [FACILITY360_POSTGRESQL_RLS_IMPLEMENTATION.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_POSTGRESQL_RLS_IMPLEMENTATION.md)
3. [FACILITY360_DATABASE_ROLE_AND_PRIVILEGE_MATRIX.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_DATABASE_ROLE_AND_PRIVILEGE_MATRIX.md)
4. [FACILITY360_TENANT_TABLE_SECURITY_INVENTORY.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_TENANT_TABLE_SECURITY_INVENTORY.md)
5. [FACILITY360_TENANT_DATA_INTEGRITY.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_TENANT_DATA_INTEGRITY.md)
6. [FACILITY360_PLATFORM_DATABASE_ACCESS_MODEL.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_PLATFORM_DATABASE_ACCESS_MODEL.md)
7. [FACILITY360_DATABASE_MIGRATION_SECURITY.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_DATABASE_MIGRATION_SECURITY.md)
8. [FACILITY360_DATABASE_BACKUP_AND_RECOVERY.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_DATABASE_BACKUP_AND_RECOVERY.md)
9. [FACILITY360_DATABASE_SECURITY_TEST_RESULTS.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_DATABASE_SECURITY_TEST_RESULTS.md)
10. [FACILITY360_PROMPT_05_IMPLEMENTATION_REPORT.md](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_PROMPT_05_IMPLEMENTATION_REPORT.md)
