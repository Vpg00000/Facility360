# FACILITY360 — Maintenance Security & Test Results

## Tenant isolation

- All service methods: `requireTenantId(ctx)` → `prisma.withTenant(tenantId, tx)`; list/get additionally `propertyScopeWhere(ctx)` for non-managers.
- RLS enabled on every new maintenance table (migration `20261225000000_prompt10_maintenance_cmms`); `prompt05-database-security.e2e-spec.ts` verifies protected-table coverage — only `_TicketAgentMessages` + `_prisma_migrations` unprotected.
- Cross-tenant references blocked: `assertAssetInTenantProperty`, `assertComplaintInTenantProperty`, meter/team/plan lookups all `findFirst({id, tenantId})`.
- Verified by `prompt10-maintenance-cmms` "enforces tenant isolation" test (Horizon tenant cannot read UVG work orders).

## Property isolation

- `assertPropertyAccess(ctx, propertyId)` on every property-scoped mutation; `X-Property-Id`/membership scoping via `propertyScopeWhere`.
- Asset must belong to same tenant AND same property as the WO (`ASSET_TENANT_MISMATCH` / `ASSET_PROPERTY_MISMATCH`).

## Authorization

| Action | Permission |
|---|---|
| Read WOs/lists | `ops:work_orders:read` |
| Create/update WO | `ops:work_orders:manage` / `execute` (own-assigned) |
| Dispatch/assign | `ops:work_orders:assign` / `manage` |
| Approve materials/permits/verify | `ops:work_orders:approve` / `manage` |
| Close | `ops:work_orders:close` |
| PM plans/occurrences/meters/templates | `PM_MANAGE` |
| Technician profiles | `WORKFORCE_MANAGE` |

- Dispatch respond: assignee-only (`dispatch.technicianId !== ctx.userId` → 403).
- Non-managers' WO lists restricted to `assignedToId = ctx.userId`.
- Terminal states immutable; completion notes required; supervisor verification cannot be self-performed by technicians.

## RLS-adjacent fix

`user_profiles` gained a tenant-context RLS policy in this migration; `notifications.service.updatePreferredLocale` and `feed.service.updateBirthdayProfile`/`getBirthdayProfile` were moved inside `withTenant` — previously bypassed GUC context and would violate `42501`.

## Test evidence (run, not claimed)

| Command | Result |
|---|---|
| `pnpm -r typecheck` | ✅ 12/12 packages clean |
| `pnpm --filter @facility360/api test` (`jest --runInBand`) | ✅ 27 suites / **118 tests PASS** / 0 fail |
| `pnpm --filter @facility360/web test` (vitest) | ✅ pass (unchanged suites) |
| `pnpm jest test/prompt10-maintenance-cmms.e2e-spec.ts` | ✅ 9/9 |

Prompt-10 spec coverage: WO lifecycle (create→dispatch→checklist→verify→COMPLETED), versioned templates, PM occurrence + WO idempotency, meter dedupe, materials/labour/permit, breakdown/downtime/FA, inspection lifecycle, dashboard KPIs, cross-tenant isolation.

Regression suites re-verified: `prompt02` multitenancy, `prompt03` auth, `prompt04` RBAC/ABAC, `prompt05` DB security/RLS, `prompt08` security ops, `workflow-rules`, `phase1–phase10`, `community-feed`, `mobile-sdk`, `security`, `billing-gst`, `entitlement-engine`, `tenancy-validation`, `search-security`, `storage`, `tasks-calendar`.

## Not covered by automation

- Browser E2E for the new MaintenanceWorkspace UI (manual/typecheck only).
- Mobile device tests (Expo) — logic covered via `mobile-sdk.spec.ts` + typecheck.
- Concurrent-worker race test for occurrence generation (idempotency is DB-constraint backed; stress test not run).
