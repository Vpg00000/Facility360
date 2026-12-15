# FACILITY360 — Tenant Data Integrity & Cross-Tenant Relationship Protections

**Migration:** `packages/database/prisma/migrations/20261221000000_prompt05_database_security_rls_integrity/migration.sql`  
**Verification:** Executed directly under `withPlatformContext` (`app.rls_bypass = 'true'`) in `apps/api/test/prompt05-database-security.e2e-spec.ts` proving even platform-bypassed SQL writes cannot join Tenant A entities with Tenant B children or foreign roles.

---

## 1. Why Foreign Keys Alone Are Insufficient

Standard PostgreSQL single-column foreign keys (`REFERENCES properties(id)`) guarantee that a referenced UUID exists, **not** that it belongs to the same `tenant_id`. Under `withPlatformContext` or bulk SQL operations, a buggy join or forged payload could otherwise attach Tenant A's `WorkOrder` to Tenant B's `Asset` or `Property`.

FACILITY360 enforces same-tenant integrity at **two complementary layers**:
1. **Service-Level Composite Scoping:** Services resolve child entities within `withTenant(tenantId, ...)` so mismatched child UUIDs throw `NotFoundException` before inserts occur.
2. **PostgreSQL Trigger Integrity Guards (`SQLSTATE 23503`):** `BEFORE INSERT OR UPDATE` triggers verify tenant consistency inside the database kernel itself regardless of caller privilege.

---

## 2. Database Integrity Triggers Deployed

All trigger functions use **`SECURITY INVOKER`** (default in PostgreSQL) with **`SET search_path = pg_catalog, public`**:

| Trigger Name | Table | Function Name | Enforced Cross-Tenant Checks |
|---|---|---|---|
| `trg_f360_work_order_tenant` | `work_orders` | `f360_check_work_order_tenant()` | `property_id -> properties.tenant_id`, optional `asset_id -> assets.tenant_id`, optional `complaint_id -> complaints.tenant_id` |
| `trg_f360_complaint_tenant` | `complaints` | `f360_check_complaint_and_occupancy_tenant()` | `property_id -> properties.tenant_id`, optional `unit_id -> units.tenant_id` |
| `trg_f360_occupancy_tenant` | `property_occupancies` | `f360_check_complaint_and_occupancy_tenant()` | `property_id -> properties.tenant_id`, optional `unit_id -> units.tenant_id` |
| `trg_f360_purchase_order_tenant` | `purchase_orders` | `f360_check_purchase_order_tenant()` | `vendor_id -> vendors.tenant_id`, `store_id -> inventory_stores.tenant_id`, optional `property_id -> properties.tenant_id` |
| `trg_f360_invoice_tenant` | `invoices` | `f360_check_invoice_tenant()` | optional `client_id -> clients.tenant_id`, optional `property_id -> properties.tenant_id` |
| `trg_f360_role_assignment_tenant` | `user_role_assignments` | `f360_check_role_assignment_tenant()` | `role_id -> roles`: referenced role MUST be a system template (`roles.tenant_id IS NULL`) OR match `NEW.tenant_id` (`IS NOT DISTINCT FROM`) |

---

## 3. Function `search_path` Hardening

Mutable `search_path` exposes SQL/PLpgSQL functions to schema-shadowing attacks. Every function in schema `public` now explicitly sets `SET search_path = pg_catalog, public`:
- `next_doc_number(UUID, TEXT)` — hardened via `ALTER FUNCTION "next_doc_number"(UUID, TEXT) SET search_path = pg_catalog, public`.
- All 5 cross-tenant integrity trigger functions listed above.
- Verified continuously by `packages/database/scripts/verify-rls-coverage.ts` (`db:verify-rls`), which fails CI if any public function lacks an explicit `search_path`.

---

## 4. Schema Deletion, Constraints & Retention

- Soft deletion (`deletedAt`) preserves historical business records on `Organisation`, `User`, `Property`, `Building`, `Floor`, `Unit`, and operational tables while foreign keys use `ON DELETE CASCADE` strictly for synthetic test/tenant purge and `ON DELETE RESTRICT` for financial/procurement lineage (`Vendor`, `InventoryStore`, `TaxRule`).
- Unique constraints are tenant-scoped (`@@unique([tenantId, code])`, `@@unique([tenantId, woNumber])`, `@@unique([tenantId, ticketNumber])`, `@@unique([tenantId, poNumber])`, `@@unique([tenantId, userId, roleId])`), preventing sequence or slug collisions between tenants.
