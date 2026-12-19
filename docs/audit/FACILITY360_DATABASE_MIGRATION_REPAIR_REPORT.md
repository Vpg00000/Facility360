# FACILITY360 — Database Migration Chain Repair & Verification Report

**Date:** 2026-12-19  
**Branch:** `main`  
**Starting Commit SHA:** `9d5c209` (following `4a03f4a`)  
**PostgreSQL Version:** PostgreSQL 17.12  
**Prisma Version:** 6.19.3

---

## 1. Exact Root Causes Identified

1. **Out-of-Order `20261214224919_department_head`:** Executed in dev after `20261216110000_remediation_stage1_security`, but its `20261214` prefix caused it to sort *before* `20261216110000` on empty databases, failing with `42P01: relation "mfa_recovery_codes" does not exist` (`P3018`).
2. **Duplicate & Inverted Timestamp Prefixes:**
   - `20261218000000` was shared by `prompt02` and `prompt09` (with `prompt09` depending on `prompt02`–`prompt08`).
   - `20261227000000` was shared by `employee_multi_tenant` and `prompt12_leave_overtime`.
   - Phases 13–21 (`20261219033000`–`20261219133000`) used real `2026-12-19` timestamps, sorting *before* Phases 04–12 (`20261220`–`20261228`) even though Phases 13–14 depended on `permissions.name` (Prompt 04) and `payroll_input_records` (Prompt 12).
3. **Un-replayed SQL Defects in Prompt 09 & Prompt 10 (previously bypassed via `db push` / `migrate resolve`):**
   - `prompt09_helpdesk_sla_kb`: tried to `CREATE TABLE "sla_policies"` (already created in Phase 3), contained 4 self-duplicated `CREATE TABLE` blocks (`ticket_status_history`, `ticket_priority_history`, `sla_tracking`, `knowledge_feedback`), referenced `"org_departments"` instead of `"organisation_departments"`, and duplicated `sla_policies_tenant_id_fkey`.
   - `prompt10_maintenance_cmms`: omitted 7 enum definitions (`MaintenanceCategory`, `MaintenancePriority`, `MaintenanceSeverity`, `MaintenanceImpact`, `MaintenanceUrgency`, `MaintenanceVerificationStatus`, `ChecklistItemType`, plus `PaymentStatus`) and 6 `work_orders` FK columns (`plan_id`, `occurrence_id`, `inspection_id`, `breakdown_id`, `team_id`, `safety_permit_id`).
4. **Seed & Schema Drift (`db:seed` + `schema.prisma`):**
   - `seed.ts` passed `"system"` (22 occurrences) to UUID `createdBy` columns inside `seedHelpdeskDefaults`.
   - `schema.prisma` had additive enum values (`PmFrequency`, `WorkOrderStatus`, `WorkOrderType`), `_TicketAgentMessages`, `TicketCategory.applicableTypes`, and `WorkOrder` columns not captured in any migration, while 23 unused legacy singular tables remained in `prompt09`.

---

## 2. Migration Dependency & Ordering Audit Table

| Migration | Dependency | Available Before Execution (Original)? | Result After Repair |
|---|---|---|---|
| `20261214164117_phase1_init` – `20261216120000_event_lifecycle_rejected` (18 migrations) | Sequential baseline & Phase 1–3 tables | Yes | **PASS** |
| `20261214224919_department_head` → `20261216130000_department_head` | `mfa_recovery_codes`, `notification_broadcasts`, `notification_category_preferences` (created in `20261216110000`) | **No** (`42P01`) | **PASS** (reordered after `20261216120000`) |
| `20261217000000` – `20261224000000` (10 migrations: Payments, Prompts 02–08) | Prior org/auth/RBAC/property/occupancy tables | Yes | **PASS** |
| `20261218000000_prompt09_helpdesk_sla_kb` → `20261224120000_prompt09_helpdesk_sla_kb` | `sla_policies` (Phase 3), `organisation_departments` (Prompt 02), Prompts 02–08 | **No** (`42P07`, `42P01`, `42710`) | **PASS** (reordered + idempotent SQL) |
| `20261225000000_prompt10_maintenance_cmms` | `Maintenance*` enums, `work_orders` FK columns | **No** (`42704`, `42703`) | **PASS** (enums + columns ensured) |
| `20261226000000_prompt11_asset_management` – `20261228000000_prompt12_complete_workforce_hrms` | Asset & HRMS tables (`20261227120000` deduped) | Yes | **PASS** |
| `20261219033000`–`20261219133000` → `20261229033000`–`20261229133000` (Phases 13–21, 7 migrations) | `permissions.name` (Prompt 04), `payroll_input_records` (Prompt 12) | **No** (`42P01`, `42703`) | **PASS** (reordered after `20261228`) |
| `20261229140000_schema_reconciliation_sync` *(new)* | All 42 prior migrations | N/A | **PASS** (syncs `schema.prisma` + drops 23 unused singular tables) |

