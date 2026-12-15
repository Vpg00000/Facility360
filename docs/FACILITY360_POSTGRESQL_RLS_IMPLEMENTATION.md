# FACILITY360 — PostgreSQL Row Level Security (RLS) Implementation

**PostgreSQL Engine Verified:** PostgreSQL 17.12 (`Debian 17.12-1.pgdg13+1` on `aarch64`)  
**Total Public Tables (excluding `_prisma_migrations`):** 126  
**RLS + FORCE RLS Protected Tables:** 124 (98.4% of domain schema; only `users` and `user_profiles` remain intentionally global for multi-org identity lookup)  
**Active Policies Verified in Schema Dump (`pg_dump`):** 145 `CREATE POLICY` statements

---

## 1. Policy Categories & Predicates

### 1.1 Standard Tenant Isolation (`tenant_isolation_policy` — 104 tables)
Applied to operational, billing, asset, workforce, community, procurement, inventory, and compliance tables carrying `tenant_id`:
```sql
USING (
  current_setting('app.rls_bypass', true) = 'true'
  OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
)
WITH CHECK (
  current_setting('app.rls_bypass', true) = 'true'
  OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
)
```

### 1.2 Mixed System + Tenant Catalogue (`roles`, `role_permissions`, `user_role_assignments`)
- **`roles` (`roles_tenant_policy`):** System template roles (`tenant_id IS NULL`) are readable across tenants; custom roles (`tenant_id IS NOT NULL`) are strictly isolated per tenant.
- **`role_permissions` (`role_permissions_select/write/update/delete_policy`):** Enforced via `EXISTS (SELECT 1 FROM roles r WHERE r.id = role_id ...)`: tenants may read permissions attached to global system roles OR their own custom roles, and may ONLY mutate grants on roles belonging to their own `tenant_id`.
- **`user_role_assignments` (`role_assignments_tenant_policy`):** Tenant roles isolated by `tenant_id`; platform assignments (`tenant_id IS NULL`) accessible only via `withPlatformContext`.

### 1.3 Organisation Root Boundary (`organisations`)
- **`org_select_policy` & `org_update_policy`:** A tenant context can read/update ONLY its own `organisations.id = NULLIF(current_setting('app.current_tenant_id', true), '')`.
- **`org_insert_delete_policy` & `org_delete_policy`:** Organisation creation and hard deletion require `app.rls_bypass = 'true'` (platform onboarding/lifecycle only).

### 1.4 Personal Identity, Auth & Privacy Tables (`user_sessions`, `user_devices`, `mfa_recovery_codes`, `password_history`, `consent_records`, `otp_challenges`, `account_action_tokens`, `mfa_challenges`, `login_audit_logs`)
- **Pure user tables (`user_sessions`, `user_devices`, `mfa_recovery_codes`, `password_history`, `consent_records`):** Protected by `user_isolation_policy` (`user_id::text = NULLIF(current_setting('app.current_user_id', true), '')` OR `withPlatformContext`).
- **Dual user/tenant auth tokens (`account_action_tokens`, `mfa_challenges`):** `tenant_or_user_isolation_policy` isolates tenant-scoped invites by `tenant_id` and pre-tenant self-service tokens (`tenant_id IS NULL`) by `user_id`.
- **Login forensics (`login_audit_logs`):** `login_audit_insert_policy` permits `INSERT WITH CHECK (true)`, while `SELECT` restricts rows to `withUser(user.id)` or `withPlatform`, and `UPDATE`/`DELETE` require platform bypass AND are additionally revoked from `facility360_app` / `facility360_worker`.

### 1.5 Strict Platform-Only Tables (`organisation_registration_drafts`, `system_settings`)
- Protected by `platform_only_policy` (`current_setting('app.rls_bypass', true) = 'true'`), ensuring zero tenant visibility or mutation capability.

### 1.6 Read-Only Global Reference Catalogues (`permissions`, `subscription_plans`, `plan_features`, `subscription_addons`)
- Protected by `ref_read_policy` (`FOR SELECT USING (true)`) with `INSERT`/`UPDATE`/`DELETE` restricted strictly to `withPlatformContext`.

---

## 2. Application Write Enforcement Verification (Fix Applied During Runtime Audit)

When switching the API test suite from `facility360` to `facility360_app`, Prisma's `INSERT ... RETURNING` on `loginAuditLog.create()` inside `apps/api/src/modules/auth/auth.service.ts` immediately caught 4 call sites running outside `withUser`/`withPlatform`. Because PostgreSQL checks `SELECT` policies for `RETURNING` projections, lines 521, 537, 558, and 702 were hardened to execute inside `this.prisma.withPlatform` (unknown user) and `this.prisma.withUser(user.id, ...)` (known user). Subsequent 25-suite execution passed 25/25 suites (104/104 tests).

---

## 3. Performance Note & Future Index Tuning

Live `EXPLAIN (ANALYZE, BUFFERS)` benchmarks under `facility360_app` with active tenant context show `0.018–0.035 ms` execution times on current seeded tables (`work_orders`, `properties`, `user_role_assignments`). At large enterprise scale (>100k rows/table), `tenant_id::text = ...` predicates should be migrated to an immutable/stable UUID helper function (e.g., `f360_current_tenant_uuid()`) so PostgreSQL planner consistently utilizes composite `(tenant_id, ...)` UUID B-tree indexes directly alongside RLS policies.
