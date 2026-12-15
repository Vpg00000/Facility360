# FACILITY360 — Master Permission Catalogue

**Source of Truth:** `PERMISSIONS` & `PERMISSION_CATALOGUE` in [`packages/permissions/src/index.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/permissions/src/index.ts), `permissions` table in PostgreSQL

---

## 1. Permission Code Convention

Every capability follows a deterministic 3-part format `<domain>:<resource>:<action>`:
- Example: `ops:work_orders:approve`, `fin:payments:refund`, `hr:workforce:view_sensitive`, `org:roles:manage`, `platform:organisations:approve`.

Each `Permission` record carries:
- `code` (unique canonical key)
- `name` & `description`
- `module` (e.g., `Organisation & IAM`, `Operations, Maintenance & Assets`, `Finance & Maintenance Billing`)
- `domain`, `resource`, `action`
- `sensitivity`: `NORMAL` | `SENSITIVE` | `CRITICAL`
- `isTenantAssignable`: `false` for `platform:*` capabilities, `true` for tenant capabilities

---

## 2. Sensitivity Classifications

| Sensitivity | Criteria & Safeguards | Examples |
|---|---|---|
| **CRITICAL** | High financial, privacy, tenant-lifecycle, or IAM escalation impact. Audited on denial/execution; restricted by delegation rules & MFA roles. | `platform:organisations:approve`, `platform:users:manage`, `org:roles:manage`, `org:members:manage`, `org:approvals:manage`, `fin:invoices:approve`, `fin:payments:refund`, `fin:reports:export`, `hr:workforce:view_sensitive`, `property:properties:delete` |
| **SENSITIVE** | Restricted managerial / security / operational oversight. Requires scoped access & non-owner privilege verification before delegation. | `org:kyc:manage`, `org:delegations:manage`, `fin:ledger:view_financial`, `fin:payments:create`, `proc:orders:approve`, `hr:attendance:approve`, `sec:incidents:update`, `sec:incidents:close`, `sec:sos:manage` |
| **NORMAL** | Day-to-day property, occupant, booking, complaint, visitor, or work execution operations within assigned scope. | `property:properties:read`, `ops:work_orders:update`, `comm:amenities:create`, `sec:visitors:create`, `workplace:spaces:create` |

---

## 3. Master Domain Summary

The canonical catalogue defines **105** permissions spanning **14** modules:
1. **Platform Administration (`platform:*`):** 16 permissions (`organisations`, `plans`, `entitlements`, `billing`, `health`, `audit`, `support`, `kyc`, `domains`, `users`, `security`, `config`, `privacy`).
2. **Organisation & IAM (`org:*`):** 19 permissions (`profile`, `settings`, `kyc`, `domains`, `hierarchy`, `members`, `roles`, `delegations`, `approvals`, `clients`, `contracts`, `subscription`, `audit`, `privacy`).
3. **Properties & Structure (`property:*`):** 7 permissions (`properties:read/create/update/delete`, `structure:manage`, `documents:access_documents/manage`).
4. **Residents & Occupants (`occ:*`):** 2 permissions (`occupants:read/manage`).
5. **Security, Visitors & Incidents (`sec:*`):** 10 permissions (`visitors:read/create/approve/update`, `incidents:read/create/update/close`, `patrol:create`, `sos:manage`).
6. **Operations, Maintenance & Assets (`ops:*`):** 19 permissions (`complaints:*`, `work_orders:read/manage/assign/update/approve/close`, `assets:*`, `pm:manage`, `housekeeping:*`, `sla:manage`).
7. **Finance & Maintenance Billing (`fin:*`):** 7 permissions (`ledger:view_financial`, `invoices:create/approve`, `payments:create/refund`, `reports:export`, `billing:pay_own`).
8. **Community, Events & Amenities (`comm:*`):** 13 permissions (`events:*`, `notices:*`, `amenities:*`, `feed:read/create/moderate/manage`).
9. **Workforce & HR (`hr:*`):** 5 permissions (`workforce:read/manage/view_sensitive`, `attendance:create/approve`).
10. **Workplace & Office (`workplace:*`):** 3 permissions (`spaces:read/create/manage`).
11. **Vendors & Procurement (`proc:*`):** 4 permissions (`vendors:manage`, `orders:read/manage/approve`).
12. **Inventory & Stores (`inv:*`):** 2 permissions (`stock:read/manage`).
13. **Documents & Media (`media:*`):** 3 permissions (`uploads:create/read`, `storage:manage`).
14. **Communications & Alerts (`notifications:*`):** 2 permissions (`messages:send`, `broadcasts:create`).
