# FACILITY360 — Role, Permission & Access Scope Audit

**Audit Baseline:** Branch `main` (`origin/main`), Commit `294df6d3ab69b4a0fb5d9b6f5692537d5d744bba`  
**Observed Permissions Package:** `91` permission constants (`packages/permissions/src/index.ts`), `22` `SYSTEM_ROLE_DEFINITIONS` (`packages/database/prisma/seed.ts`).  
**Blueprint Target:** `38` named roles across 5 tiers (`Platform` 6, `Organisation` 8, `Property` 8, `Workforce` 6, `Occupant/Customer` 10).

---

## 1. Role-by-Role Gap Matrix (38 Blueprint Roles)

Columns check all 10 Blueprint Section 6 criteria: `Code Exists`, `Seeded`, `Permissions`, `Backend Enforced`, `Scope Works`, `Frontend Nav Tailored`, `Data Filtered`, `Mobile Support`, `Automated Tests`, `Status`.

### A. Platform Tier (`Facility360 Technologies Private Limited`)

| Role Code | Exists & Seeded | Perms | Backend Guard | Scope (`PLATFORM`) | Web Nav (`/super-admin`) | Data Filtered | Mobile | Tests | Status |
|---|---|---|---|---|---|---|---|---|---|
| `PLATFORM_SUPER_ADMIN` | Yes (`L134`) | Yes (All `platform:*` except impersonation unused) | Yes (`@RequirePlatformUser`) | Yes | Shared 5-tab console | Yes | N/A | `phase1`, `phase6` | **PARTIAL** (missing onboarding wizard, system health, BullMQ monitor UI) |
| `PLATFORM_ADMIN` | Yes (`L153`) | Yes (`platform:*` except plans/entitlements/impersonate) | Yes | Yes | Shares Super Admin nav | Yes | N/A | Indirect | **PARTIAL** (same UI nav as Super Admin) |
| `BILLING_ADMIN` | **No** | Partial (`PLATFORM_BILLING_*` exist) | N/A | N/A | Missing | No | N/A | No | **NOT STARTED** |
| `CUSTOMER_SUPPORT` | **No** | Partial (`PLATFORM_SUPPORT_MANAGE`, unused `PLATFORM_SUPPORT_IMPERSONATE`) | N/A | N/A | Missing | No | N/A | No | **NOT STARTED** |
| `TECH_SUPPORT` | **No** | Partial (`PLATFORM_HEALTH_READ`) | N/A | N/A | Missing | No | N/A | No | **NOT STARTED** |
| `PLATFORM_AUDITOR` | Yes (`L165`) | Yes (`PLATFORM_ORGS_READ`, `PLATFORM_BILLING_READ`, `PLATFORM_AUDIT_READ`) | Yes | Yes | Shares `/super-admin` | Partial (no restricted audit-only view) | N/A | No | **PARTIAL** |

### B. Organisation Tier

