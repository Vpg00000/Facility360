# FACILITY360 — Database Migration Security & CI Verification

---

## 1. Migration vs Runtime Role Separation

| Workflow | Account | Environment Variable | Purpose |
|---|---|---|---|
| Schema evolution & Prisma Migrate | `facility360` (DB owner) | `MIGRATION_DATABASE_URL` | Applies DDL migrations, creates tables/triggers/policies, seeds initial data |
| Application Runtime (`apps/api`, `services/background-workers`) | `facility360_app` / `facility360_worker` | `DATABASE_URL` | Restricted DML execution only (`NOBYPASSRLS`, no DDL, no `CREATE` in `public`) |

Because `facility360_app` lacks schema `CREATE` permission and table ownership, even a SQL injection vulnerability or compromised runtime node process cannot `ALTER TABLE ... DISABLE ROW LEVEL SECURITY`, create shadow functions in `public`, or rewrite audit history.

---

## 2. Migration Integrity & History Discipline

- **25 Prisma Migrations Preserved Intact:** No historical migrations were edited, squashed, or deleted. Prompt 05 deployed cleanly as additive migration `packages/database/prisma/migrations/20261221000000_prompt05_database_security_rls_integrity/migration.sql`.
- **Automatic Default Privileges:** `packages/database/scripts/rls-role.sql` executes `ALTER DEFAULT PRIVILEGES FOR ROLE facility360 IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO facility360_app, facility360_worker;` so new tables created by future migrations receive baseline runtime grants without manual intervention, while automated CI checks enforce RLS completion before merging.

---

## 3. Automated CI Security Gate (`db:verify-rls`)

Implemented in `packages/database/scripts/verify-rls-coverage.ts` and registered as `"db:verify-rls"` in `packages/database/package.json`:

1. Connects using `DATABASE_URL` and fails immediately if the active PostgreSQL user has `rolsuper = true` or `rolbypassrls = true`.
2. Inspects every regular table in schema `public` (excluding `_prisma_migrations`), failing if ANY table outside the approved global identity allowlist (`users`, `user_profiles`) lacks `ENABLE ROW LEVEL SECURITY` (`relrowsecurity`) or `FORCE ROW LEVEL SECURITY` (`relforcerowsecurity`).
3. Inspects `pg_proc` in schema `public` and fails if any function lacks an explicit `search_path=` configuration.
4. Verifies via `information_schema.role_table_grants` that `facility360_app` holds NO `UPDATE` or `DELETE` privilege on `audit_logs`, `login_audit_logs`, or `organisation_lifecycle_events`.

Both `.github/workflows/ci.yml` and `infra/ci-cd/ci.yml` apply `rls-role.sql` using `facility360` after `db:migrate` + `db:seed`, and immediately run `pnpm --filter @facility360/database db:verify-rls` and `pnpm --filter @facility360/api test` as **`facility360_app`**.
