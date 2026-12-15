# FACILITY360 — Master Prompt 04 Implementation Report

**Scope:** Complete Role Management, RBAC, ABAC, Permission Engine, Scope-Based Authorization & Access Control  
**Company:** Facility360 Technologies Private Limited  
**Product:** FACILITY360 (`360facility.com`)

---

## A. Starting State

- **Branch & Commits Verified:** Local `main` & `origin/main` at `0ce9fd8df5904b905cc14b5cfbcdd0e365c1664b`.
- **Existing Baseline Observed:**
  - `packages/permissions/src/index.ts` had 22 of 38 blueprint roles (missing `PLATFORM_BILLING_ADMIN`, `PLATFORM_CUSTOMER_SUPPORT`, `PLATFORM_TECH_SUPPORT`, `ORG_DIRECTOR`, `ORG_GM`, `ORG_HR_MANAGER`, `FACILITY_MANAGER`, `COMMITTEE_MEMBER`, `SECURITY_SUPERVISOR`, `RECEPTIONIST`, `PROPERTY_ACCOUNTANT`, `DRIVER`, `CONTRACTOR`, `TENANT`, `AMENITY_USER`, `VISITOR`).
  - `Role` editing/cloning/deactivation, assignment expiry/revocation, temporary delegations, approval authority rules, and permission caching did not exist.
  - **Observed Defects Fixed:** `OccupantsService.createOccupant` assigned `ScopeType.PROPERTY` instead of `ScopeType.UNIT`; `WorkforceService.listEmployees` lacked property scoping and skipped multi-property `AccessScope` creation; `WorkOrdersService.updateWorkOrder` allowed non-managers to pass `assignedToId`; `SearchService` leaked neighbour complaints, resident emails, and neighbour visitor phones; `AmenitiesService.listBookings` exposed all resident bookings; `OperationsSecurityService.listSosEvents` exposed SOS alerts to non-managers; `RealtimeController` used a separate subset helper lacking `BUSINESS_UNIT`/`UNIT`/`DEPARTMENT`/revocation checks.

---

## B. Architecture Decisions

- **Reused Canonical Foundations:** Kept `Organisation` as canonical tenant, extended existing `Role`, `Permission`, `RolePermission`, `UserRoleAssignment`, and `AccessScope` tables rather than building duplicate RBAC/tenancy tables.
- **Centralized Authorization Engine (`AuthorizationService`):** Single source of truth for RBAC + hierarchical scope expansion + active delegation merging + ABAC record ownership + configurable `ApprovalAuthorityRule` checks + Redis epoch-versioned permission snapshot caching (`fail closed` on Redis outage or policy error).
- **Platform vs Tenant Isolation:** Enforced explicit `isTenantAssignable = false` and `PLATFORM_` prefix blocking on tenant IAM operations, plus separate `/platform/roles` visibility.

---

## C. Database Changes

- **Schema ([`packages/database/prisma/schema.prisma`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/prisma/schema.prisma)):**
  - Expanded `ScopeType` (`BRANCH`, `PORTFOLIO`, `SITE`, `BUILDING`, `BLOCK`, `FLOOR`, `TEAM`, `ASSIGNED_RESOURCE`).
  - Added `PermissionSensitivity` enum (`NORMAL`, `SENSITIVE`, `CRITICAL`).
  - Extended `Role`, `Permission`, and `UserRoleAssignment` (`validFrom`, `validUntil`, `revokedAt`, `revokedBy`, `revocationReason`, `isActive`, `approvalLimitInr`).
  - Added `PermissionDelegation` (`permission_delegations`) and `ApprovalAuthorityRule` (`approval_authority_rules`).
