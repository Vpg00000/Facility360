# FACILITY360 — Multi-Tenant SaaS Architecture

**Product:** FACILITY360 (`360facility.com`)  
**Company:** Facility360 Technologies Private Limited  
**Date:** December 2026  

---

## 1. Architectural Overview & Decision Record (ADR)

### ADR-02-01: Canonical Tenant Boundary
- **Decision:** Keep `Organisation` (`organisations` table, column `tenant_id` across tenant tables) as the single canonical tenant boundary across PostgreSQL schemas, Prisma ORM, NestJS guards, BullMQ workers, Realtime Gateway, and Next.js frontend sessions.
- **No Duplicate Tenant Model:** No secondary `Tenant` table was created. `BusinessUnit`, `OrganisationBranch`, `OrganisationDepartment`, `PropertyPortfolio`, `Client`, and `Property` all carry `tenant_id` pointing strictly to `Organisation.id`.
- **UVG Independence:** Universal Venguard Group (`slug = "uvg"`) is provisioned via seed data identically to any other commercial tenant (such as `slug = "horizon"` or self-registered customers). Zero application routes, defaults, or guards hardcode UVG.

### ADR-02-02: Trusted Server-Side Tenant Context Derivation
Tenant identity is derived strictly on the server inside [`JwtAuthGuard`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/guards/jwt-auth.guard.ts):
1. **Host Header Resolution:** If the HTTP `Host` header is a registered tenant domain (`uvg.360facility.com` or verified active custom domain), `TenantDomainService.resolveHost()` resolves `hostTenantId`. Malformed hosts (`INVALID_HOST_HEADER`), unknown domains (`UNKNOWN_TENANT_HOST`), or unverified/disabled domains (`UNVERIFIED_TENANT_DOMAIN`) are rejected with `400`/`403`.
2. **Header Mismatch Prevention:** If a caller supplies `X-Tenant-Id` alongside a resolved tenant host and they differ, `JwtAuthGuard` rejects the request with `403 TENANT_HOST_MISMATCH`.
3. **Session Persistence & Validation:** Every JWT embeds `sid` (`UserSession.id`). `JwtAuthGuard` verifies the session exists, is not revoked (`revokedAt IS NULL`), and is unexpired, then uses `session.activeTenantId` when `X-Tenant-Id` is omitted.
4. **Membership Validation:** Every resolved tenant must match an `ACTIVE` `OrganisationMember` record for the authenticated user (`403 TENANT_ACCESS_DENIED`).

---

## 2. Three-Level Multi-Tenant SaaS Model

```
┌────────────────────────────────────────────────────────────────────┐
│ LEVEL 1: FACILITY360 PLATFORM (Facility360 Technologies Pvt. Ltd.) │
│  • Platform Super Admin, Platform Admin, Platform Auditor          │
│  • Tenant Onboarding / KYC Review / Plan & Entitlement Control     │
│  • Privileged queries use `withPlatform()` (app.rls_bypass='true') │
└─────────────────────────────────┬──────────────────────────────────┘
                                  │ owns / governs
┌─────────────────────────────────▼──────────────────────────────────┐
│ LEVEL 2: ORGANISATION / TENANT (`organisations` — canonical ID)    │
│  • Legal identity, GST/PAN, branding, locale/currency, domains     │
│  • BusinessUnits → OrganisationBranches → OrganisationDepartments  │
│  • Clients, PropertyPortfolios, OrganisationMembers, Custom Roles  │
│  • Tenant queries run inside `withTenant(tenantId)` PostgreSQL RLS │
└─────────────────────────────────┬──────────────────────────────────┘
                                  │ operates
┌─────────────────────────────────▼──────────────────────────────────┐
│ LEVEL 3: PROPERTIES & WORKSPACES (`properties` + hierarchy)        │
│  • Residential Societies, Offices, Warehouses, Hotels, Hospitals   │
│  • PropertySites → Towers → Buildings → Floors → Units / Rooms     │
│  • Scoped by `AccessScope` (ORGANISATION / BU / PROPERTY / DEPT /  │
│    UNIT / SELF)                                                    │
└────────────────────────────────────────────────────────────────────┘
```

---

## 3. PostgreSQL Row-Level Security (RLS) Strategy

All 100+ tenant-owned tables use `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` (`app.rls_bypass = 'true'` or `tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')`), including Prompt 02 coverage added for:
- `access_scopes` (backfilled `tenant_id` from `user_role_assignments`)
- `audit_logs` (`AuditService.record` runs cleanly inside `withPlatform`)
- `notification_broadcasts`, `notification_category_preferences`, `payment_webhook_events`
- `business_units`, `organisation_branches`, `organisation_departments`, `organisation_kyc_documents`, `organisation_lifecycle_events`
- `tenant_domains` (supports `tenant_id IS NULL` solely when `domain_type = 'PLATFORM'`).

Non-superuser PostgreSQL role enforcement is provided via [`rls-role.sql`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/scripts/rls-role.sql) (`facility360_app` with `NOSUPERUSER NOBYPASSRLS`).
