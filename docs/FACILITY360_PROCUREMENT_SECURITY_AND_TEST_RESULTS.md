# FACILITY360 — Procurement Security & Test Results

- **RLS Coverage:** All 24 new tables have `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` with `tenant_isolation_policy` in `20261219033000_prompt13_procurement_inventory_rls/migration.sql`.
- **Permission & SoD Matrix:**
  - `proc:vendors:verify`, `proc:vendors:bank:read`, `proc:vendors:bank:manage`, `proc:rfq:award`, `inv:stock:adjust:approve`, `inv:valuation:read`.
  - Requester cannot approve their own purchase requisition (`403 Forbidden`).
  - Bank account numbers are AES-256-GCM encrypted and masked (`****9876`).
- **Automated Test Evidence:**
  - `pnpm --filter @facility360/api test -- test/prompt13-procurement.e2e-spec.ts test/phase5.e2e-spec.ts`: **2 / 2 suites passed, 3 / 3 tests passed**.
  - `pnpm typecheck`: **12 / 12 workspace projects passed**.
  - `pnpm --filter @facility360/web build`: **23 / 23 routes built cleanly** (including `/procurement`).
