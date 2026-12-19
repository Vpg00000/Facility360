# FACILITY360 — Application Features & Role-Scope Guide

**Product:** FACILITY360 (*One Platform. Every Property. Complete Facility Management.*)  
**Company:** Facility360 Technologies Private Limited

---

## 1. Multi-Tenant Property & Building Hierarchy

```mermaid
flowchart TD
  P["Platform: Facility360 Technologies Pvt. Ltd. (superadmin@facility360.in)"]
  P --> UVG["Organisation: Universal Venguard Group (uvg)"]
  P --> HRZ["Organisation: Horizon Realty Group (horizon)"]

  UVG --> APEX["Property: Apex Tech Business Park (UVG-APEX-BLR, COMMERCIAL)"]
  UVG --> EMR["Property: Emerald Greens Co-op (UVG-EMERALD-MUM, RESIDENTIAL)"]
  UVG --> WH["Property: UVG Logistics & Warehouse (UVG-WH-CAMPUS, WAREHOUSE_LOGISTICS)"]

  APEX --> ATA["APEX-TOWER-A (5F, 20 suites)"]
  APEX --> ATB["APEX-TOWER-B (4F, 8 units)"]
  APEX --> ASC["APEX-SERVICES-C (2F, 4 utility units)"]

  EMR --> EA["EMERALD-A (6F x 4U = 24 units, A-101..A-604)"]
  EMR --> EB["EMERALD-B (6F x 4U = 24 units, B-101..B-604)"]
  EMR --> EC["EMERALD-C (6F x 4U = 24 units, C-101..C-604)"]

  WH --> WHA["UVG-WH-A (Main Warehouse + WH-APEX-MAIN)"]
  WH --> WHB["UVG-WH-B (Engineering & Dispatch)"]

  HRZ --> HRZC["Property: Horizon Corporate Campus (HRZ-CORP-PUN, COMMERCIAL)"]
  HRZC --> HN["HORIZON-NORTH (3F, 6 suites)"]
  HRZC --> HS["HORIZON-SOUTH (3F, 6 suites)"]
```

---

## 2. Role-Scope Matrix & Isolation Rules

| Scope Level | Mechanism (`AccessScope.scopeType`) | Example Accounts | Enforced Isolation |
|---|---|---|---|
| **Platform** | `PLATFORM` | `superadmin@facility360.in` | SaaS governance (`/platform/*`); tenant operational routes require explicit tenant context |
| **Organisation** | `ORGANISATION` | `owner@uvg.example`, `owner@horizon.example` | Full access within own organisation; `403` on any other tenant |
| **Property** | `PROPERTY` | `wh-manager@uvg.example`, `storekeeper@uvg.example`, `guard-gate1@uvg.example`, `pm@horizon.example` | Restricted to assigned `propertyId` only |
| **Building** | `BUILDING` | `supervisor-tower-a@uvg.example`, `supervisor-tower-b@uvg.example`, `tech-tower-a@uvg.example`, `tech-services-c@uvg.example`, `hk-tower-a@uvg.example`, `hk-tower-b@uvg.example`, `wh-supervisor@uvg.example` | Scoped to assigned `buildingId` |
| **Unit** | `UNIT` | `resident-a101@uvg.example`, `family-a101@uvg.example`, `resident-b203@uvg.example`, `resident-c301@uvg.example` | Restricted to own `unitId` records (complaints, visitors, household) |

> **Catalogue Note:** `WAREHOUSE_MANAGER` and `WAREHOUSE_SUPERVISOR` are not separate system role codes in `packages/permissions/src/index.ts`; they are represented using `FACILITY_MANAGER` and `SITE_SUPERVISOR` scoped strictly to `UVG-WH-CAMPUS` and `UVG-WH-B`.
