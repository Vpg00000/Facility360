# FACILITY360 — Master Prompt 02 Implementation Report

**Scope:** Multi-Tenant SaaS Architecture, Organisation Management, Tenant Lifecycle, Business Hierarchy & Domain Management  
**Company:** Facility360 Technologies Private Limited  
**Product:** FACILITY360 (`360facility.com`)  

---

## 1. Completed Deliverables Summary

### Database, Schema & Non-Superuser RLS
- Updated [`schema.prisma`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/prisma/schema.prisma) keeping `Organisation` (`organisations`) as the single canonical tenant boundary.
- Extended `OrgStatus` (`DRAFT`, `PENDING_VERIFICATION`, `UNDER_REVIEW`, `ACTION_REQUIRED`, `APPROVED`, `REJECTED`, `EXPIRED`, `CLOSURE_REQUESTED`, `CLOSED`), `OrgType` (16 industry categories), and `MediaCategory` (`ORG_KYC_DOCUMENT`, `ORG_BRANDING`), plus added `KycDocumentType`, `KycDocumentStatus`, `TenantDomainType`, and `DomainVerificationStatus`.
- Added models: `BusinessUnit`, `OrganisationBranch`, `OrganisationDepartment`, `TenantDomain`, `OrganisationKycDocument`, `OrganisationLifecycleEvent`, `OrganisationRegistrationDraft`, plus `UserSession.activeTenantId`, `Organisation` profile/address/locale/branding/KYC/closure columns, `OrganisationInvitation` extended scope/revocation columns, and `Property`/`Employee` optional `businessUnitId`/`branchId`/`orgDepartmentId` links.
- Applied migration [`20261218000000_prompt02_multitenancy_lifecycle_domains_rls/migration.sql`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/prisma/migrations/20261218000000_prompt02_multitenancy_lifecycle_domains_rls/migration.sql) with `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` on all new tables plus previously uncovered tenant tables (`access_scopes`, `audit_logs`, `notification_broadcasts`, `notification_category_preferences`, `payment_webhook_events`).
- Provisioned and verified non-superuser database role `facility360_app` via [`rls-role.sql`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/scripts/rls-role.sql) (`rolsuper = false`, `rolbypassrls = false`).

### Shared Packages (`@facility360/*`)
- [`packages/shared-types/src/index.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/shared-types/src/index.ts): `ORGANISATION_TYPE_CATALOGUE` (16 categories with recommended KYC types) & lifecycle/domain/KYC enums.
- [`packages/permissions/src/index.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/permissions/src/index.ts): Added `PLATFORM_KYC_REVIEW`, `PLATFORM_DOMAINS_MANAGE`, `ORG_KYC_MANAGE`, `ORG_DOMAINS_MANAGE`, `ORG_HIERARCHY_MANAGE`, `ORG_SETTINGS_MANAGE`.
- [`packages/tenancy/src/index.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/tenancy/src/index.ts): Host normalisation, reserved slug/domain protection (`RESERVED_SLUGS`), subdomain extraction, and platform host detection (`DEFAULT_PLATFORM_BASE_DOMAIN = "360facility.com"`).
- [`packages/validation/src/index.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/validation/src/index.ts): Zod schemas for drafts, profile/branding, settings, KYC upload/review, lifecycle transitions, closure requests, business hierarchy CRUD, custom domains, and scoped invitations.

### Backend API & Workers
- [`JwtAuthGuard`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/guards/jwt-auth.guard.ts) & [`decorators.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/decorators.ts): Host header validation & mismatch rejection (`TENANT_HOST_MISMATCH`, `UNKNOWN_TENANT_HOST`, `UNVERIFIED_TENANT_DOMAIN`), revoked/expired `sid` check (`SESSION_REVOKED`), session `activeTenantId` priority, and uniform suspension/verification enforcement across routes except `@AllowRestrictedTenant()` onboarding/billing recovery endpoints.
- [`TenantDomainService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/organisations/tenant-domain.service.ts): Subdomain lifecycle provisioning, hashed DNS TXT challenges, real Node `dns/promises` `resolveTxt` verification, honest `TLS_PROVIDER_UNCONFIGURED` state when `DOMAIN_TLS_MODE` is not `PROXY_MANAGED`.
- [`AuthService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/auth.service.ts) & [`AuthController`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/auth.controller.ts): Multi-step draft save/resume/email verification, `submitForReview` onboarding mode, `/auth/tenant-context`, `/auth/switch-organisation` with session rotation, and fix for `acceptInvitation()` duplicate-role missing `AccessScope` defect.
- [`OrganisationsService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/organisations/organisations.service.ts) & [`OrganisationsController`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/organisations/organisations.controller.ts): Profile/branding/settings, KYC vault (S3 upload/magic-byte check + short-lived signed downloads), hierarchy CRUD (`BusinessUnit`, `OrganisationBranch`, `OrganisationDepartment`, `PropertyPortfolio`), member status & role/scope assignment, invitation resend/revoke, JSON export, closure request, and multi-org creation.
- [`PlatformService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/platform/platform.service.ts) & [`PlatformController`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/platform/platform.controller.ts): Onboarding queue, org inspector, KYC document review + audited download, domain activation/disable, and audited lifecycle transitions.
- [`services/background-workers/src/main.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/services/background-workers/src/main.ts): Hourly `facility360-tenant-lifecycle` BullMQ worker cleaning expired unsubmitted registration drafts.