---

## 3. Repair Strategy (Case A — Pre-Release Repository)

No staging or production database exists; only the local `facility360` dev DB was populated. We preserved `facility360` untouched and repaired the migration chain for deterministic empty-database installation:

1. **Reordered Migration Directories (`git mv`) to Match True Dependency Order:**
   - `20261214224919_department_head` → `20261216130000_department_head`
   - `20261218000000_prompt09_helpdesk_sla_kb` → `20261224120000_prompt09_helpdesk_sla_kb`
   - `20261227000000_prompt12_leave_overtime` → `20261227120000_prompt12_leave_overtime`
   - `20261219*` (Phases 13–21, 7 directories) → `20261229*`
2. **Repaired SQL in `20261224120000_prompt09_helpdesk_sla_kb` & `20261225000000_prompt10_maintenance_cmms`:**
   - Made `sla_policies` extension idempotent (`CREATE TABLE IF NOT EXISTS` + `ALTER TABLE ADD COLUMN IF NOT EXISTS` + dropped legacy Phase 3 `response_minutes`, `resolution_minutes`, `escalation_role_code`), guarded duplicate tables/FK, fixed `organisation_departments` FK, and added missing enums + `work_orders` columns.
3. **Added Forward-Only Reconciliation Migration (`20261229140000_schema_reconciliation_sync`):**
   - Syncs `PmFrequency`, `WorkOrderStatus`, `WorkOrderType`, `_TicketAgentMessages`, `TicketCategory`, `WorkOrder`, indexes, and drops the 23 unused legacy singular tables (`DROP TABLE IF EXISTS ... CASCADE`).
4. **Fixed `packages/database/prisma/seed.ts`:** Replaced `createdBy: "system"` with `createdBy: kbAuthorId`.
5. **Added Automated Regression Script:** `packages/database/scripts/verify-migration-replay.ts` (`pnpm --filter @facility360/database db:verify-replay`).

---

## 3. Dual Independent Fresh PostgreSQL 17 Verification Results

| Check | DB 1 (`facility360_migration_replay_test_1`) | DB 2 (`facility360_migration_replay_test_2`) |
|---|---|---|
| `prisma generate` | **PASSED** (v6.19.3) | Shared client |
| `prisma validate` | **PASSED** | Shared schema |
| `prisma migrate deploy` | **PASSED (43/43 migrations)** | **PASSED (43/43 migrations)** |
| `prisma migrate status` | `Database schema is up to date!` | `Database schema is up to date!` |
| Total `public` tables | **361** (360 tables + `_prisma_migrations`) | **361** (360 tables + `_prisma_migrations`) |
| `db:seed` | **PASSED** | N/A |
| `rls-role.sql` + `db:verify-rls` (`facility360_app`) | **PASSED (360 inspected, 358 RLS+FORCE, 12 functions)** | N/A |

Both disposable databases were dropped cleanly after verification.

---

## 4. Compatibility Note for Existing Local Dev Database & CI Status

- **Existing Local `facility360` Dev DB:** Untouched (zero data deleted). Because its `_prisma_migrations` table recorded the old `20261214224919`, `20261218000000_prompt09`, `20261227000000_prompt12_leave_overtime`, and `20261219*` names, `prisma migrate status` on that legacy DB will report name mismatches unless baselined or migrated onto a fresh DB; all future fresh DBs (CI, staging, production) install cleanly from zero.
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Uses PostgreSQL 17 and runs `db:migrate` → `db:seed` → `rls-role.sql` → `db:verify-rls` → builds & tests. Remote CI pass remains **pending push**.
