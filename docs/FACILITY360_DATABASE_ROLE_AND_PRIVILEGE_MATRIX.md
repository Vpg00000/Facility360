# FACILITY360 — Database Role and Privilege Matrix

**Verification Source:** Direct `pg_roles` and `information_schema.role_table_grants` queries on PostgreSQL 17.12 (`facility360`) and E2E privilege-denial probes in `apps/api/test/prompt05-database-security.e2e-spec.ts`.

---

## 1. PostgreSQL Role Architecture

| Role Name | `rolsuper` | `rolbypassrls` | `rolcreatedb` | `rolcreaterole` | `rolinherit` | `rolcanlogin` | Intended Usage | Env Variable |
|---|---|---|---|---|---|---|---|---|
| `facility360` | `true` | `true` | `true` | `true` | `true` | `true` | Database owner, Prisma migrations (`db:migrate`), seeds (`db:seed`), DDL maintenance | `MIGRATION_DATABASE_URL` |
| `facility360_app` | `false` | `false` | `false` | `false` | `false` | `true` | Live NestJS API (`apps/api`) & CI E2E verification | `DATABASE_URL` |
| `facility360_worker` | `false` | `false` | `false` | `false` | `false` | `true` | Background BullMQ workers (`services/background-workers`) | `WORKER_DATABASE_URL` (uses `facility360_app` when single runtime secret used in local dev) |

---

## 2. Schema, Table, Sequence & Function Privilege Matrix

| Object / Action | `facility360` (Owner / Migration) | `facility360_app` (Runtime API) | `facility360_worker` (Workers) | Enforced By |
|---|---|---|---|---|
| `CREATE` on schema `public` | Allowed | **DENIED (`42501`)** | **DENIED (`42501`)** | `REVOKE CREATE ON SCHEMA public FROM PUBLIC, facility360_app, facility360_worker` |
| `ALTER TABLE ... DISABLE RLS` | Allowed (owner only) | **DENIED (`42501`)** | **DENIED (`42501`)** | Non-owner cannot alter table DDL |
| Operational tables (`properties`, `work_orders`, etc.) | Owner (`ALL`) | `SELECT, INSERT, UPDATE, DELETE` (gated by `FORCE RLS`) | `SELECT, INSERT, UPDATE, DELETE` (gated by `FORCE RLS`) | `packages/database/scripts/rls-role.sql` + `FORCE ROW LEVEL SECURITY` |
| `audit_logs` | Owner (`ALL`) | `SELECT, INSERT` ONLY (`UPDATE`/`DELETE` **DENIED `42501`**) | `SELECT, INSERT` ONLY (`UPDATE`/`DELETE` **DENIED `42501`**) | `REVOKE UPDATE, DELETE ON audit_logs` |
| `login_audit_logs` | Owner (`ALL`) | `SELECT, INSERT` ONLY (`UPDATE`/`DELETE` **DENIED `42501`**) | `SELECT, INSERT` ONLY (`UPDATE`/`DELETE` **DENIED `42501`**) | `REVOKE UPDATE, DELETE ON login_audit_logs` |
| `organisation_lifecycle_events` | Owner (`ALL`) | `SELECT, INSERT` ONLY (`UPDATE`/`DELETE` **DENIED `42501`**) | `SELECT, INSERT` ONLY (`UPDATE`/`DELETE` **DENIED `42501`**) | `REVOKE UPDATE, DELETE ON organisation_lifecycle_events` |
| Future tables created by migrations (`ALTER DEFAULT PRIVILEGES`) | Owner (`ALL`) | Automatically granted `SELECT, INSERT, UPDATE, DELETE` by `facility360` default ACLs | Automatically granted `SELECT, INSERT, UPDATE, DELETE` by `facility360` default ACLs | `ALTER DEFAULT PRIVILEGES FOR ROLE facility360 IN SCHEMA public` |
| Public sequences (`USAGE, SELECT, UPDATE`) | Owner (`ALL`) | Allowed | Allowed | `GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES` |
| Public functions (`next_doc_number`, trigger functions) | `EXECUTE` | `EXECUTE` (caller-privilege `SECURITY INVOKER`, pinned `search_path = pg_catalog, public`) | `EXECUTE` (caller-privilege `SECURITY INVOKER`, pinned `search_path = pg_catalog, public`) | `ALTER FUNCTION ... SET search_path = pg_catalog, public` |

---

## 3. Environment Separation & Credential Policy

- **Local Development (`.env` / `.env.example`):**
  - `DATABASE_URL` points to `facility360_app` (`facility360_app@localhost:5432/facility360`).
  - `MIGRATION_DATABASE_URL` points to `facility360` (`facility360@localhost:5432/facility360`) strictly for `pnpm --filter @facility360/database db:migrate` and `db:seed`.
- **CI Pipelines (`.github/workflows/ci.yml` & `infra/ci-cd/ci.yml`):**
  - Migrations, seeding, and `scripts/rls-role.sql` execute under `facility360`.
  - Immediately afterward, `pnpm --filter @facility360/database db:verify-rls` and `pnpm --filter @facility360/api test` run under `facility360_app`.
- **Production Secrets Rule:** Dev placeholder passwords in `.env.example`, `rls-role.sql`, and CI YAML apply strictly to local/ephemeral Postgres containers. Production environments must supply unique credentials via AWS Secrets Manager (`infra/cloud/terraform/main.tf`) and enforce TLS (`sslmode=require` or `verify-full`).