### Frontend Web Application (`apps/web`)
- [`apps/web/lib/session.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/lib/session.tsx) & [`PortalShell.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/components/PortalShell.tsx): Server-backed `/auth/switch-organisation` switcher, live tenant branding (`--accent`, `portalTitle`), and restricted-status alert banner.
- [`apps/web/app/register/page.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/app/register/page.tsx) & [`apps/web/app/onboarding-status/page.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/app/onboarding-status/page.tsx): 4-step wizard with draft resume & verification, plus KYC submission & lifecycle history portal.
- [`OrgSettingsHierarchyPanel.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/components/OrgSettingsHierarchyPanel.tsx) & [`org-admin/page.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/app/org-admin/page.tsx): Profile & Branding, Business Hierarchy, Domains & KYC Vault, and member suspend/activate controls.
- [`PlatformReviewPanel.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/components/PlatformReviewPanel.tsx) & [`super-admin/page.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/app/super-admin/page.tsx): `Applications & KYC` review console.

---

## 2. Verification Results (Latest Post-Final-Edit Runs)

| Verification Check | Scope & Outcome |
|---|---|
| `pnpm typecheck` | **Passed** across all 12/12 workspace projects (`billing`, `shared-types`, `realtime-gateway`, `permissions`, `tenancy`, `validation`, `database`, `web`, `mobile-sdk`, `mobile`, `api`, `background-workers`) |
| `pnpm --filter @facility360/web test` | **Passed** — 4 Vitest files, **27 / 27 tests passed** (including `lib/tenancy.test.ts`) |
| `pnpm --filter @facility360/api exec jest --runInBand --forceExit` | **Passed** — **22 / 22 test suites**, **89 / 89 tests passed** (including 5 new multi-tenancy/lifecycle/hierarchy/domain/RLS E2E tests in `test/prompt02-multitenancy.e2e-spec.ts`) |
| Production Builds (`api`, `realtime-gateway`, `background-workers`, `web`) | All 4 built cleanly prior to the final non-tenant fallback tweak in `apps/web/app/onboarding-status/page.tsx` (`typecheck` re-verified clean after that edit) |
| Live Browser UI Verification (`http://localhost:3000`) | Verified `/register` (4-step wizard, 16 types), `/org-admin` (`Profile & Branding`, `Business Hierarchy`, `Domains & KYC Vault` against live PostgreSQL/API), and `/super-admin` (`Applications & KYC` tab for Universal Venguard Group) with HTTP 200 API responses and 0 console errors |

---

## 3. Known Limitations & Environment Constraints

- **SMTP Delivery:** `SMTP_HOST` is unconfigured in local development; email verification returns `deliveryStatus: "SMTP_UNCONFIGURED_DEV_PREVIEW"` honestly instead of claiming an external email was sent.
- **Custom Domain SSL/TLS:** Local environment uses `DOMAIN_TLS_MODE=UNCONFIGURED`; DNS-verified custom domains transition to `VERIFIED` (`sslStatus: "TLS_PROVIDER_UNCONFIGURED"`) until edge/CDN TLS is configured (`PROXY_MANAGED`) or activated by a Platform Admin.
- **Shadow DB Replay (`20261214224919_department_head`):** Preserved untouched per no-rewrite policy; future migrations should use `prisma migrate diff` + `prisma migrate deploy` until a clean-baseline consolidation is scheduled.
