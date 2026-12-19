# FACILITY360 — Multi-Building, Multi-Property Expansion & Verification Report

**Date:** 2026-12-19  
**Seed Script:** `packages/database/prisma/seed-expansion.ts` (invoked from `seed.ts` when `NODE_ENV !== "production"`)

---

## A–H. Verified PostgreSQL Inventories (Actual Observed Counts)

- **A. Organisations:** `uvg` (Universal Venguard Group) and `horizon` (Horizon Realty Group).
- **B. Properties:**
  - `uvg`: **3** (`UVG-APEX-BLR` Commercial, `UVG-EMERALD-MUM` Residential, `UVG-WH-CAMPUS` Warehouse/Logistics).
  - `horizon`: **2** (`HRZ-SKY-PUN` Residential, `HRZ-CORP-PUN` Commercial).
- **C. Buildings:** **10** in `uvg` (`APEX-TOWER-A`, `APEX-TOWER-B`, `APEX-SERVICES-C`, `EMERALD-A`, `EMERALD-B`, `EMERALD-C`, `UVG-WH-A`, `UVG-WH-B`, plus baseline `TOWER-A` & `WING-A`) + **2** in `horizon` (`HORIZON-NORTH`, `HORIZON-SOUTH`) = **12 total buildings** across both tenants.
- **D. Floors & Units:**
  - `uvg`: **35** floors, **115** units (including **72** residential units across `EMERALD-A/B/C`: **30** `OWNER_OCCUPIED`, **24** `TENANT_OCCUPIED`, **12** `VACANT`, **6** `UNDER_MAINTENANCE`).
  - `horizon`: **6** floors, **12** units.
- **E. Departments, Gates & Spaces:** **7** `OfficeDepartment`s in Apex (`ADMIN-RECEP`, `FINANCE-ACC`, `HR-MGMT`, `IT-TECH`, `FACILITY-OPS`, `TECH-DESK`, `SEC-CTRL`), **3** `Gate`s in Emerald (`EMERALD-GATE-1`, `EMERALD-GATE-2`, `EMERALD-GATE-PED`), **5** `Amenity` facilities, **1** `Warehouse` (`WH-APEX-MAIN`), **1** `InventoryStore` (`WH-STORE-A`).
- **F–G. Scoped Users & Households:** Added **17** expansion identities (`supervisor-tower-a/b`, `tech-tower-a`, `tech-services-c`, `hk-tower-a/b`, `guard-gate1/2`, `sec-supervisor`, `wh-manager`, `wh-supervisor`, `storekeeper`, `pm@horizon.example`, `resident-a101`, `family-a101`, `resident-b203`, `resident-c301`) with `AccessScope` (`PROPERTY`, `BUILDING`, `UNIT`) and `Person` + `Ownership`/`Tenancy` + `Household` + `HouseholdMember` + `PropertyOccupancy` links.
- **H. Operational Fixtures:** **15** UVG assets + **1** Horizon asset, **15** work orders, **8** PM schedules, **10** housekeeping zones, **8** complaints, **10** visitor passes, **6** deliveries, **6** vehicles, **8** amenity bookings, **6** community announcements.

---

## I–K. Cross-Building, Cross-Property & Cross-Tenant Negative Test Results

- **Suite:** `apps/api/test/prompt02-expansion-scopes.e2e-spec.ts`
- **Verified Assertions:**
  - Horizon Owner ↔ UVG Owner cross-tenant `/api/v1/properties` denied (`403`).
  - Resident `A-101` cannot read Resident `B-203` complaint (`CMP-EMR-004`).
  - Family Member `A-101` denied `/api/v1/finance/invoices` (`403`).
  - Finance Manager denied `/api/v1/platform/organisations` (`403`); Office Employee denied `POST /api/v1/workforce/employees` (`403`).
  - Warehouse Manager (`wh-manager@uvg.example`) sees only `UVG-WH-CAMPUS` (never `UVG-APEX-BLR` or `UVG-EMERALD-MUM`); Emerald Guard (`guard-gate1@uvg.example`) sees only `UVG-EMERALD-MUM`; Tower A & Tower B Supervisors denied `/api/v1/finance/invoices` (`403`).

---

## L–M. Documentation Deliverables

- **Testing Playbook:** [`docs/testing/FACILITY360_TESTING_PLAYBOOK.md`](../testing/FACILITY360_TESTING_PLAYBOOK.md)
- **Application Features & Role Guide:** [`docs/architecture/FACILITY360_APPLICATION_FEATURES_AND_ROLE_GUIDE.md`](../architecture/FACILITY360_APPLICATION_FEATURES_AND_ROLE_GUIDE.md)
