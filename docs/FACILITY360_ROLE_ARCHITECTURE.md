# FACILITY360 — Role Architecture

**Product:** FACILITY360 (`360facility.com`)  
**Company:** Facility360 Technologies Private Limited  
**Source of Truth:** [`packages/permissions/src/index.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/permissions/src/index.ts), `roles` table (`packages/database/prisma/schema.prisma`)

---

## 1. Design Principles

1. **Platform vs Tenant Isolation:** Platform roles (`RoleTier.PLATFORM`, `tenantId = NULL`) operate FACILITY360 SaaS centrally. Organisation, Property, Workforce, and Occupant roles operate only inside tenant boundaries (`Organisation` + `AccessScope`). Tenant administrators cannot assign, clone, or create `PLATFORM_*` roles.
2. **Immutable System Roles (`isSystem = true`):** All **38** canonical blueprint roles are seeded idempotently via `packages/database/prisma/seed.ts` and protected from tenant alteration or deletion (`403 SYSTEM_ROLE_IMMUTABLE`). Organisations clone system roles into tenant-owned custom roles (`tenantId != NULL`, `isSystem = false`) when tailoring capabilities.
3. **Roles Are Not Scopes:** A role grants capability codes (`role_permissions`), whereas `AccessScope` binds where those capabilities apply (`ORGANISATION`, `BUSINESS_UNIT`, `BRANCH`, `PORTFOLIO`, `PROPERTY`, `DEPARTMENT`, `BUILDING`, `FLOOR`, `UNIT`, `SELF`, `ASSIGNED_RESOURCE`).

---

## 2. Five-Tier Canonical Role Catalogue (38 System Roles)

| Tier | Roles Seeded | MFA Default | Default Scope |
|---|---|---|---|
| **Platform (6)** | `PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `PLATFORM_BILLING_ADMIN`, `PLATFORM_CUSTOMER_SUPPORT`, `PLATFORM_TECH_SUPPORT`, `PLATFORM_AUDITOR` | Mandatory (`true`) | `PLATFORM` |
| **Organisation (8)** | `ORG_OWNER`, `ORG_DIRECTOR`, `ORG_GM`, `ORG_OPS_MANAGER`, `ORG_FINANCE_MANAGER`, `ORG_HR_MANAGER`, `ORG_PROCUREMENT_MANAGER`, `ORG_CONTRACT_MANAGER` | Owner, Director, GM, Finance, HR (`true`) | `ORGANISATION` |
| **Property & Facility (8)** | `PROPERTY_MANAGER`, `FACILITY_MANAGER`, `SOCIETY_ADMIN`, `COMMITTEE_MEMBER`, `SITE_SUPERVISOR`, `SECURITY_SUPERVISOR`, `RECEPTIONIST`, `PROPERTY_ACCOUNTANT` | Property Accountant (`true`) | `PROPERTY` |
| **Workforce (6)** | `TECHNICIAN`, `HOUSEKEEPING_STAFF`, `SECURITY_GUARD`, `STOREKEEPER`, `DRIVER`, `CONTRACTOR` | Optional (`false`) | `ASSIGNED_RESOURCE` / `PROPERTY` |
| **Occupant & Customer (10)** | `PROPERTY_OWNER`, `RESIDENT`, `TENANT`, `FAMILY_MEMBER`, `OFFICE_EMPLOYEE`, `DEPT_HEAD`, `OFFICE_ADMIN`, `EVENT_ORGANISER`, `AMENITY_USER`, `VISITOR` | Optional (`false`) | `UNIT` / `DEPARTMENT` / `PROPERTY` / `SELF` |

---

## 3. Role & Authorisation Flow

```mermaid
flowchart TD
  A["Authenticated User + UserSession"] --> B["JwtAuthGuard"]
  B --> C["AuthorizationService (Redis Snapshot / PostgreSQL)"]
  C --> D["Active UserRoleAssignments (isActive, !revoked, within validFrom..validUntil)"]
  C --> E["Active PermissionDelegations (!revoked, startsAt..endsAt)"]
  D --> F["Effective Roles & Permissions + Hierarchical Scopes"]
  E --> F
  F --> G["TenantPermissionGuard (@RequirePermissions)"]
  F --> H["Abac / Scope / ApprovalAuthorityRule Evaluation"]
```
