# FACILITY360 — Scope-Based Access Control (SBAC)

**Modules:** `AuthorizationService` ([`authorization.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/authorization.service.ts)), [`scope.helper.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/scope.helper.ts)

---

## 1. Supported Hierarchical Scope Levels (`ScopeType`)

| Scope Level | Resolution & Expansion Behaviour | Intended Roles |
|---|---|---|
| `PLATFORM` | Global platform operations; `tenantId = NULL` | `PLATFORM_*` roles |
| `ORGANISATION` | Org-wide across the single tenant (`allowedPropertyIds = null`); excludes other tenants | `ORG_OWNER`, `ORG_DIRECTOR`, `ORG_GM`, Org managers |
| `BUSINESS_UNIT` | Expands dynamically to all tenant properties belonging to matching `businessUnitId` or `portfolioId` | Regional Operations / BU Heads |
| `BRANCH` | Expands to properties assigned to `branchId` | Branch Operations Admins |
| `PORTFOLIO` | Expands to properties assigned to `portfolioId` | Portfolio Managers |
| `PROPERTY` / `SITE` | Scopes strictly to explicitly named property ID(s) | `PROPERTY_MANAGER`, `FACILITY_MANAGER`, `SOCIETY_ADMIN`, `SITE_SUPERVISOR` |
| `BUILDING` / `BLOCK` | Resolves `allowedBuildingIds` + parent `propertyId` | Tower / Block Supervisors |
| `FLOOR` | Resolves `allowedFloorIds` + parent `propertyId` | Floor / Zone Supervisors |
| `UNIT` | Resolves `allowedUnitIds` + parent `propertyId`; blocks neighbour unit visibility | `PROPERTY_OWNER`, `RESIDENT`, `TENANT`, `FAMILY_MEMBER` |
| `DEPARTMENT` / `TEAM` | Resolves `allowedDepartmentIds` + parent `propertyId` | `DEPT_HEAD`, Departmental Admins |
| `SELF` | Sets `isSelfScopedOnly = true`; resolves active `PropertyOccupancy` units of `ctx.userId` only | `OFFICE_EMPLOYEE`, `AMENITY_USER`, `VISITOR` |
| `ASSIGNED_RESOURCE` | Sets `isAssignedResourceOnly = true`; restricts tasks/work orders to records assigned to `ctx.userId` | `TECHNICIAN`, `HOUSEKEEPING_STAFF`, `CONTRACTOR`, `DRIVER` |

---

## 2. Scope Hierarchy Diagram

```mermaid
flowchart TB
  Platform["PLATFORM (Global SaaS Operator)"]
  Org["ORGANISATION (Tenant Boundary)"]
  BU["BUSINESS_UNIT / PORTFOLIO / BRANCH"]
  Prop["PROPERTY / SITE"]
  Bldg["BUILDING / BLOCK"]
  Floor["FLOOR"]
  Unit["UNIT (Unit 204 vs Unit 205)"]
  Dept["DEPARTMENT / TEAM"]
  Self["SELF / ASSIGNED_RESOURCE"]

  Platform -. isolated .- Org
  Org --> BU --> Prop --> Bldg --> Floor --> Unit
  Prop --> Dept
  Org --> Self
```

---

## 3. Scope Inheritance & Isolation Guarantees

- **Strict Downward Containment:** `ORGANISATION` covers properties in that tenant only. `BUSINESS_UNIT` covers properties inside that BU. `PROPERTY` covers that property. `UNIT` covers that unit.
- **No Sibling Expansion:** Holding `ScopeType.UNIT` on Unit 204 NEVER expands access to Unit 205. Holding `ScopeType.DEPARTMENT` on Maintenance NEVER expands access to Finance Department.
- **Occupant Default Correction:** `OccupantsService.createOccupant` now assigns **`ScopeType.UNIT`** (`scopeEntityId = input.unitId`) instead of broad `ScopeType.PROPERTY`.
- **Fail-Closed Query Helpers:** `requireTenantId`, `assertPropertyAccess`, `assertUnitAccess`, `assertDepartmentAccess`, `propertyScopeWhere`, `unitScopeWhere`, `departmentScopeWhere`, and `buildingScopeWhere` enforce scope constraints inside Prisma queries rather than filtering in the frontend.
