# FACILITY360 — Database Security Architecture

**Product:** FACILITY360 (`One Platform. Every Property. Complete Facility Management.`)  
**Company:** Facility360 Technologies Private Limited  
**Engine:** PostgreSQL 17.12 (`pg 17` Docker local / RDS Multi-AZ in Terraform IaC) + Prisma ORM (`6.19.3`)

---

## 1. Multi-Layered Defense-in-Depth Boundary Model

FACILITY360 separates identity, application authorization, and relational database isolation into independent layers so no single bug can cause cross-tenant exposure:

1. **Identity & Authentication Layer (Prompt 03):** Authenticates callers via short-lived JWT + revocable `UserSession` (`sid`), MFA, and account status enforcement (`ACTIVE` vs `INVITED`/`SUSPENDED`/`LOCKED`/`DISABLED`).
2. **Application Authorization & Access Scope Layer (Prompt 04):** Enforces RBAC + ABAC permission checks, `AccessScope` intersection (`ORG`, `PROPERTY`, `DEPARTMENT`, `UNIT`), delegation validity, and approval limits before executing business logic.
3. **Database Least-Privilege Role Boundary (Prompt 05):** Runtime API services connect as **`facility360_app`** (`rolsuper = false`, `rolbypassrls = false`, `rolcreatedb = false`, `rolcreaterole = false`, `rolinherit = false`), NOT as schema owner `facility360`.
4. **PostgreSQL Row Level Security (`ENABLE + FORCE ROW LEVEL SECURITY`) (Prompt 05):** Covers **124 of 126** public tables (`relrowsecurity = true` and `relforcerowsecurity = true`), using transaction-local session GUCs (`app.current_tenant_id`, `app.current_user_id`, `app.rls_bypass`) via `SET LOCAL`.
5. **Database Structural Integrity & Immutability (Prompt 05):**
   - `SECURITY INVOKER` cross-tenant referential integrity triggers prevent linking entities from Tenant A to Tenant B even during privileged writes.
   - `REVOKE UPDATE, DELETE` on `audit_logs`, `login_audit_logs`, and `organisation_lifecycle_events` enforces append-only audit immutability at the PostgreSQL privilege layer.
   - Pinned `SET search_path = pg_catalog, public` on all public PL/pgSQL functions prevents object-shadowing attacks.

---

## 2. Canonical Session Context Mechanism

All database access inside `packages/database/src/index.ts` and `apps/api/src/common/prisma.service.ts` uses **Prisma interactive transactions (`$transaction`) with transaction-local `set_config(..., is_local => true)`**:

| Helper Function | GUCs Set (`SET LOCAL`) | Intended Scope |
|---|---|---|
| `withTenantContext(tenantId, fn, userId?)` | `app.current_tenant_id = <uuid>`, `app.rls_bypass = 'false'`, `app.current_user_id = <uuid or ''>` | Standard multi-tenant API & worker requests |
| `withUserContext(userId, fn)` | `app.current_user_id = <uuid>`, `app.current_tenant_id = ''`, `app.rls_bypass = 'false'` | User-scoped sessions, MFA recovery codes, device tokens, consent |
| `withPlatformContext(fn)` | `app.rls_bypass = 'true'`, `app.current_tenant_id = ''`, `app.current_user_id = ''` | Platform admin lifecycle actions, cross-tenant lookup before tenant binding |

Because `is_local = true` binds GUCs strictly to the enclosing PostgreSQL transaction block, connection pool reuse (PgBouncer / Prisma pool) never leaks `app.current_tenant_id`, `app.current_user_id`, or `app.rls_bypass = 'true'` across commits or aborted rollbacks.

---

## 3. Fail-Closed Guarantees

- Calling `prisma.client.<tenantTable>` without an enclosing transaction fails closed: `NULLIF(current_setting('app.current_tenant_id', true), '')` returns `NULL`, so `SELECT` returns `0` rows and `INSERT`/`UPDATE`/`DELETE` fails with PostgreSQL `42501`.
- Passing malformed UUID strings in `app.current_tenant_id` does not throw UUID cast crashes because predicates compare `tenant_id::text = NULLIF(...)`, safely returning `0` rows.
- Platform-internal tables (`organisation_registration_drafts`, `system_settings`) have strict `platform_only_policy` (`app.rls_bypass = 'true'`), remaining invisible to all tenant sessions.

---

## 4. What RLS Does NOT Replace

PostgreSQL RLS is an **infrastructure isolation boundary** (tenant, user, and platform-table containment). It does **not** decide whether an authenticated user inside Tenant A holds `FINANCE_APPROVE` vs `COMPLAINT_READ` or is restricted to Property 1 instead of Property 2. That remains the responsibility of Prompt 04's RBAC/ABAC/Scope engine. Both layers operate together.