| Role Code | Exists & Seeded | Perms | Backend Guard | Scope (`ORGANISATION` / `BU`) | Web Nav (`/org-admin`) | Data Filtered | Mobile | Tests | Status |
|---|---|---|---|---|---|---|---|---|---|
| `ORG_OWNER` | Yes (`L176`, MFA) | Yes (`*`) | Yes | `ORGANISATION` | 12-tab `/org-admin` | Tenant-isolated | No | `phase1`–`phase8`, `phaseA` | **PARTIAL** (missing Business Units, KYC, Cross-Org UVG delegation) |
| `ORG_DIRECTOR` | **No** | Missing role | No | No | Redirects to `/portal`! | No | No | No | **NOT STARTED** |
| `ORG_GM` | **No** | Missing role | No | No | Redirects to `/portal`! | No | No | No | **NOT STARTED** |
| `ORG_OPS_MANAGER` | Yes (`L259`) | Ops/Property/Inventory perms | Yes | Org/Prop | Shares all 12 `/org-admin` tabs (`403` hidden) | Mostly (PM/AI inventory leak fixed in part) | No | Indirect | **PARTIAL** |
| `ORG_FINANCE_MANAGER` | Yes (`L298`, MFA) | Finance/Contracts/Billing | Yes | Org/Prop (`phaseA` fixed) | Shares all 12 `/org-admin` tabs | Partial (P&L works; no approval limits) | No | `phase5`, `phaseA` | **PARTIAL** |
| `ORG_HR_MANAGER` | **No** | Partial (`WORKFORCE_*`) | No | No | No HR/Payroll module | No | No | No | **NOT STARTED** |
| `ORG_PROCUREMENT_MANAGER` | Yes (`L318`) | Vendor/Proc/Inventory | Yes | Org/Prop (`phaseA` fixed) | Shares all 12 `/org-admin` tabs | Partial (no RFQs / limits) | No | `phase5`, `phaseA` | **PARTIAL** |
| `ORG_CONTRACT_MANAGER` | Yes (`L334`) | Contracts/Clients/Finance view | Yes | Org/Prop | Shares all 12 `/org-admin` tabs | Yes | No | `phase5` | **PARTIAL** |

### C. Property Tier

| Role Code | Exists & Seeded | Perms | Backend Guard | Scope (`PROPERTY`) | Web Nav (`/property-admin`) | Data Filtered | Mobile | Tests | Status |
|---|---|---|---|---|---|---|---|---|---|
| `PROPERTY_MANAGER` | Yes (`L362`) | Full property ops + finance | Yes | `PROPERTY` (hardened `294df6d`) | 12-tab `/property-admin` | Fixed in `294df6d` for Finance/Proc/Prop | Partial (`SUPERVISOR` fallback) | `phase2`, `phase3`, `phaseA` | **PARTIAL** (not adapted to Building vs Warehouse vs House) |
| `FACILITY_MANAGER` | **No** (`login` checks code, unseeded) | Missing role def | No | No | Checked in `login` -> `/property-admin`, unusable without custom role | No | Mapped in `mobile-sdk` only | No | **NOT STARTED** |
| `SOCIETY_ADMIN` | Yes (`L421`) | Society ops + billing + feed mod | Yes | `PROPERTY` | Shares `/property-admin` | Yes | No | Partial | **PARTIAL** (missing elections, minutes, automated billing) |
| `COMMITTEE_MEMBER` | **No** | Missing role | No | No | Falls back to `/portal` | No | No | No | **NOT STARTED** |
| `SITE_SUPERVISOR` | Yes (`L456`) | WO/HK QA/Attendance/SOS | Yes | `PROPERTY` | Routes `/workforce` (no supervisor property tools!) | Yes | `SUPERVISOR` (`WorkforceScreen`) | `phase3`, `workflow-rules` | **PARTIAL** (misrouted away from `/property-admin` triage tools) |
| `SECURITY_SUPERVISOR` | **No** | Missing role | No | No | Redirects to `/portal`! | No | No | No | **NOT STARTED** |
| `RECEPTIONIST` | **No** | Missing role | No | No | Redirects to `/portal`! | No | Mapped `GUARD_RECEPTION` only | No | **NOT STARTED** |
| `PROPERTY_ACCOUNTANT` | **No** | Missing role | No | No | Redirects to `/portal`! | No | No | No | **NOT STARTED** |

### D. Workforce Tier

