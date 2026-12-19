# FACILITY360 — Database & Demo Data Implementation Report

**Date:** 2026-12-19  
**Branch:** `main` (`fddc683` + uncommitted demo seed & CI updates; not committed/pushed)  
**Database:** PostgreSQL 17.12 (`facility360` local dev DB; `facility360_app` runtime RLS role)

---

## 1. Migration Repair & Fresh DB Replay Summary
- **Previous Blocker:** `20261214224919_department_head` failed on `mfa_recovery_codes` (`42P01`), duplicate prefixes (`20261218000000`, `20261227000000`), inverted Phases 13–21 (`20261219*`), and `prompt09`/`prompt10` SQL defects.
- **Repair (committed in `fddc683`):** Reordered migrations, fixed `prompt09`/`prompt10` SQL, added `20261229140000_schema_reconciliation_sync`, and verified **43/43** migrations on two independent empty PostgreSQL 17 DBs + `db:verify-replay`.

---

## 2. Opt-In Demo Seed Architecture & Security
- **Core Seed:** `pnpm --filter @facility360/database db:seed` (`packages/database/prisma/seed.ts`).
- **Opt-In Demo Seed:** `FACILITY360_ENABLE_DEMO_SEED=true pnpm --filter @facility360/database db:seed:demo` (`packages/database/prisma/seed-demo.ts` + `seed-expansion.ts`). Refuses to run in `NODE_ENV=production` or without `FACILITY360_ENABLE_DEMO_SEED=true`.
- **Credential Security:** Generates unique per-account strong passwords hashed with `argon2` and stored exclusively in gitignored `.local/FACILITY360_DEMO_CREDENTIALS.md` & `.local/FACILITY360_DEMO_CREDENTIALS.json` (`.local/` added to `.gitignore`). Rotate via `FACILITY360_DEMO_ROTATE=true`.

---

## 3. Actual Observed PostgreSQL Counts (`pnpm --filter @facility360/database db:verify-demo`)

| Metric | Observed Count |
|---|---|
| Organisations (`uvg`, `horizon`) | **2** demo tenants (plus test-created orgs) |
| Properties (`uvg` / `horizon`) | **3** (`UVG-APEX-BLR`, `UVG-EMERALD-MUM`, `UVG-WH-CAMPUS`) / **2** (`HRZ-SKY-PUN`, `HRZ-CORP-PUN`) |
| Buildings (`uvg` / `horizon`) | **10** / **2** (**12 total**) |
| Floors (`uvg` / `horizon`) | **35** / **6** |
| Units (`uvg` / `horizon`) | **115** / **12** |
| `OfficeDepartment`s (UVG) | **8** |
| `Gate`s (UVG) | **5** |
| `Amenity` facilities (UVG) | **12** |
| `Asset`s (UVG) | **31** |
| `WorkOrder`s (UVG) | **267** |
| `MaintenanceSchedule`s (UVG) | **9** |
| `HousekeepingZone`s (UVG) | **16** |
| `Complaint`s (UVG) | **15** |
| `VisitorPass`es / `Delivery` / `Vehicle` (UVG) | **13** / **6** / **6** |
| `AmenityBooking`s / `AnnouncementPost`s (UVG) | **40** / **14** |
| `Warehouse` / `InventoryItem` / `StockBalance` (UVG) | **6** / **16** / **24** |
| `Vendor` / `PurchaseOrder` (UVG) | **25** / **78** |
| `.test` Demo Users Provisioned | **28** |
| Total `User`s / `OrganisationMember`s / `UserRoleAssignment`s / `AccessScope`s | **183** / **179** / **184** / **184** |
| Relational Integrity (`orphan_floors`, `orphan_units`, `cross_tenant_buildings`) | **0** / **0** / **0** |

---

## 4. Verification & CI Results
- **Idempotency:** `db:seed:demo` executed twice back-to-back with 0 errors/duplicates.
- **RLS Check (`db:verify-rls` as `facility360_app`):** **PASSED** (**360** tables inspected, **358** RLS+FORCE protected, **12** functions checked).
- **Demo Accounts & Scope E2E (`prompt02-expansion-scopes.e2e-spec.ts`):** **PASSED (5/5 tests)**, including live `/api/v1/auth/login` of 14 `.test` accounts and cross-tenant/property/unit/role `403` assertions.
- **Workspace Typecheck (`pnpm typecheck`):** **PASSED (12/12 packages)**.
- **Web Tests (`pnpm --filter @facility360/web test`):** **PASSED (6/6 files, 33/33 tests)**.
- **CI Integration (`.github/workflows/ci.yml`):** Updated to run `db:seed:demo` + `db:verify-demo` with `FACILITY360_ENABLE_DEMO_SEED: "true"`; remote GitHub Actions execution pending commit & push.
