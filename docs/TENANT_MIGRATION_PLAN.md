# FACILITY360 — Tenant Migration, RLS Rollout & Production Cutover Plan

## 1. Schema & Migration Summary

Migration added cleanly without altering or removing any prior migration history:
- `packages/database/prisma/migrations/20261218000000_prompt02_multitenancy_lifecycle_domains_rls/migration.sql`

Includes:
1. Extended enums: `OrgStatus` (+ `DRAFT`, `PENDING_VERIFICATION`, `UNDER_REVIEW`, `ACTION_REQUIRED`, `APPROVED`, `REJECTED`, `EXPIRED`, `CLOSURE_REQUESTED`, `CLOSED`), `OrgType` (+ 11 industry categories), `MediaCategory` (+ `ORG_KYC_DOCUMENT`, `ORG_BRANDING`), `KycDocumentType`, `KycDocumentStatus`, `TenantDomainType`, `DomainVerificationStatus`.
2. Non-breaking columns on `organisations`, `user_sessions`, `organisation_invitations`, `property_portfolios`, `properties`, `employees`.
3. New tables: `business_units`, `organisation_branches`, `organisation_departments`, `tenant_domains`, `organisation_kyc_documents`, `organisation_lifecycle_events`, `organisation_registration_drafts`.
4. Backfill of `access_scopes.tenant_id` from `user_role_assignments.tenant_id`.
5. `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` + isolation policies on `access_scopes`, `audit_logs`, `notification_broadcasts`, `notification_category_preferences`, `payment_webhook_events`, `business_units`, `organisation_branches`, `organisation_departments`, `organisation_kyc_documents`, `organisation_lifecycle_events`, and `tenant_domains`.

---

## 2. Production Cutover Checklist

### Step A: Apply Database Migrations & Seed Permissions
1. Run `pnpm --filter @facility360/database db:migrate` (executes `prisma migrate deploy`).
2. Run `pnpm --filter @facility360/database db:seed` to upsert newly added permission codes (`platform:kyc:review`, `platform:domains:manage`, `org:kyc:manage`, `org:domains:manage`, `org:hierarchy:manage`, `org:settings:manage`) onto `PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `ORG_OWNER`, and `ORG_OPS_MANAGER`.
   - Backfill subdomains for any existing pre-Prompt-02 organisations not covered by seed (`<slug>.<APP_BASE_DOMAIN>`).

### Step B: Non-Superuser Application DB Role (`facility360_app`)
1. Review [`rls-role.sql`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/scripts/rls-role.sql).
2. Replace `'facility360_app_change_in_prod'` with a Secrets Manager credential and execute via PostgreSQL admin:
   `psql "$ADMIN_DATABASE_URL" -f packages/database/scripts/rls-role.sql`
3. Verify output returns `rolsuper = false` AND `rolbypassrls = false`.
4. Point runtime `DATABASE_URL` in API, Background Workers, and Realtime Gateway to `facility360_app` while reserving admin/migration credentials strictly for CI/CD migration jobs.

### Step C: Environment Variables & Domain / TLS Setup
1. Set `APP_BASE_DOMAIN=360facility.com` (or staging domain) across API and Web deployments.
2. Configure wildcard ingress TLS (`*.360facility.com`) and set `DOMAIN_TLS_MODE=PROXY_MANAGED` once edge/CDN custom hostname SSL termination (Cloudflare for SaaS / AWS ALB / Cert-Manager) is attached. Leave `DOMAIN_TLS_MODE=UNCONFIGURED` until edge TLS is active so custom domains wait in `VERIFIED` rather than falsely claiming `ACTIVE`.
3. Known Legacy Note: Migration `20261214224919_department_head` references an index state that causes `prisma migrate dev` shadow database replay to fail (`P3006`). Use `prisma migrate diff --from-schema-datasource ...` + `prisma migrate deploy` in development/CI, or baseline `prisma_migrations` when provisioning clean future environments.