| Role Code | Exists & Seeded | Perms | Backend Guard | Scope (`PROPERTY`/`TEAM`) | Web Nav (`/workforce`) | Data Filtered | Mobile | Tests | Status |
|---|---|---|---|---|---|---|---|---|---|
| `TECHNICIAN` | Yes (`L482`) | WO execute, Asset read, Check-in | Yes | `PROPERTY` + `assignedToId` | 5-tab `/workforce` | Filtered to own WOs (`listWorkOrders`), **but** can pass `assignedToId` in PATCH! | `TECHNICIAN` (Start button missing!) | `phase3`, `phase7` | **PARTIAL** |
| `HOUSEKEEPING_STAFF` | Yes (`L496`) | HK execute, Check-in, Complaint create | Yes | `PROPERTY` | 5-tab `/workforce` (blind 1-click checklist) | Filtered | `HOUSEKEEPING` (count only, no checklist UI!) | `phase3`, `workflow-rules` | **BROKEN** |
| `SECURITY_GUARD` | Yes (`L509`) | Visitor check-in, Patrol, SOS read, Check-in | Yes | `PROPERTY` | 5-tab `/workforce` (**no visitor gate UI!**) | Yes | `GUARD_RECEPTION` (no camera QR, no gate UI) | `phase2`, `phase3` | **PARTIAL** |
| `STOREKEEPER` | Yes (`L350`) | `INVENTORY_READ/MANAGE`, `PROCUREMENT_READ`, `GRN` | Yes | `PROPERTY` | **Misrouted to `/workforce` (no inventory UI!)** | Fixed in `294df6d` | No | `phase5` | **BROKEN** |
| `DRIVER` | **No** | Missing role | No | No | Redirects to `/portal`! | No | No | No | **NOT STARTED** |
| `CONTRACTOR` | **No** | Missing role | No | No | Redirects to `/portal`! | No | No | No | **NOT STARTED** |

### E. Occupant & Customer Tier (`OccupantsService` maps `TENANT -> RESIDENT` cleanly)

| Role Code | Exists & Seeded | Perms | Backend Guard | Scope Required vs Actual | Web Nav (`/portal`) | Data Filtered | Mobile | Tests | Status |
|---|---|---|---|---|---|---|---|---|---|
| `PROPERTY_OWNER` | Yes (`L526`) | Complaints, Visitors, Own Bills, Amenities, Feed | Yes | **Assigned `PROPERTY` instead of `UNIT`!** | Residential `/portal` | **Leaks property complaints/visitor phones in `/search` & all bookings in `/amenities/bookings`** | `CUSTOMER_RESIDENT` (partial) | `phase2`, `phase7` | **BROKEN** |
| `RESIDENT` | Yes (`L551`) | Complaints, Visitors, Bills, Amenities, Feed | Yes | **Assigned `PROPERTY` instead of `UNIT`!** | Residential `/portal` | **Same `/search` & `/amenities/bookings` leak** | `CUSTOMER_RESIDENT` (partial) | `phase2`, `community-feed` | **BROKEN** |
| `TENANT` (Role) | **No** (enum in `OccupancyRole` maps to `RESIDENT`) | Shares `RESIDENT` perms | Shares `RESIDENT` | Maps to `PROPERTY` scope | Residential `/portal` | Cannot restrict owner-only notices/actions cleanly | No distinction | No | **PARTIAL** |
| `FAMILY_MEMBER` | Yes (`L573`) | Visitors, Complaints, Amenities, Feed (`delegatedPermissions` on dues) | Yes (`SocietyBillingService`) | **Assigned `PROPERTY` instead of `UNIT`!** | Residential `/portal` (dues denied works) | Bills filtered cleanly (`phase2`); `/search` still leaks! | Shares `CUSTOMER_RESIDENT` | `phase2`, `phaseA` | **PARTIAL** |
| `OFFICE_EMPLOYEE` | Yes (`L595`) | Workplace book, Visitor, Complaints, Feed | Yes | `PROPERTY` (no `DEPARTMENT` filter in workplace) | Corporate `/portal` (`OFFICE_NAV`) | Own bookings filtered; `/search` leaks complaints/visitors | `OFFICE_EMPLOYEE` (read-only desks) | `phase4` | **PARTIAL** |
| `DEPT_HEAD` | Yes (`L648`) | Workplace/Complaint/Workforce read + notice/dept views | Yes | **`JwtAuthGuard` resolves `DEPARTMENT`, services ignore `allowedDepartmentIds`!** | Corporate `/portal` | Cannot see/manage department-only employees or requests | No | `phaseA` (`allowedPropertyIds`) | **PARTIAL** |
| `OFFICE_ADMIN` | Yes (`L619`) | Workplace manage, Dept manage, Visitors, Notices | Yes | `PROPERTY` | Corporate `/portal` (`OFFICE_NAV` + `DepartmentsPanel`) | Property-scoped | No | `phase4` | **PARTIAL** |
| `EVENT_ORGANISER` | Yes (`L667`) | `EVENT_CREATE/READ/REGISTER`, `AMENITY_READ`, `FEED_POST` | Yes | `PROPERTY` | **Redirects to `/portal` with NO Event Organiser create UI!** | No | No | Indirect | **BACKEND ONLY** |
| `AMENITY_USER` | **No** | Missing role | No | No | Falls back to `/portal` | No | No | No | **NOT STARTED** |
| `VISITOR` (Pass User) | **No** role (pass record only) | N/A | Token/QR verify only | Guest token | No self-service OTP/pass page | N/A | N/A | `phase2` | **PARTIAL** |