- **Migration ([`20261220000000_prompt04_rbac_abac_delegations_approvals/migration.sql`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/prisma/migrations/20261220000000_prompt04_rbac_abac_delegations_approvals/migration.sql)):** Applied cleanly (`24` migrations total), with `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` + `tenant_isolation_policy` on both new tables and `facility360_app` grants re-applied via `scripts/rls-role.sql`.
- **Seed ([`packages/database/prisma/seed.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/prisma/seed.ts)):** Idempotently upserted all **105** metadata-enriched permissions across **14** modules and all **38** `SYSTEM_ROLE_DEFINITIONS`.

---

## D. Backend Implementation

- [`AuthorizationService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/auth/authorization.service.ts): Hierarchical scope resolver, Redis epoch snapshot cache (`permctx` + `permver`), ABAC `evaluateAccess`, SoD + amount-tier `checkApprovalAuthority`, `getUserAccessOverview`, and anti-escalation validator `assertCallerCanDelegateRoleOrPermissions`.
- [`JwtAuthGuard`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/guards/jwt-auth.guard.ts) & [`scope.helper.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/scope.helper.ts): Integrated `AuthorizationService` cleanly and added `assertUnitAccess`, `assertDepartmentAccess`, and `buildingScopeWhere`.
- [`RbacController`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/organisations/rbac.controller.ts), [`RbacService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/organisations/rbac.service.ts) & [`OrganisationsService`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/organisations/organisations.service.ts): Custom role edit/clone/deactivate, immutable system role protection, member scope update/revoke, User Access Overview, time-bound delegations CRUD, approval rules CRUD, and live policy evaluator.
- **Module Scope & Approval Hardening:** Remediated `OccupantsService`, `WorkforceService`, `WorkOrdersService`, `SearchService`, `AmenitiesService`, `OperationsSecurityService`, `WorkplaceService`, `ProcurementService`, `FinanceService`, `PlatformService`/`PlatformController` (`GET /platform/roles` + cache invalidation), and `RealtimeController`.

---

## E. Frontend Implementation

- [`RbacManagementPanel.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/components/RbacManagementPanel.tsx) mounted in [`apps/web/app/org-admin/page.tsx`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/app/org-admin/page.tsx):
  - Searchable/filterable Role Catalogue (System & Custom roles, user counts, permission counts).
  - Custom Role Builder / Editor & Clone workflow with 13-module Permission Matrix (`CRITICAL` / `SENSITIVE` classification badges).
  - Member Role & Hierarchical Scope Assignment + User Access Overview + Revocation.
  - Time-Bound Permission Delegations Console & Configurable Approval Authority + ABAC Decision Evaluator.
- [`auth-routing.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/lib/auth-routing.ts): Updated role-to-portal routing coverage cleanly.

---

## F. Mobile Implementation

- [`packages/mobile-sdk/src/index.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/mobile-sdk/src/index.ts): Expanded `resolveMobileExperience` for `SECURITY_SUPERVISOR`, `CONTRACTOR`, `DRIVER`, and specialist roles.
- [`apps/api/src/modules/mobile/mobile.service.ts`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/mobile/mobile.service.ts): Exposed live `permissions`, `allowedPropertyIds`, and `isAssignedResourceOnly` in `/mobile/bootstrap`; offline batch processing (`processSyncBatch`) enforces server-side permission and tenant scope revalidation per action.

---

## G. Observed Verification Results (Post-Final-Edit)

| Check / Command | Run | Suites / Files | Tests Passed | Failed | Skipped | Status |
|---|---|---|---|---|---|---|
| `pnpm typecheck` | Yes | 12 / 12 packages | — | 0 | 0 | **VERIFIED** |
| `pnpm --filter @facility360/web test` | Yes | 5 / 5 Vitest files | 29 / 29 | 0 | 0 | **VERIFIED** |
| `pnpm --filter @facility360/api exec jest --runInBand --forceExit` | Yes | 24 / 24 Jest suites (incl. `prompt04-rbac-abac.e2e-spec.ts`) | 97 / 97 | 0 | 0 | **VERIFIED** |
| `NODE_ENV=production pnpm --filter @facility360/web build && pnpm --filter @facility360/api build && pnpm --filter @facility360/realtime-gateway build && pnpm --filter @facility360/background-workers build` | Yes | 4 / 4 runnable builds (18 web routes) | — | 0 | 0 | **VERIFIED** |
| Live Browser UI Verification (`http://localhost:3000/org-admin`) | Yes | Roles & Matrix (42), Create Matrix (13 modules, 96 perms), Inspect (`FACILITY_MANAGER`), Member Overview (33 members), Delegations, Approval Authority + Evaluator (`POST /rbac/evaluate -> 201 ALLOW`) | All flows passed | 0 console / 0 network 4xx-5xx | 0 | **TESTED** |

---

## H. Security Attack Scenarios Verified

Documented in detail in [`FACILITY360_AUTHORIZATION_SECURITY_TESTS.md`](file:///Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_AUTHORIZATION_SECURITY_TESTS.md): platform vs tenant boundary rejection, auditor mutation denial, immutable system role protection, `ORG_OWNER` escalation block, non-owner granting unheld permission block, resident unit isolation (`UNIT` scope + zero neighbour search leaks), department isolation (`DEPT_HEAD`), technician WO reassignment lock, time-bound delegation expiry/revocation Redis invalidation, Segregation of Duties (`SEGREGATION_OF_DUTIES_VIOLATION`), and INR approval ceiling enforcement (`APPROVAL_AUTHORITY_DENIED`).

---

## I. Incomplete or Blocked Functionality

- **Mobile Hardware Native Runtime (`BLOCKED` in macOS CLI shell):** `apps/mobile` (`expo-secure-store` + role bootstrap) passed `tsc --noEmit` workspace typechecking and `mobile-sdk.spec.ts` unit checks; physical iOS/Android interactive UI execution was not launched in this environment (**IMPLEMENTED / TYPECHECK-VERIFIED**).
- **Non-Superuser DB Connection Switch (`INFRASTRUCTURE PREREQUISITE`):** RLS policies and `facility360_app` non-superuser role grants are applied for all new tables (`permission_delegations`, `approval_authority_rules`); local `.env` `DATABASE_URL` remains `facility360` (owner/superuser) pending **Master Prompt 05 (Database Security, RLS & Multi-Tenant Hardening)** verification.

---

## J. Key Changed Files

- Shared packages: `packages/shared-types/src/index.ts`, `packages/permissions/src/index.ts`, `packages/validation/src/index.ts`, `packages/mobile-sdk/src/index.ts`
- Database: `packages/database/prisma/schema.prisma`, `packages/database/prisma/seed.ts`, `packages/database/prisma/migrations/20261220000000_prompt04_rbac_abac_delegations_approvals/migration.sql`
- API engine & modules: `apps/api/src/modules/auth/authorization.service.ts`, `apps/api/src/common/guards/jwt-auth.guard.ts`, `apps/api/src/common/scope.helper.ts`, `apps/api/src/modules/organisations/{organisations.service.ts,rbac.service.ts,rbac.controller.ts}`, `apps/api/src/modules/realtime/realtime.controller.ts`, `apps/api/src/modules/occupants/occupants.service.ts`, `apps/api/src/modules/workforce/workforce.service.ts`, `apps/api/src/modules/work-orders/work-orders.service.ts`, `apps/api/src/modules/search/search.service.ts`, `apps/api/src/modules/amenities/amenities.service.ts`, `apps/api/src/modules/operations-security/operations-security.service.ts`, `apps/api/src/modules/workplace/workplace.service.ts`, `apps/api/src/modules/procurement/procurement.service.ts`, `apps/api/src/modules/finance/finance.service.ts`, `apps/api/src/modules/platform/{platform.service.ts,platform.controller.ts}`, `apps/api/src/modules/mobile/mobile.service.ts`, `apps/api/src/app.module.ts`
- Web UI: `apps/web/components/RbacManagementPanel.tsx`, `apps/web/app/org-admin/page.tsx`, `apps/web/lib/{auth-routing.ts,auth-routing.test.ts}`
- Tests & Docs: `apps/api/test/prompt04-rbac-abac.e2e-spec.ts` + 10 architecture/matrix/test/report files in `docs/`

---

## K. Overall Status

**OVERALL STATUS: VERIFIED** *(Database Schema, 38-Role & 105-Permission Catalogue, RBAC/SBAC/ABAC Engine, Scope Remediation, Web IAM Console & Security Tests verified; Physical Native Mobile UI pending Expo device runtime).*
