# FACILITY360 — Database Security Test Results & Live Verification Evidence

**Runtime Connection Identity During All Tests:** `facility360_app` (`rolsuper = false`, `rolbypassrls = false`, `rolcreatedb = false`, `rolcreaterole = false`) on `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1)`.

---

## 1. Test Execution Summary (Post-Final-Edit)

| Check / Suite | Command | Role Used | Outcome |
|---|---|---|---|
| Automated RLS Coverage & Role Guard | `pnpm --filter @facility360/database db:verify-rls` | `facility360_app` | **PASS** — `126` tables inspected, `124` RLS+FORCE protected, `6` functions checked |
| Workspace Typecheck (`12/13` packages) | `pnpm typecheck` | Build / `tsc` | **PASS** — 0 TypeScript errors |
| Web Unit Tests (Vitest) | `pnpm --filter @facility360/web test` | `vitest` | **PASS** — `5` files, `29/29` tests passed |
| Production Service Builds | `api`, `web` (`NODE_ENV=production`), `realtime-gateway`, `background-workers` | Build | **PASS** — All `4` services built with exit code `0` (`20/20` Next.js static pages) |
| Full API Jest E2E & Unit Suite | `pnpm --filter @facility360/api exec jest --runInBand --forceExit` | `facility360_app` | **PASS** — **`25/25` suites passed, `104/104` tests passed** |
| Prompt 05 Dedicated Security Suite | Included in above (`test/prompt05-database-security.e2e-spec.ts`) | `facility360_app` | **PASS** — **`7/7` security assertions passed** |
| Live Dev Stack Runtime Probe | `GET http://localhost:4000/api/v1/health` & `GET http://localhost:3000/login` | `facility360_app` | **PASS** — HTTP `200`, `"database":"connected"` |
| Logical Backup Preservation Check | `pg_dump -U facility360 -d facility360 --schema-only --no-owner` | `facility360` | **PASS** — `10,593` lines, `124` ENABLE RLS, `124` FORCE RLS, `145` CREATE POLICY, `6` CREATE TRIGGER |

---

## 2. Detailed Prompt 05 Database Security Probes (`test/prompt05-database-security.e2e-spec.ts`)

1. **Least-Privilege Role & Tamper Prevention:** Verified `current_user === 'facility360_app'`, `rolsuper = false`, `rolbypassrls = false`. Attempted `CREATE TABLE public.rogue_probe_*` -> rejected (`42501: permission denied for schema public`). Attempted `ALTER TABLE public.properties DISABLE ROW LEVEL SECURITY` -> rejected (`42501: must be owner of table properties`). Attempted `UPDATE` / `DELETE` on `audit_logs`, `login_audit_logs`, `organisation_lifecycle_events` inside `withPlatform` -> rejected (`42501: permission denied for table ...`).
2. **Fail-Closed Empty & Malformed Context:** Direct `prisma.client.count()` on `property`, `organisation`, `accessScope`, `userSession`, `accountActionToken` all returned `0`. Malformed GUC `'not-a-valid-uuid'` returned `0` without SQL cast failure. Empty `withTenantContext("")` `INSERT` failed with PostgreSQL `42501`. Tenant query on `organisation_registration_drafts` returned `0` rows.
3. **Cross-Tenant RLS Enforcement:** Tenant B received `0` rows reading Tenant A `properties`, `organisations`, `roles`; `updateMany` on Tenant A `organisation` affected `0` rows; `INSERT` into Tenant A `properties` and `role_permissions` (referencing Tenant A custom role) failed with PostgreSQL `42501`.
4. **User Context Isolation (`withUserContext`):** User A read own `userSession` and pre-tenant `accountActionToken`; User B received `0` rows and `updateMany` affected `0` rows.
5. **Connection Pool & Rollback Safety:** Executed committed Tenant A read, followed by aborted throwing Tenant A transaction (`rollback`), followed by raw pool read verifying `app.current_tenant_id = NULL`, `app.current_user_id = NULL`, `app.rls_bypass != 'true'`, followed by Tenant B read returning strictly Tenant B records.
6. **Cross-Tenant Integrity Triggers (`SQLSTATE 23503`) Under `withPlatform`:** Verified all 5 trigger paths reject mismatched `tenant_id` FKs with SQLSTATE `23503`:
   - `work_orders` -> foreign `property_id`
   - `work_orders` -> foreign `asset_id`
   - `complaints` -> foreign `unit_id`
   - `purchase_orders` -> foreign `vendor_id`
   - `user_role_assignments` -> foreign custom `role_id`
7. **Live `EXPLAIN (ANALYZE, BUFFERS)` Performance Plans under `facility360_app`:**
   - `work_orders` (`status = 'OPEN'`): Planning `0.078 ms`, Execution **`0.026 ms`**
   - `properties` (`ORDER BY created_at DESC`): Planning `0.098 ms`, Execution **`0.035 ms`**
   - `user_role_assignments` (`is_active = true`): Planning `0.072 ms`, Execution **`0.018 ms`**