*(Additional missing Blueprint roles outside the 38-role base list: `BUILDING_ADMIN`, `WAREHOUSE_ADMIN`, `WAREHOUSE_CLIENT`, `HOUSE_OWNER`, `HOUSE_TENANT`, `VENDOR`, `GARDENER`.)*

---

## 2. Scope Enforcement Audit Summary

1. **PostgreSQL RLS (`BYPASSRLS`):** Runtime DB user `facility360` is `rolsuper = true, rolbypassrls = true`. PostgreSQL RLS is effectively **inactive** until switched to a `NOSUPERUSER NOBYPASSRLS` application role. Plus 5 `tenant_id` tables (`access_scopes`, `audit_logs`, `payment_webhook_events`, `notification_category_preferences`, `notification_broadcasts`) have zero RLS policies.
2. **`JwtAuthGuard` Scope Gaps:**
   - Resolves `BUSINESS_UNIT`, `DEPARTMENT`, `UNIT`, `SELF` scopes into `ServerAuthContext` (`294df6d`), **but** only `allowedPropertyIds` is consumed by services — `allowedBusinessUnitIds`, `allowedDepartmentIds`, `allowedUnitIds`, and `isSelfScopedOnly` are unused across all 29 services (`unitScopeWhere`/`departmentScopeWhere` added in `scope.helper.ts` are not wired yet).
   - `OccupantsService.createOccupant` still writes `ScopeType.PROPERTY` rather than `ScopeType.UNIT`.
   - `OrganisationsService.inviteMember` allows any `ORG_MEMBERS_MANAGE` holder to invite `ORG_OWNER` (missing privilege escalation guard).
   - `WorkforceService.createEmployee` skips creating additional `AccessScope` rows if an existing `UserRoleAssignment` already has any `AccessScope` (fails multi-property reassignment).
3. **Service-Level Validation & Scope Leakage:**
   - `SearchService.search` omits `reportedById` / `invitedById` / `allowedUnitIds` checks for occupant roles -> leaks neighbour complaints & visitor phone numbers.
   - `StorageService.assertCanViewAttachment` skips `BUILDING`/`FLOOR` feed visibility checks, and `presignUpload` skips property access check before upload.
   - `WorkOrdersService.createWorkOrder` & `OperationsSecurityService` & `HousekeepingService` skip DB `tenantId`/`propertyId` foreign-key checks when caller has `allowedPropertyIds === null`.
   - `EnterpriseService.askFacility360` queries `stockBalance` across all properties and exposes operational metrics to any `PROPERTY_READ` occupant; `GET /operations-security/sos` exposes SOS alerts to any `PROPERTY_READ` user.
   - `AmenitiesService.listBookings` exposes other residents' booking records to anyone holding `AMENITY_READ` without filtering to `userId` for non-managers.
