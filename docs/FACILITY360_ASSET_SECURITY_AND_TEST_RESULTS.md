# FACILITY360 — Asset Security and Test Results

- **Tenant & Property Scope**: All endpoints enforce `requireTenantId(ctx)` + `propertyScopeWhere(ctx)`. Cross-tenant QR lookups return `404`.
- **Document ACL**: `StorageService` enforces `ops:assets:manage` (upload) and `ops:assets:read` (download) + property scope for `entityType = "assets"`.
- **RLS**: Verified across all 20 asset tables via `db:verify-rls` and `prompt05-database-security.e2e-spec.ts`.
- **E2E Suite**: Verified via `apps/api/test/prompt11-assets.e2e-spec.ts`.
