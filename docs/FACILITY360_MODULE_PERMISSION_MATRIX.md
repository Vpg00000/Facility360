# FACILITY360 — Module Permission Matrix

**Authoritative Catalogue:** [`packages/permissions/src/index.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/permissions/src/index.ts) (`38` system roles, `105` permissions)

---

## 1. Key Tenant Role-to-Module Capability Matrix

| Module | `ORG_OWNER` | `ORG_OPS_MGR` | `ORG_FIN_MGR` | `ORG_HR_MGR` | `PROP_MGR` | `FACILITY_MGR` | `SOC_ADMIN` | `TECH` | `GUARD` | `OWNER` | `RESIDENT` | `TENANT` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Properties (`property:*`)** | Read/Create/Upd/Del | Read/Upd/Struct | Read | Read | Read/Upd/Docs | Read/Docs | Read | Read | Read | Read/Docs | Read | Read |
| **Occupants (`occ:*`)** | Read/Manage | Read | — | — | Read/Manage | — | Read/Manage | — | — | — | — | — |
| **Visitors & Gate (`sec:visitors:*`)** | Full | Read | — | — | Full | — | Full | — | Read/Create/Gate | Read/Create/Approve | Read/Create/Approve | Read/Create/Approve |
| **Security & Incidents (`sec:incidents/sos`)** | Full | Read/Investigate/SOS | — | — | Full | Read/SOS | SOS | — | Patrol/Create/SOS | — | — | — |
| **Work Orders (`ops:work_orders:*`)** | Full | Full | — | — | Full | Full | — | Read/Exec (Assigned) | — | — | — | — |
| **Assets & PM (`ops:assets/pm`)** | Full | Full | — | — | Full | Full | — | Read | — | — | — | — |
| **Housekeeping (`ops:housekeeping:*`)** | Full | Read/Manage | — | — | Read/Manage | Read/Manage | Read | — | — | — | — | — |
| **Finance & Billing (`fin:*`)** | Full | — | Full (excl Pay Own) | — | View/Create/Approve/Record | — | View/Create/Approve/Record | — | — | View/Pay Own | Pay Own | Pay Own |
| **Workforce & HR (`hr:*`)** | Full + Salary | Read/Manage | — | Full + Salary | Read/Manage/Approve | Read/Approve | — | Check-in | Check-in | — | — | — |
| **Procurement & Inv (`proc/inv:*`)** | Full | Read | Approve PO/Inv | — | — | Read/PO Manage | — | — | — | — | — | — |
| **Workplace (`workplace:*`)** | Full | Full | — | — | Full | — | — | — | — | — | — | — |
| **Community & Events (`comm:*`)** | Full | Read | — | — | Full | — | Full (incl Feed Mod) | Notice Read | Notice/Event Read | Feed/Event/Amenity | Feed/Event/Amenity | Feed/Event/Amenity |

## 2. Specialist Property, Workforce & Platform Roles Summary

- **Platform Roles (No Tenant Data Bypass):**
  - `PLATFORM_SUPER_ADMIN`: All 16 `platform:*` permissions.
  - `PLATFORM_ADMIN`: Orgs Read/Manage/Approve, KYC Review, Domains, Users, Support, Health.
  - `PLATFORM_BILLING_ADMIN`: Orgs Read, Plans Manage, Entitlements Manage, Billing Read/Manage.
  - `PLATFORM_CUSTOMER_SUPPORT`: Orgs Read, Support Manage, Audited Support Impersonate (`platform:support:impersonate`), Health Read.
  - `PLATFORM_TECH_SUPPORT`: Orgs Read, Health Read, Support Manage, Security Read.
  - `PLATFORM_AUDITOR`: Strictly read-only (`PLATFORM_ORGS_READ`, `PLATFORM_AUDIT_READ`, `PLATFORM_HEALTH_READ`, `PLATFORM_SECURITY_READ`, `PLATFORM_BILLING_READ`).
- **Additional Organisation Roles:** `ORG_DIRECTOR` (Exec oversight + approvals + financial exports), `ORG_GM` (Cross-property operations, delegation, approvals), `ORG_PROCUREMENT_MANAGER` (Vendors, POs, Inventory), `ORG_CONTRACT_MANAGER` (Clients, Contracts, SLAs, Financial View).
- **Additional Property & Workforce Roles:** `COMMITTEE_MEMBER`, `SITE_SUPERVISOR`, `SECURITY_SUPERVISOR`, `RECEPTIONIST`, `PROPERTY_ACCOUNTANT`, `HOUSEKEEPING_STAFF`, `STOREKEEPER`, `DRIVER`, `CONTRACTOR`, `FAMILY_MEMBER`, `OFFICE_EMPLOYEE`, `DEPT_HEAD`, `OFFICE_ADMIN`, `EVENT_ORGANISER`, `AMENITY_USER`, `VISITOR`.
