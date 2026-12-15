# FACILITY360 — Organisation Business & Physical Hierarchy

## 1. Separation of Legal Organisation vs Physical Sites

FACILITY360 decouples corporate/legal organisation layers from managed client and physical building structures so landlords, housing societies, corporate campuses, warehouses, and IFM operators use only the layers relevant to their business.

```
Organisation (Canonical Tenant: `organisations`)
  ├── BusinessUnit (`business_units`)           [Optional divisional grouping]
  │     └── OrganisationBranch (`organisation_branches`) [Regional / HQ office]
  │           └── OrganisationDepartment (`organisation_departments`) [Functional dept: OPS, HR, FIN, SEC]
  ├── Client (`clients`)                         [External customer for IFM/PM]
  ├── PropertyPortfolio (`property_portfolios`)  [Logical/regional asset grouping]
  └── Property (`properties`)                    [Links optionally to portfolioId, businessUnitId, branchId, clientId]
        ├── PropertySite (`property_sites`)      [Optional sub-site]
        ├── Tower (`towers`)                     [Optional residential/commercial tower]
        └── Building (`buildings`)
              └── Floor (`floors`)
                    ├── Unit (`units`)           [Apartment, Office Suite, Retail Shop, Warehouse Bay, Hotel Room]
                    ├── OfficeDepartment (`office_departments`) [Site/tenant floor dept]
                    └── OfficeWorkstation / MeetingRoom
```

---

## 2. Role of Each Layer

| Layer | Table | Purpose | Required? |
|---|---|---|---|
| **Organisation** | `organisations` | SaaS tenant boundary, legal entity, subscription, domains, members | **Mandatory** |
| **Business Unit** | `business_units` | Internal profit/service division (e.g., *IFM-WEST*, *WAREHOUSING*) | Optional |
| **Branch** | `organisation_branches` | Corporate HQ or regional office with address and `isHeadquarters` flag | Optional |
| **Department** | `organisation_departments` | Functional team across organisation/branch (Operations, Finance, HR, Security) | Optional |
| **Portfolio** | `property_portfolios` | Property grouping across regions or funds | Optional |
| **Client** | `clients` | B2B client contract party (for FM / PM companies) | Optional |
| **Property** | `properties` | Operational facility/society/warehouse/office with configurable `hierarchyConfig` | Optional/Operational |

---

## 3. Tenant-Boundary Guarantees Across Hierarchy Links

- `BusinessUnit`, `OrganisationBranch`, `OrganisationDepartment`, `PropertyPortfolio`, and `Property` enforce unique codes per `tenant_id` (`@@unique([tenantId, code])`).
- Linking a `Property` to a `portfolioId`, `businessUnitId`, `branchId`, or `clientId` validates inside `withTenant(tenantId)` that the target parent record exists in the exact same `tenantId` (`PropertiesService.createProperty`, `OrganisationsService.createBranch`, `createOrgDepartment`).
- `Employee` includes optional `businessUnitId`, `branchId`, and `orgDepartmentId` FKs so HR/workforce rosters integrate cleanly with organisational structure without duplicating user records.
- `JwtAuthGuard` resolves `ScopeType.BUSINESS_UNIT` across both `Property.businessUnitId` and `Property.portfolioId`, ensuring delegated BU admins automatically gain scoped access to properties assigned under their business unit.
