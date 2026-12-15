# FACILITY360 — Complete Codebase Audit & Master Product Blueprint Mapping

**Audit Baseline:** Branch `main` (`origin/main`), Commit `294df6d3ab69b4a0fb5d9b6f5692537d5d744bba`  
**Audit Date:** 2026-12-15  
**Auditor:** Principal Software Architect / CTO / Senior Full-Stack Engineer / Database Architect / SaaS Security Architect / Product Manager / QA Lead  
**Audit Type:** Code-First Baseline — No Runtime Modifications

---

## 1. Repository Structure Summary

| Category | Count / Details |
|---|---|
| **Root Workspace** | Monorepo (`pnpm` workspace) with 3 apps, 7 shared packages, 2 services |
| **Apps** | `api` (NestJS), `web` (Next.js 15 App Router), `mobile` (Expo/React Native) |
| **Packages** | `database` (Prisma + Seed), `permissions`, `tenancy`, `validation`, `shared-types`, `billing`, `mobile-sdk` |
| **Services** | `background-workers` (BullMQ), `realtime-gateway` (Socket.IO) |
| **Database Models** | 106 Prisma models, 45 enums, ~3,100 lines schema |
| **API Controllers** | 29 modules with 30 controllers |
| **Frontend Pages** | 10 Next.js route groups (super-admin, org-admin, property-admin, portal, workforce, login, register, accept-invite, settings, root) |
| **Mobile Screens** | 2 screens (`WorkforceScreen`, `CustomerScreen`) in unified Expo app |
| **Automated Tests** | 18 E2E test suites (Jest + Supertest), 0 Playwright browser tests |
| **CI/CD** | Single GitHub Actions workflow (`.github/workflows/ci.yml`) |
| **Docs** | 18 markdown audit/status documents in `/docs`, plus `/docs/spec` & `/docs/operations` |

---

## 2. Current Implementation Summary

### What Exists & Works (Tested / Verified)

| Area | Evidence |
|---|---|
| **Multi-tenant isolation (JWT + middleware)** | `JwtAuthGuard` resolves `activeTenantId`, `allowedPropertyIds`, scopes; `phase1.e2e-spec.ts` proves UVG vs Horizon cross-tenant blocking |
| **Authentication & MFA** | Argon2 password hashing, TOTP MFA with recovery codes, session rotation, `auth.service.ts:194-325` |
| **Role-based permissions** | 91 permissions, 22 seeded system roles, 5 tiers, `packages/permissions/src/index.ts` |
| **Property hierarchy** | Portfolio → Property → Site → Tower → Building → Floor → Unit, `PropertySite`/`Tower` models exist |
| **Core facility ops** | Work Orders (CRUD, checklists, evidence, verification), Housekeeping (zones, logs, QA), Complaints, Visitors (QR pre-reg, check-in/out), Assets, Preventive Maintenance (time-based + `pm-sweep` worker) |
| **Office/Workplace** | Desks, Meeting Rooms (double-book prevention), Parking, Departments, Workplace Requests, `phase4.e2e-spec.ts` |
| **ERP (Procurement/Inventory/Finance)** | PO→GRN→Stock, Vendors, GST invoices, Credit/Debit Notes, Balanced Journals, Property/Client P&L, `phase5.e2e-spec.ts` |
| **Society Billing** | Maintenance Bills + Receipts with row locking, `phase2.e2e-spec.ts` |
| **Community** | Feed (photos/videos/birthdays/moderation/reports), Events (capacity, waitlist), Polls, Amenities (slot lock), Notices |
| **Security** | Patrol QR, SOS, Patrol Checkpoints, Patrol Logs |
| **Utilities/IoT** | Meter readings, z-score anomaly detection, Recharts |
| **AI/BI** | `askFacility360` deterministic SQL summaries + `AiInsightLog` |
| **Storage** | S3 presign → PUT → confirm → signed GET, magic-byte validation |
| **Notifications** | In-app inbox, category preferences, admin broadcasts, Socket.IO gateway |
| **DPDP Privacy** | Export, tenant-scoped erasure request/approve/reject/execute with SoD, global anonymisation (platform-only) |
| **Search** | Unified search with tenant/property filtering |
| **Mobile** | Offline queue (`idempotencyKey`), geo/manual attendance, patrol scan, work order submission, visitor invite, complaints, SOS |

---

## 3. Complete Gap Matrix — Master Product Blueprint vs Implementation

### Status Definitions (Strictly Enforced)
- **VERIFIED**: DB + API + RBAC + UI/Mobile + automated tests PASS + live runtime execution verified per role
- **TESTED**: End-to-end across DB, API, RBAC, UI, automated unit/E2E tests pass (pending live UAT per role)
- **IMPLEMENTED**: Full schema + backend + frontend exists, lacks sufficient automated/runtime failure-path verification
- **PARTIAL**: Core slice works, but required blueprint workflows, role filters, CRUD, approval rules, or UI bindings missing
- **BROKEN**: Code exists but fails due to security bypass, race condition, DB constraint, runtime crash, or blocking config
- **BACKEND ONLY**: Schema + API endpoints exist with no Web/Mobile UI consumer
- **FRONTEND ONLY**: UI controls/forms exist without runtime backend execution or enforcement
- **DATABASE ONLY**: Prisma models/enums exist with no backend service or frontend implementation
- **NOT STARTED**: Absent from schema, backend, and frontend
- **BLOCKED**: Depends on external credentials, hardware adapters, or prior architectural prerequisite

### Priority Classification
- **P0**: Critical security, data exposure, tenant isolation, financial correctness, destructive data-integrity risks
- **P1**: Broken core workflows, authentication, account activation, permissions, critical API failures, missing essential operations
- **P2**: Major incomplete product modules and missing business workflows
- **P3**: UI/UX enhancements, analytics improvements, convenience features, optimisation

---

### 3.1 Master Architecture Capabilities (Blueprint Section 4)

| ID | Capability | Status | Priority | Evidence & Key Findings |
|---|---|---|---|---|
| **ARCH-A** | Independent SaaS customer organisations | **PARTIAL** | P0 | `Organisation` + JWT + `withTenant()` works (`phase1.e2e-spec.ts`), **but** DB connects as superuser (`rolsuper=true, rolbypassrls=true`), 5 `tenant_id` tables lack RLS policies, omitting `X-Tenant-Id` skips org suspension check (`jwt-auth.guard.ts:124`), Cross-Org UVG delegation absent. |
| **ARCH-B** | Multiple businesses & departments within one org | **PARTIAL** | P2 | `PropertyPortfolio`, `OfficeDepartment` exist; `JwtAuthGuard` resolves `BUSINESS_UNIT`/`DEPARTMENT` scopes into `allowedPropertyIds`, **but** no Portfolio/Business Unit/Branch CRUD UI or API, `Employee.department` is plain `VarChar(80)` string, services do not filter by `allowedDepartmentIds`. |
| **ARCH-C** | Multiple properties across different cities & states | **TESTED** | P2 | `Property` supports `city`, `state`, `country`, `postalCode`, `timezone`, GST intra/inter-state; scoped in `property-admin` & `org-admin`; `WorkOrdersService`/`HousekeepingService` lack DB property ownership checks for org admins. |
| **ARCH-D** | Multiple buildings, towers, floors, units & work areas | **PARTIAL** | P2 | `Building`, `Floor`, `Unit`, `ParkingSpace`, `HousekeepingZone`, `OfficeWorkstation`, `MeetingRoom` work; `PropertySite`/`Tower` are **DATABASE ONLY** (no API/UI); Warehouse zones/racks/bins and House rooms/zones **NOT STARTED**. |
| **ARCH-E** | Separate property managers & facility managers | **PARTIAL** | P1 | `PROPERTY_MANAGER`, `SOCIETY_ADMIN`, `SITE_SUPERVISOR` exist; `FACILITY_MANAGER`, `SECURITY_SUPERVISOR`, `RECEPTIONIST`, `PROPERTY_ACCOUNTANT` are **NOT STARTED** in permissions/seed (causing fallback to `/portal` or misrouting on login). |
| **ARCH-F** | Different residents, owners, tenants & occupants | **BROKEN** | P0 | `OccupantsService.createOccupant` creates `ACTIVE` users with unreadable random passwords and no activation/reset path, assigns `ScopeType.PROPERTY` instead of `ScopeType.UNIT` (`occupants.service.ts:150-151`), leaking other units' complaints and visitor phone numbers via `SearchService`. |
| **ARCH-G** | Large workforces with distinct job roles & permissions | **PARTIAL** | P1 | `TECHNICIAN`, `HOUSEKEEPING_STAFF`, `SECURITY_GUARD`, `STOREKEEPER` exist; **`Employee.userId` global `@unique` blocks multi-org employment**, no activation flow, no Leave/Overtime/Rosters/Training/Payroll exports, `/workforce` lacks property selector. |
| **ARCH-H** | Multiple external vendors & contractors | **PARTIAL** | P2 | Internal `Vendor` CRUD + POs work; no Vendor login role, external contractor portal, SLA/document expiry alerts, or 3-way invoice matching. |
| **ARCH-I** | Different property categories & adapted workflows | **PARTIAL** | P2 | `PropertyCategory` enum exists; Portal switches Residential/Office navs only; Property Admin shows identical 12-tab console regardless of property type; Warehouse/House/Hospitality/Healthcare/Education workflows **NOT STARTED**. |
| **ARCH-J** | Independent subscriptions, billing, branding & integrations | **PARTIAL** | P0 | `SubscriptionPlan`, Razorpay checkout/webhook, `EntitlementService` exist; **critical SaaS billing flaws** (free add-ons via `POST /subscriptions/addons`, `payment.failed` bricking active subs, missing amount guard), unapplied `brandingJson` (`FRONTEND ONLY`), metadata-only Integrations (`"CONNECTED"` without real provider tests). |
| **ARCH-K** | Central FACILITY360 Super Admin platform | **PARTIAL** | P1 | `/super-admin` manages org status, plans, overrides, support tickets, audit logs; missing 3 of 6 Platform Employee roles (`BILLING_ADMIN`, `CUSTOMER_SUPPORT`, `TECH_SUPPORT`), consented support impersonation (`PLATFORM_SUPPORT_IMPERSONATE` unused), onboarding wizard, BullMQ health monitor, global config UI. |
| **ARCH-L** | Customer web portals, management dashboards & mobile apps | **PARTIAL** | P1 | 10 Next.js pages + 1 unified Expo mobile app work on happy paths; **mobile missing camera QR scan** (`expo-camera` unused), push device registration (`expo-notifications` unused), housekeeping checklists, org switching, MFA input, resident billing/feed/bookings; web pages swallow errors via `.catch(() => [])`. |

---

### 3.2 Core 24 Modules Matrix (Blueprint Part 11)

| Module | Name | Status | Priority | DB / Backend / Auth / UI / Test Reality Check |
|---|---|---|---|---|
| **M01** | Organisation & Customer Management | **PARTIAL** | P1 | Org profile read, member list, invites (`accept-invitation` in `294df6d`), clients CRUD work; missing Branches/Business Units CRUD, Org GSTIN/profile `PATCH`, Org KYC documents, `INVITED` user activation emails, UVG cross-org delegation. |
| **M02** | Property & Building Management | **PARTIAL** | P1 | Property/Building/Floor/Unit creation + `PropertyManager` scope hardening (`294df6d`) pass tests; missing `PATCH`/`DELETE`, `PropertySite` & `Tower` CRUD (`DATABASE ONLY`), Rooms/Zones, Property Documents UI, Move-In/Out approvals. |
| **M03** | Resident & Occupant Management | **BROKEN** | P0 | Occupant listing & `FAMILY_MEMBER` dues delegation work; **broken by `createOccupant` random passwords** (`ACTIVE` with no invite link), `ScopeType.PROPERTY` granting property-wide search access to other flats' data, no Move-Out / vehicle / domestic helper lifecycle. |
| **M04** | Visitor Management | **PARTIAL** | P1 | Pre-reg QR invites, verify & gate check-in/out pass E2E (`phase2.e2e-spec.ts`); leaks property-wide visitor phones to residents in `SearchService`, no walk-in/OTP verification, delivery/courier log, blacklist, or Guard Gate screen in `/workforce` & Mobile. |
| **M05** | Helpdesk & Complaints | **PARTIAL** | P1 | Creation, status transitions (`workflow-rules`), comments backend, attachments (`MediaPicker`/`MediaGallery`), CSV export pass tests; `/search` leaks all property complaints to any resident, `/complaints/:id/comments` has no UI thread, web uses `window.prompt` for resolution. |
| **M06** | Technical Maintenance & Work Orders | **PARTIAL** | P1 | WO creation, start, checklist, evidence upload, supervisor verification pass E2E; `WorkOrdersService` lacks DB validation on `complaintId`/`assetId`/`assignedToId`, allows technician reassignment & manager self-verification, no spare-parts issue link to stores. |
| **M07** | Preventive Maintenance | **PARTIAL** | P1 | Time-based `MaintenanceSchedule` + `pm-sweep` BullMQ worker work (`phase3`); missing UI to create PM schedules (`POST /work-orders/pm/schedules` is `BACKEND ONLY`), non-atomic concurrency (`FOR UPDATE` missing), no meter-based triggers or breakdown analytics. |
| **M08** | Housekeeping | **PARTIAL** | P1 | Zones, logs, QA scoring work in API; `/property-admin` lacks create-zone UI, `/workforce` checks all items in 1 click (violates no-auto-complete rule), Mobile hides checklists completely, backend allows verifying `PENDING` logs & self-verification without audit log. |
| **M09** | Workforce & HR | **BROKEN** | P1 | Geo/Manual attendance, shifts, `workforce/page.tsx` check-in/out pass E2E; **`Employee.userId` global `@unique` blocks multi-org employment**, no activation flow for new employees, no Leave / Overtime / Rosters / Training / Payroll exports, `/workforce` lacks property selector. |
| **M10** | Asset Management | **PARTIAL** | P2 | Asset register & QR lookup work (`phase3`); missing edit/retire CRUD, camera QR scanning (manual text input only), warranty/AMC expiry alerts, depreciation, transfers, disposal workflows. |
| **M11** | SLA & Contract Management | **PARTIAL** | P2 | `SlaPolicy` & `ServiceContract` creation work in backend; SLA policies have no UI in `/property-admin`, no automated SLA timer/escalation worker, no penalty engine, no contract renewal reminders or cross-org UVG contract delegation. |
| **M12** | Vendor Management | **PARTIAL** | P2 | `Vendor` list/create in `OrgErpTabs`; missing edit/suspend/documents/compliance expiry, bank details with masked access, RFQs, vendor ratings, Vendor Login Portal (`NOT STARTED`). |
| **M13** | Procurement & Inventory | **PARTIAL** | P1 | PO create → approve → GRN → Stock balance → Stock issue pass E2E (`phase5`); **Store/Item creation & Stock Movements UI missing** (`OrgErpTabs`), `STOREKEEPER` routes to `/workforce` with zero inventory UI, missing PRs/RFQs/3-way match/cycle counts/stock transfers/monetary limits. |
| **M14** | Finance & Accounting | **PARTIAL** | P0 | GST calculation, Quotations, Immutable Invoices, Credit/Debit Notes, Balanced Journals, Property/Client P&L pass E2E (`phase5`); missing UI for Cost Centres, Tax Rules, Quotations, Draft/Void Invoice, missing `CREDIT` note cap vs invoice total (`markInvoicePaid` ignores notes), no Bank Reconciliation or Vendor AP bills. |
| **M15** | Maintenance Billing | **PARTIAL** | P0 | Society `MaintenanceBill` + `MaintenanceReceipt` row lock works (`phase2`); `POST /society-billing/bills/:id/pay` allows any resident to mark own bill `PAID` with unverified `UPI-${Date.now()}` synthetic refs; no recurring monthly billing generator, late-fee job, or Razorpay checkout. |
| **M16** | Office & Workplace Management | **TESTED** | P2 | Desks, Meeting Rooms (double-book lock), Parking, Departments (`DepartmentsPanel`), Directory, Workplace Requests pass `phase4.e2e-spec.ts` + Vitest; missing admin UI to add Desks/Rooms, QR desk check-in, Mailroom, Lost & Found, Mobile booking actions. |
| **M17** | Events & Community | **PARTIAL** | P0 | Notices, Polls, Events (`PENDING_APPROVAL`→`PUBLISHED`→Check-in), Social Feed (Photos, **Videos**, **Birthdays**, Moderation, Reports) pass tests; **Critical:** paid event concurrency bug ignores `PENDING` seats in `registerForEvent` & unverified payment refs/auto-refunds; missing Draft→Submit UI & Multi-choice Poll UI. |
| **M18** | Amenities & Reservations | **BROKEN** | P0 | `FOR UPDATE` single-slot lock & ownership cancel guard (`294df6d`) pass tests; **`bookSlot` ignores `amenity.capacity` (`>1` fails), allows unpaid `PENDING` holds to block slots indefinitely, unverified manual payment refs, and unvalidated auto-refunds on cancel**. |
| **M19** | Security & Incidents | **BROKEN** | P1 | Patrol QR scan & SOS APIs exist (`phase3`); **`GET /operations-security/sos` only requires `PROPERTY_READ` (any resident can read all SOS incidents)**, `/portal` "Emergency SOS Ready" badge is non-clickable, Patrol Checkpoints have no UI in `/property-admin`, guard rosters/shift handovers missing, no `facility360:sos` Redis publish. |
| **M20** | Utilities & Building Operations | **PARTIAL** | P2 | `UtilityMeterReading` + z-score anomaly detection + Recharts chart work (`phase8`); accepts unauthenticated `SMART_METER_IOT` from any `WORK_ORDER_READ` user, missing unit sub-metering/utility billing, STP/DG/Water/Solar specialised logs. |
| **M21** | Document Management | **PARTIAL** | P2 | S3 `MediaAttachment` presign→PUT→confirm→signed GET with magic-byte validation works (`storage.e2e-spec.ts`); **missing `BUILDING`/`FLOOR` feed visibility check in `assertCanViewAttachment`**, missing general Document DMS folders, versioning, expiry alerts, ACL sharing, malware scanning. |
| **M22** | Communication & Notifications | **PARTIAL** | P1 | In-app inbox, category preferences, admin broadcasts, Socket.IO gateway work (`phase10`); **Email/SMS/WhatsApp/Push are `BLOCKED` / unimplemented** (`SKIPPED_UNCONFIGURED`, no BullMQ delivery worker); `settings` category matrix sticks on loading if API fails; missing template CRUD UI. |
| **M23** | Customer Support | **PARTIAL** | P2 | Tenant ticket creation & Super Admin status resolve work (`phase6`); `super-admin` hardcodes `"Resolved by Facility360 Platform Engineering."`, no comment thread UI (`POST /support/tickets/:id/comments` is `BACKEND ONLY`), no FAQ/KB module. |
| **M24** | AI & Business Intelligence | **PARTIAL** | P1 | `askFacility360` + `AiInsightLog` + Recharts + CSV exports work (`phase8`); **`POST /enterprise/ai/ask` only checks `PROPERTY_READ` (leaks open complaints, overdue WOs, PMs to residents) and leaks cross-property low-stock inventory**; deterministic SQL rules only (no real LLM), no PDF/XLSX/scheduled reports. |

---

### 3.3 Additional Blueprint Capabilities (Prompt 01 Sections 8, 10, 12)

| Capability | Status | Priority | Notes |
|---|---|---|---|
| **Tenant Subdomains & Custom Domains** | **FRONTEND ONLY** | P1 | `customDomain` stored in `brandingJson`; no `TenantDomain` table, hostname middleware, DNS verification, or runtime `brandingJson` styling. Reserved slug blocklist added in `294df6d`. |
| **Cross-Org UVG Service Provider Delegation** | **NOT STARTED** | P0 | Required by Blueprint Part 9 (`ABC Residency` ↔ `UVG` contract delegation without mixing tenant records). |
| **Forgot Password / Reset / Email & Phone OTP** | **NOT STARTED** | P1 | Blocking issue whenever `createOccupant` or `createEmployee` creates accounts without invite links. |
| **Session List, Remote Revocation & Login History UI** | **NOT STARTED** | P1 | Plus **`JwtAuthGuard` does not enforce `UserSession.revokedAt`**, leaving logged-out JWTs valid for up to 15 min on REST! |
| **Warehouse & Industrial WMS + 3PL Client Portal** | **NOT STARTED** | P2 | Only `UnitType.WAREHOUSE_BAY`, `PropertyCategory.INDUSTRIAL`, and generic FM stores exist. |
| **House / Villa Private Property Pack** | **NOT STARTED** | P2 | No Home Owner/Family/House Tenant tailored portal, room appliances, domestic staff schedules, or household budget. |
| **Hospitality / Healthcare / Education Verticals** | **NOT STARTED** | P3 | `HOSPITALITY` org/property enums exist; zero guest/patient/campus workflows. |
| **Lease & Rental Management / Move-In & Out NOC** | **NOT STARTED** | P2 | No lease agreements, rent escalation schedules, security deposit ledger, or lift/clearance NOC workflow. |
| **Monetary Approval Limits & Separation of Duties** | **NOT STARTED** | P1 | Required on Purchases, Expenses, Invoices, Contracts, Stock Adjustments, and Work Orders. |
| **Consented Platform Support Impersonation** | **NOT STARTED** | P1 | `PLATFORM_SUPPORT_IMPERSONATE` key exists in `packages/permissions`; unassigned and unimplemented. |
| **Mailroom / Parcels & Lost-and-Found** | **NOT STARTED** | P2 | Listed in Office & Society blueprints; zero schema/API/UI. |
| **Fleet, Vehicles, Uniforms, Staff Training, Insurance** | **NOT STARTED** | P2 | Listed in Blueprint Parts 11 & 12; zero schema/API/UI. |
| **CI/CD & Production DB Security Posture** | **BROKEN** | P0 | CI connects as superuser `facility360` (`rolbypassrls=true`), `s3mock` health check uses `curl -f`, migration `20261214224919` is out-of-order (breaks clean `migrate deploy`), and CI has zero Playwright browser tests. |
| **Project & Capital Works Management** | **NOT STARTED** | P2 | Blueprint Part 12.1 — zero schema/API/UI. |
| **Equipment & Machinery IoT Monitoring** | **NOT STARTED** | P2 | Blueprint Part 12.4 — `IntegrationConnection` metadata only, no sensor ingestion pipeline. |
| **Lift / Vertical Transportation Management** | **NOT STARTED** | P2 | Blueprint Part 12.5 — `Asset.category="LIFT"` only, no specialised register. |
| **Water & STP Management** | **NOT STARTED** | P2 | Blueprint Part 12.6 — zero schema/API/UI. |
| **Generator & Electrical Management** | **NOT STARTED** | P2 | Blueprint Part 12.7 — zero schema/API/UI. |
| **Fire & Emergency Management** | **NOT STARTED** | P2 | Blueprint Part 12.8 — `SosEvent` + `PatrolCheckpoint` only, no equipment register/drill scheduler. |
| **Digital Notice Boards & Kiosks** | **NOT STARTED** | P2 | Blueprint Part 12.11 — zero schema/API/UI. |
| **Insurance & Risk Management** | **NOT STARTED** | P2 | Blueprint Part 12.13 — zero schema/API/UI. |
| **Mobile Offline Operations** | **PARTIAL** | P2 | `MobileSyncReceipt` + offline queue + `idempotencyKey` exist; missing conflict resolution UI, failed-sync alerts, audit of offline submissions. |

---

## 4. Role & Permission Audit Summary (38 Blueprint Roles)

| Tier | Role | Status | Critical Gap |
|---|---|---|---|
| **Platform** | `PLATFORM_SUPER_ADMIN` | PARTIAL | Missing onboarding wizard, system health, BullMQ monitor UI |
| | `PLATFORM_ADMIN` | PARTIAL | Same UI nav as Super Admin |
| | `BILLING_ADMIN` | NOT STARTED | Role code missing |
| | `CUSTOMER_SUPPORT` | NOT STARTED | Role code missing |
| | `TECH_SUPPORT` | NOT STARTED | Role code missing |
| | `PLATFORM_AUDITOR` | PARTIAL | No restricted audit-only view |
| **Organisation** | `ORG_OWNER` | PARTIAL | Missing Business Units, KYC, Cross-Org UVG delegation |
| | `ORG_DIRECTOR` | NOT STARTED | Role code missing, redirects to `/portal` |
| | `ORG_GM` | NOT STARTED | Role code missing, redirects to `/portal` |
| | `ORG_OPS_MANAGER` | PARTIAL | Shares all 12 `/org-admin` tabs (403 hidden), PM/AI inventory leak partially fixed |
| | `ORG_FINANCE_MANAGER` | PARTIAL | No approval limits |
| | `ORG_HR_MANAGER` | NOT STARTED | No HR/Payroll module |
| | `ORG_PROCUREMENT_MANAGER` | PARTIAL | No RFQs / monetary limits |
| | `ORG_CONTRACT_MANAGER` | PARTIAL | Works but no contract renewal reminders |
| **Property** | `PROPERTY_MANAGER` | PARTIAL | Not adapted to Building vs Warehouse vs House |
| | `FACILITY_MANAGER` | NOT STARTED | Unseeded, checked in login but unusable |
| | `SOCIETY_ADMIN` | PARTIAL | Missing elections, minutes, automated billing |
| | `COMMITTEE_MEMBER` | NOT STARTED | Redirects to `/portal` |
| | `SITE_SUPERVISOR` | PARTIAL | Misrouted to `/workforce` (no property triage tools) |
| | `SECURITY_SUPERVISOR` | NOT STARTED | Redirects to `/portal` |
| | `RECEPTIONIST` | NOT STARTED | Redirects to `/portal` |
| | `PROPERTY_ACCOUNTANT` | NOT STARTED | Redirects to `/portal` |
| **Workforce** | `TECHNICIAN` | PARTIAL | Can pass `assignedToId` in PATCH (self-reassignment), Start button missing in mobile |
| | `HOUSEKEEPING_STAFF` | BROKEN | Blind 1-click checklist (violates no-auto-complete), mobile hides checklists |
| | `SECURITY_GUARD` | PARTIAL | No visitor gate UI in `/workforce` or mobile, no camera QR |
| | `STOREKEEPER` | BROKEN | Misrouted to `/workforce` with zero inventory UI |
| | `DRIVER` | NOT STARTED | Redirects to `/portal` |
| | `CONTRACTOR` | NOT STARTED | Redirects to `/portal` |
| **Occupant** | `PROPERTY_OWNER` | BROKEN | Assigned `PROPERTY` instead of `UNIT` scope, leaks complaints/visitor phones |
| | `RESIDENT` | BROKEN | Same scope leak, same `/search` & `/amenities/bookings` leak |
| | `TENANT` | PARTIAL | Maps to `RESIDENT` perms, cannot restrict owner-only actions |
| | `FAMILY_MEMBER` | PARTIAL | Assigned `PROPERTY` instead of `UNIT`, `/search` leaks |
| | `OFFICE_EMPLOYEE` | PARTIAL | No `DEPARTMENT` filter in workplace services |
| | `DEPT_HEAD` | PARTIAL | Services ignore `allowedDepartmentIds` |
| | `OFFICE_ADMIN` | PARTIAL | Property-scoped only |
| | `EVENT_ORGANISER` | BACKEND ONLY | Redirects to `/portal` with NO create UI |
| | `AMENITY_USER` | NOT STARTED | Redirects to `/portal` |
| | `VISITOR` | PARTIAL | Pass record only, no self-service OTP/pass page |

---

## 5. Critical Security & Payment Risks (P0/P1)

| Risk ID | Priority | Vulnerability | Location | Impact |
|---|---|---|---|---|
| **SEC-01** | P0 | Database Superuser (`rolbypassrls=true`) bypassing PostgreSQL RLS | `infra/docker-compose.yml:7`, `.github/workflows/ci.yml:81`, live PG role `facility360` | All tenant isolation depends on application-layer `where: { tenantId }` — any query omission exposes cross-tenant data. 5 tables have zero RLS policies. |
| **SEC-02** | P0 | Revoked sessions remain accepted on REST API (`sid` unchecked) | `jwt-auth.guard.ts:74-101` vs `auth.service.ts:348-385, 515-529` | After logout/refresh/MFA disable, old Bearer tokens valid for 15 min. |
| **SEC-03** | P0 | Suspended/Cancelled Organisation bypass when `X-Tenant-Id` omitted | `jwt-auth.guard.ts:124-126` | Defaults to `user.memberships[0]` without checking org status. |
| **SEC-04** | P0 | Realtime `roomToken` accepted as full REST Bearer token | `realtime.controller.ts:87-99` & `jwt-auth.guard.ts:52` | Same `JWT_ACCESS_SECRET`, `JwtAuthGuard` ignores `payload.scope`. |
| **SEC-05** | P0 | Resident cross-unit PII & complaint exposure (`PROPERTY` scope + `/search` + `AI`) | `occupants.service.ts:149-152`, `search.service.ts:81-97`, `enterprise.controller.ts:62-70`, `operations-security.controller.ts:77-85` | Any resident reads neighbours' complaints, visitor phones, SOS alerts, cross-property low stock via AI. |
| **SEC-06** | P0 | Feed media `BUILDING`/`FLOOR` visibility bypass | `storage.service.ts:714-770` | `assertCanViewAttachment` allows `PUBLISHED` attachments across property without building/floor checks. |
| **SEC-07** | P1 | Broken migration order blocking fresh clean DB deploy | `migrations/20261214224919_department_head/migration.sql` | Alters/drops objects from `20261216110000_remediation_stage1_security`, `migrate deploy` fails on blank PG. |
| **SEC-08** | P1 | Missing account activation / password reset & multi-org employee crash | `occupants.service.ts:100`, `workforce.service.ts:69,123` | Admin-created users get inaccessible random passwords + `ACTIVE` status; `Employee.userId` global `@unique` crashes multi-tenant hiring. |
| **SEC-09** | P1 | Web auth tokens stored in `localStorage` without strict CSP | `web/lib/session.tsx:61-63`, `next.config.ts:23` | XSS token exfiltration risk (pending `__Host-` `httpOnly` cookie migration + CSRF + nonce CSP). |
| **PAY-01** | P0 | SaaS Add-Ons activated free without checkout | `saas.service.ts:304-354` (`activateAddon`) | Paid add-ons enabled without any payment order/transaction/invoice. |
| **PAY-02** | P0 | Razorpay webhook state corruption & missing amount check | `saas.service.ts:487-575` | `payment.failed` bricks active subs, `refund.*` unhandled, no row lock on concurrent webhook race. |
| **PAY-03** | P0 | Paid events concurrent overbooking & unverified payment refs | `community.service.ts:342-493` | `registerForEvent` excludes `PENDING` seats → unlimited concurrent registrations; auto-refunds without gateway. |
| **PAY-04** | P0 | Amenity self-reported payments, ignored capacity & fake refunds | `amenities.service.ts:88-220` | Any user marks `PAID` with 3-char ref; `bookSlot` ignores `amenity.capacity`; unpaid holds block slots forever. |
| **PAY-05** | P0 | Resident maintenance bill self-settlement (`UPI-${Date.now()}`) | `society-billing.service.ts:150-245` | `POST /bills/:id/pay` requires only `PROPERTY_READ`, marks bills `PAID` with synthetic refs. |
| **PAY-06** | P0 | Unbounded ERP credit notes & settlement mismatch | `finance.service.ts:598-750` | Credit notes exceed invoice total; `markInvoicePaid` ignores applied notes; dangerous `onDelete: Cascade` on financial FKs. |
| **PAY-07** | P1 | Missing monetary approval limits & payment idempotency | `schema.prisma`, `procurement.service.ts`, `finance.service.ts` | Flat boolean permissions; no `Idempotency-Key` middleware on financial mutations. |

---

## 6. Database Architecture Gaps

| Gap | Severity | Details |
|---|---|---|
| **Superuser DB Role** | P0 | `facility360` is `rolsuper=true, rolbypassrls=true` — RLS ineffective |
| **Missing RLS Policies (5 tables)** | P0 | `access_scopes`, `audit_logs`, `payment_webhook_events`, `notification_category_preferences`, `notification_broadcasts` |
| **`Employee.userId` global `@unique`** | P1 | Blocks multi-org employment — must be `@@unique([tenantId, userId])` |
| **Financial FKs with `onDelete: Cascade`** | P0 | `Invoice`, `JournalEntry`, `MaintenanceBill` cascade deletes destroy audit trail |
| **Missing `TenantDomain` table** | P1 | Subdomain/custom domain routing not implemented |
| **Missing Warehouse WMS tables** | P2 | Zones, racks, aisles, shelves, bins, docks, yards, batch/serial tracking |
| **Missing House/Villa tables** | P2 | Rooms, zones, appliances, domestic staff schedules |
| **Missing Lease/Rental tables** | P2 | Lease agreements, rent schedules, deposits, move-in/out inspections |
| **Missing Fleet/Vehicle tables** | P2 | Vehicles, fuel logs, inspections, trips, documents |
| **Missing Uniform/Equipment Issue tables** | P2 | Issue/return history, replacement requests |
| **Missing Training/Certification tables** | P2 | Training programs, assessments, expiry tracking |
| **Missing Mailroom/Courier tables** | P2 | Packages, notifications, OTP handover, outgoing records |
| **Missing Lost & Found tables** | P2 | Lost/found items, claim verification, handover records |
| **Broken migration order** | P1 | `20261214224919` out of sequence, breaks clean `migrate deploy` |

---

## 7. API ↔ UI Connectivity Gaps

| Frontend Screen / Action | Backend Endpoint | Status | Gap |
|---|---|---|---|
| `/super-admin` (all tabs) | `/platform/*` | CONNECTED | Works but missing Platform Employee role UIs |
| `/org-admin` (12 tabs) | `/organisations/*`, `/properties/*`, `/finance/*`, `/procurement/*`, `/inventory/*`, `/contracts/*`, `/clients/*`, `/roles/*`, `/invitations/*`, `/audit/*` | PARTIAL | Business Units/Branches/Departments/Portfolio CRUD missing; KYC UI missing; branding UI `FRONTEND ONLY` |
| `/property-admin` (12 tabs) | `/properties/*`, `/complaints/*`, `/work-orders/*`, `/assets/*`, `/housekeeping/*`, `/visitors/*`, `/amenities/*`, `/events/*`, `/announcements/*`, `/polls/*`, `/billing/*`, `/occupants/*` | PARTIAL | `PropertySite`/`Tower` CRUD missing; Rooms/Zones missing; Move-In/Out approvals missing; PM schedule UI missing; Patrol Checkpoint UI missing |
| `/portal` (Residential) | `/complaints/*`, `/visitors/*`, `/amenities/*`, `/events/*`, `/announcements/*`, `/polls/*`, `/bills/*`, `/feed/*`, `/occupants/my-units` | PARTIAL | `/search` leaks neighbour data; `/amenities/bookings` exposes others' bookings; billing self-settlement with synthetic refs; no Razorpay checkout |
| `/portal` (Office) | `/workplace/*`, `/complaints/*`, `/visitors/*`, `/events/*`, `/feed/*` | PARTIAL | No QR desk check-in; no Mailroom/Lost & Found; Mobile booking actions missing |
| `/workforce` | `/work-orders/*`, `/housekeeping/*`, `/operations-security/*`, `/attendance/*`, `/shifts/*` | PARTIAL | Housekeeping blind 1-click checklist; no visitor gate UI; no patrol checkpoint UI; `STOREKEEPER` has zero inventory UI |
| `/accept-invite` | `/auth/accept-invitation` | CONNECTED | Works for new/existing users |
| **Mobile Workforce** | `/work-orders`, `/housekeeping/zones`, `/attendance`, `/operations-security/patrol`, `/operations-security/sos`, `/mobile/sync/batch` | PARTIAL | No camera QR scan (`expo-camera` unused); no push notifications (`expo-notifications` unused); no housekeeping checklists; no MFA input; no org/property switching |
| **Mobile Customer** | `/visitors`, `/complaints`, `/workplace/workstations`, `/workplace/meeting-rooms`, `/operations-security/sos` | PARTIAL | No resident billing/feed/bookings; no MFA; no org switching; no camera QR |

---

## 8. CI/CD & Quality Assurance Audit

| Check | Status | Details |
|---|---|---|
| **Container Health Checks** | PARTIAL | Postgres `pg_isready`, Redis `ping`, S3 mock `curl -f` (flaky — accepts 200 even if mock not ready) |
| **Postgres Readiness** | OK | Health check configured |
| **Redis Readiness** | OK | Health check configured |
| **S3-Compatible Storage** | BROKEN | Uses `adobe/s3mock:5.2.3` (MinIO images no longer publicly pullable); health check `curl -f http://localhost:9090/` is insufficient — returns 200 before bucket API ready |
| **Bucket Creation** | MANUAL | CI step creates bucket via Node script; not idempotent in all environments |
| **Database Migration** | BROKEN | Migration `20261214224919` out of order — `migrate deploy` fails on blank PG |
| **Database Seed** | OK | Runs after migrate |
| **TypeScript Checks** | OK | `pnpm typecheck` passes |
| **API Build** | OK | `pnpm --filter @facility360/api build` passes |
| **API Unit Tests** | NONE | Only E2E tests exist |
| **API Integration/E2E Tests** | OK | 18 Jest+Supertest suites pass |
| **Web Tests** | PARTIAL | `pnpm --filter @facility360/web test` runs Vitest (component tests only) |
| **Production Web Build** | OK | `NODE_ENV=production pnpm --filter @facility360/web build` passes |
| **Mobile Typecheck/Build** | NOT RUN | No mobile build/test in CI |
| **Realtime Gateway Build** | OK | Builds |
| **Background Worker Build** | OK | Builds |
| **Security Scans** | NONE | No `npm audit`, `snyk`, or similar in CI |
| **Browser/E2E Tests** | MISSING | Zero Playwright tests |
| **Known S3 Mock Health-Check Problem** | BROKEN | `curl -f` passes before S3 API is truly ready; causes flaky CI failures |
| **Latest CI Result** | UNKNOWN | Not executed during audit (no access to GitHub Actions logs) |

---

## 9. All P0 Defects (Critical)

| Finding ID | Module | File Path | Function/Method | Actual Problem | Expected Behaviour | Recommended Correction |
|---|---|---|---|---|---|---|
| P0-01 | DB/Security | `infra/docker-compose.yml:7`, `.github/workflows/ci.yml:81` | DB connection | Runtime DB user `facility360` is `rolsuper=true, rolbypassrls=true` | Application DB role must be `NOSUPERUSER NOBYPASSRLS` with RLS policies on all tenant tables | Create migration/init SQL to provision `facility360_app` role, grant table permissions, enable RLS on all 106 tenant tables, bind `DATABASE_URL` to new role |
| P0-02 | Auth/Security | `apps/api/src/common/guards/jwt-auth.guard.ts:74-101` | `JwtAuthGuard.canActivate` | Does not verify `UserSession.revokedAt IS NULL` or Redis denylist for access tokens | Revoked sessions must be rejected immediately on REST API | Add `tx.userSession.findUnique({ where: { id: payload.sid } })` check inside guard; reject if `revokedAt` or `expiresAt <= now` |
| P0-03 | Auth/Security | `apps/api/src/common/guards/jwt-auth.guard.ts:124-126` | Default tenant selection | Omits org status check when `X-Tenant-Id` header absent | Must apply `SUSPENDED`/`CANCELLED` check identically on explicit and implicit tenant selection | Move org status validation outside `if (effectiveRequestedTenantId)` block |
| P0-04 | Realtime/Security | `apps/api/src/modules/realtime/realtime.controller.ts:87-99` | `issueRoomToken` | Signs room tokens with same `JWT_ACCESS_SECRET`; `JwtAuthGuard` ignores `payload.scope` | Realtime tokens must use dedicated secret and be rejected by REST guard | Create `JWT_REALTIME_SECRET`; add `if (payload.scope !== 'access') throw` in `JwtAuthGuard` |
| P0-05 | Data Isolation | `apps/api/src/modules/occupants/occupants.service.ts:149-151` | `createOccupant` | Assigns `ScopeType.PROPERTY` instead of `ScopeType.UNIT` | Occupants must receive `UNIT` scope to restrict data to their unit | Change to `ScopeType.UNIT` with `scopeEntityId: unitId`; add unit-level filtering in `SearchService`, `AmenitiesService.listBookings` |
| P0-06 | Data Isolation | `apps/api/src/modules/search/search.service.ts:81-97` | `search` | Omits `reportedById`/`invitedById`/`allowedUnitIds` checks for occupant roles | Residents must only see their own complaints/visitors | Add `where: { OR: [{ reportedById: ctx.userId }, { unitId: { in: ctx.allowedUnitIds } }] }` for occupant roles |
| P0-07 | Data Isolation | `apps/api/src/modules/enterprise/enterprise.service.ts:181-350` | `askFacility360` | Only checks `PROPERTY_READ`; leaks open complaints, overdue WOs, PMs, cross-property low stock to residents | Must redact operational metrics for occupant roles; restrict `stockBalance` to staff/scope | Add role-based redaction: if `!canViewFinance && !canViewInventory` → redact; filter `stockBalance` by `allowedPropertyIds` |
| P0-08 | Data Isolation | `apps/api/src/modules/operations-security/operations-security.controller.ts:77-85` | `listSosEvents` | Only requires `PROPERTY_READ` — any resident reads all SOS incidents | SOS incidents restricted to security/safety roles | Require `SOS_MANAGE` or `SECURITY_PATROL` permission; filter by `allowedPropertyIds` |
| P0-09 | Payments | `apps/api/src/modules/saas/saas.service.ts:304-354` | `activateAddon` | Enables paid add-ons without any payment order/transaction/invoice | Must require verified Razorpay payment before activating paid add-ons | Add Razorpay checkout order creation + webhook verification before `FeatureEntitlement` upsert |
| P0-10 | Payments | `apps/api/src/modules/saas/saas.service.ts:487-575` | `handleRazorpayWebhook` | `payment.failed` sets active org subscription to `PAST_DUE` (locking tenant); `refund.*` unhandled; missing amount check; no row lock | Failed checkout must not affect active period; refunds must be processed; strict amount verification; `FOR UPDATE` on transaction row | Isolate checkout orders from active subscriptions; add `refund.*` handlers; `Number.isInteger(amount)` check; `SELECT ... FOR UPDATE` on `SubscriptionPaymentTransaction` |
| P0-11 | Payments | `apps/api/src/modules/community/community.service.ts:342-493` | `registerForEvent` | Excludes `paymentStatus: "PENDING"` when counting occupied seats → unlimited concurrent registrations on capacity-limited paid events | Must count active holds (`PENDING` with short TTL) inside capacity check | Add `PENDING` with `holdExpiresAt` to capacity count; move paid registrations through Razorpay gateway + webhook |
| P0-12 | Payments | `apps/api/src/modules/amenities/amenities.service.ts:88-220` | `bookSlot` | Ignores `amenity.capacity`; unpaid `PENDING` holds block slots forever; `cancelBooking` auto-refunds without gateway | Must enforce `amenity.capacity`; add unpaid hold expiry sweep; validate refunds against policy | Count active bookings including `PENDING` with `holdExpiresAt < now`; add BullMQ job to expire holds; require Razorpay for paid slots |
| P0-13 | Payments | `apps/api/src/modules/society-billing/society-billing.service.ts:150-245` | `payMaintenanceBill` | Requires only `PROPERTY_READ`; marks bills `PAID` with unverified user-supplied `CASH`/`NEFT`/`UPI` refs (frontend sends `UPI-${Date.now()}`) | Must restrict manual offline payment recording to `FINANCE_INVOICE_APPROVE`/`PROPERTY_ACCOUNTANT`; implement verified Razorpay online payment | Add permission guard `FINANCE_INVOICE_APPROVE`; create Razorpay order for bill payment; verify via webhook before marking `PAID` |
| P0-14 | Payments | `apps/api/src/modules/finance/finance.service.ts:598-750` | `createCreditDebitNote`, `markInvoicePaid` | Credit notes can exceed invoice total; `markInvoicePaid` settles gross `totalInr` ignoring applied notes; financial FKs use `onDelete: Cascade` | Must validate net remaining balance; switch financial FKs to `Restrict` | Add `remainingBalance = invoice.totalInr - sum(creditNotes) + sum(debitNotes) - sum(payments)` validation; change FKs to `onDelete: Restrict` |
| P0-15 | DB Integrity | `packages/database/prisma/schema.prisma:1378` | `Employee.userId` | Global `@unique` on `userId` blocks multi-org employment | Must allow same person to work for multiple organisations | Change to `@@unique([tenantId, userId])`; add migration |
| P0-16 | DB Integrity | `packages/database/prisma/schema.prisma:2296, 2390, 1340` | `Invoice`, `JournalEntry`, `MaintenanceBill` FKs | `onDelete: Cascade` on `clientId`, `costCentreId`, `vendorId`, `unitId` destroys financial audit trail | Must use `Restrict` or `SetNull` with soft-delete | Change all financial FKs to `onDelete: Restrict` |
| P0-17 | Migration | `packages/database/prisma/migrations/20261214224919_department_head/migration.sql` | Migration order | Alters/drops objects from `20261216110000_remediation_stage1_security` → `migrate deploy` fails on blank PG | Migrations must apply cleanly in timestamp order | Reconcile migration timeline; squash or reorder safely; add CI check for clean `migrate deploy` |

---

## 10. All P1 Defects (Broken Core Workflows)

| Finding ID | Module | File Path | Function/Method | Actual Problem | Expected Behaviour | Recommended Correction |
|---|---|---|---|---|---|---|
| P1-01 | Occupants | `apps/api/src/modules/occupants/occupants.service.ts:100` | `createOccupant` | Creates `ACTIVE` user with random password, no activation/reset path | Must create `INVITED` user with secure token link for password setup | Set `status: UserStatus.INVITED`; generate activation token; send invite email; add `POST /auth/activate` endpoint |
| P1-02 | Workforce | `apps/api/src/modules/workforce/workforce.service.ts:69,123` | `createEmployee` | Same random password issue + global `userId` unique crash | Must support multi-org employment with activation flow | Use `INVITED` status; fix `Employee` unique constraint (see P0-15); add activation flow |
| P1-03 | Auth | `apps/api/src/modules/auth/auth.controller.ts` | Missing endpoints | No Forgot Password, Reset Password, Email Verification, Phone OTP | Complete auth lifecycle | Add `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email`, `/auth/phone-otp` with secure tokens |
| P1-04 | Auth | `apps/api/src/common/guards/jwt-auth.guard.ts:346-362` | MFA enforcement | `MFA_ENFORCE_PRIVILEGED` enforced on all non-auth routes, blocking onboarding | Must allow MFA enrolment endpoints while enforcing MFA elsewhere | Exclude `/auth/mfa/*` from MFA enforcement block |
| P1-05 | Housekeeping | `apps/web/app/workforce/page.tsx` | Checklist UI | Checks all items in 1 click (violates no-auto-complete rule) | Each checklist item must be individually actionable | Replace bulk check with per-item toggles; require evidence upload per item |
| P1-06 | Housekeeping | `apps/mobile/src/screens/WorkforceScreen.tsx` | Mobile | Hides checklists completely | Mobile must show housekeeping checklists with photo evidence | Add checklist screen with camera capture (`expo-camera`) |
| P1-07 | Work Orders | `apps/api/src/modules/work-orders/work-orders.service.ts` | `createWorkOrder`, `updateWorkOrder` | Lacks DB validation on `complaintId`/`assetId`/`assignedToId`; allows tech reassignment & manager self-verification | Must validate FKs exist in tenant; prevent self-verification; prevent reassignment without permission | Add `tx.property.findUnique` / `tx.asset.findUnique` / `tx.user.findUnique` checks; require `WORK_ORDER_ASSIGN` for reassignment; require `WORK_ORDER_APPROVE` for verification by different user |
| P1-08 | Preventive Maintenance | `apps/api/src/modules/work-orders/work-orders.service.ts` | `pm-sweep` worker | Non-atomic concurrency (`FOR UPDATE` missing) | Must use `SELECT ... FOR UPDATE SKIP LOCKED` | Wrap schedule selection + WO creation in transaction with `FOR UPDATE SKIP LOCKED` |
| P1-09 | Assets | `apps/api/src/modules/assets/assets.service.ts` | Missing CRUD | No edit/retire/transfer/disposal endpoints | Full asset lifecycle required | Add `PATCH /assets/:id`, `POST /assets/:id/retire`, `POST /assets/:id/transfer`, `POST /assets/:id/dispose` with approval workflow |
| P1-10 | SLA/Contracts | `apps/api/src/modules/operations-security/operations-security.service.ts` | Missing SLA timer | No automated SLA breach detection/escalation worker | BullMQ job must check `WorkOrder.slaDueAt` and escalate | Add `sla-escalation` worker; create `SlaBreach` events; notify `escalationRoleCode` |
| P1-11 | Vendor | `apps/api/src/modules/procurement/procurement.service.ts` | Missing vendor portal | No external vendor login, document expiry alerts, 3-way matching | Vendor portal with RFQ response, invoice submission, document management | Create `VENDOR` role; add `/vendor` portal routes; implement RFQ→Quotation→PO 3-way match |
| P1-12 | Inventory | `apps/web/components/OrgErpTabs.tsx` | Missing Store/Item UI | Store/Item creation & Stock Movements UI missing | Full inventory management UI required | Add Store/Item CRUD tabs; Stock Movement log; Stocktake/Cycle Count screens |
| P1-13 | Finance | `apps/web/components/OrgErpTabs.tsx` | Missing Cost Centre/Tax Rule/Quotation UI | No UI for Cost Centres, Tax Rules, Quotations, Draft/Void Invoice | Complete ERP finance UI | Add Cost Centre, Tax Rule, Quotation management tabs; Draft/Void invoice workflow |
| P1-14 | Billing | `apps/api/src/modules/society-billing/society-billing.service.ts` | Missing recurring billing | No monthly bill generator, late-fee job, Razorpay checkout | Automated recurring billing with online payment | Add BullMQ `billing-monthly` job; late-fee scheduler; Razorpay order for bills |
| P1-15 | Events | `apps/api/src/modules/community/community.service.ts` | `registerForEvent` | Auto-refunds on cancel past event time without gateway refund or waitlist capacity fit check | Must enforce cancellation deadlines; gateway refunds; waitlist promotion | Add `cancellationDeadline` field; integrate Razorpay refund webhook; promote waitlist on cancel |
| P1-16 | Notifications | `apps/api/src/modules/notifications/notifications.service.ts` | Email/SMS/WhatsApp/Push | Marked `SKIPPED_UNCONFIGURED`, no BullMQ delivery worker | Multi-channel delivery with retry | Implement BullMQ `notification-delivery` worker; add provider configs; template CRUD |
| P1-17 | Support | `apps/web/app/super-admin/page.tsx:252` | Hardcoded resolution | `"Resolved by Facility360 Platform Engineering."` | Support agents must enter custom resolution notes | Add resolution notes input in ticket resolve modal |
| P1-18 | Mobile | `apps/mobile/src/screens/WorkforceScreen.tsx`, `CustomerScreen.tsx` | Missing features | No camera QR (`expo-camera` unused), no push (`expo-notifications` unused), no MFA input, no org/property switching | Full mobile parity with web for each role | Add `expo-camera` QR scanner; `expo-notifications` push registration; MFA screen; org/property selector |
| P1-19 | Web Error Handling | `apps/web/app/**/*.tsx` | `.catch(() => [])` / `.catch(() => null)` | Swallows API errors, disguises failures as empty data | Must surface errors to user via toast/modal | Replace all silent catches with proper error handling using `Toast` component |
| P1-20 | Scope Enforcement | `apps/api/src/common/scope.helper.ts` | `unitScopeWhere`, `departmentScopeWhere` added but unused | Services ignore `allowedUnitIds`, `allowedDepartmentIds` | All services must filter by resolved scopes | Wire `unitScopeWhere(ctx)` / `departmentScopeWhere(ctx)` into every service query |

---

## 11. All P2 Defects (Major Incomplete Modules)

| Finding ID | Module | Missing Capability |
|---|---|---|
| P2-01 | Architecture | Portfolio / Business Unit / Branch CRUD (API + UI) |
| P2-02 | Architecture | PropertySite & Tower CRUD (API + UI) — currently `DATABASE ONLY` |
| P2-03 | Architecture | Warehouse zones/racks/aisles/shelves/bins/docks/yards (schema + API + UI) |
| P2-04 | Architecture | House/Villa rooms/zones/appliances/domestic staff (schema + API + UI) |
| P2-05 | Architecture | Hospitality/Healthcare/Education vertical workflows |
| P2-06 | Roles | `BILLING_ADMIN`, `CUSTOMER_SUPPORT`, `TECH_SUPPORT`, `ORG_DIRECTOR`, `ORG_GM`, `ORG_HR_MANAGER`, `FACILITY_MANAGER`, `SECURITY_SUPERVISOR`, `RECEPTIONIST`, `PROPERTY_ACCOUNTANT`, `COMMITTEE_MEMBER`, `DRIVER`, `CONTRACTOR`, `GARDENER`, `AMENITY_USER`, `BUILDING_ADMIN`, `WAREHOUSE_ADMIN`, `WAREHOUSE_CLIENT`, `HOUSE_OWNER`, `HOUSE_TENANT`, `VENDOR` |
| P2-07 | Property Types | Property-type-adapted dashboards (Building vs Society vs Warehouse vs Office vs House) |
| P2-08 | UVG | Cross-Org UVG Service Provider Delegation (contract, scope, reporting, billing) |
| P2-09 | Tenancy | Tenant Subdomains & Custom Domains (middleware, DNS verification, SSL) |
| P2-10 | Lease/Rental | Lease agreements, rent schedules, deposits, move-in/out inspections, NOC workflow |
| P2-11 | Approvals | Monetary approval limits & Separation of Duties on Purchases, Expenses, Invoices, Contracts, Stock Adjustments, Work Orders |
| P2-12 | Impersonation | Consented Platform Support Impersonation (`PLATFORM_SUPPORT_IMPERSONATE`) |
| P2-13 | Mailroom | Mailroom/Parcels & Lost-and-Found (schema + API + UI) |
| P2-14 | Fleet | Fleet, Vehicles, Uniforms, Staff Training, Insurance (schema + API + UI) |
| P2-15 | Projects | Project & Capital Works Management (schema + API + UI) |
| P2-16 | IoT | Equipment & Machinery IoT Monitoring (sensor ingestion pipeline) |
| P2-17 | Lift | Lift & Vertical Transportation Management (specialised register) |
| P2-18 | Water | Water & STP Management (specialised logs) |
| P2-19 | Generator | Generator & Electrical Management (specialised logs) |
| P2-20 | Fire | Fire & Emergency Management (equipment register, drill scheduler) |
| P2-21 | Kiosks | Digital Notice Boards & Kiosks (self-service check-in) |
| P2-22 | Insurance | Insurance & Risk Management (policies, claims, risk registers) |
| P2-23 | Mobile | Mobile Offline Operations (conflict resolution UI, failed-sync alerts, audit) |
| P2-24 | AI/BI | Real LLM integration, PDF/XLSX/scheduled reports, management summaries |
| P2-25 | Integrations | Real provider connection testing (not metadata-only `"CONNECTED"` status) |

---

## 12. All P3 Improvements (UI/UX & Convenience)

| Finding ID | Area | Improvement |
|---|---|---|
| P3-01 | Web Design | Premium enterprise design system (Deep Navy/Slate/Indigo/Emerald/Amber/Rose), Inter/Plus Jakarta Sans, JetBrains Mono |
| P3-02 | Web Layout | Modern sidebar, clear navigation, role-specific dashboards, professional KPI cards |
| P3-03 | Web Tables | Consistent filters, search, pagination, column visibility, export |
| P3-04 | Web Forms | Proper validation, confirmation screens, status badges, real charts |
| P3-05 | Web States | Loading skeletons, helpful empty states, accessible controls |
| P3-06 | Themes | Light/Dark theme toggle with persistence |
| P3-07 | Mobile | Tablet-responsive workflows, deep linking, offline sync progress indicator |
| P3-08 | Analytics | Advanced dashboards, drill-down reports, scheduled exports |
| P3-09 | Search | Fuzzy search, saved searches, recent searches |
| P3-10 | Notifications | Template CRUD UI, delivery status tracking, read receipts |
| P3-11 | AI | Natural-language reports, predictive maintenance suggestions, anomaly detection |

---

## 13. Missing Product Blueprint Features (Complete List)

From Blueprint Parts 8-13 not yet started:

| Part | Feature | Status |
|---|---|---|
| 8 | Property Type Hierarchy (Warehouse racks/bins, House rooms, Hospitality rooms, Healthcare beds, Education classrooms) | NOT STARTED |
| 9 | UVG Cross-Org Service Provider Delegation | NOT STARTED |
| 10 | Tenant Subdomain/Custom Domain Routing | FRONTEND ONLY |
| 11 | Lease & Rental Management | NOT STARTED |
| 11 | Move Management (NOC, lift booking, damage inspection) | NOT STARTED |
| 11 | Equipment & Machinery IoT Monitoring | NOT STARTED |
| 11 | Lift & Vertical Transportation Management | NOT STARTED |
| 11 | Water & STP Management | NOT STARTED |
| 11 | Generator & Electrical Management | NOT STARTED |
| 11 | Fire & Emergency Management | NOT STARTED |
| 11 | Mailroom & Courier Management | NOT STARTED |
| 11 | Lost & Found Management | NOT STARTED |
| 11 | Digital Notice Boards & Kiosks | NOT STARTED |
| 11 | Customer Service & Feedback (CSAT, surveys) | NOT STARTED |
| 11 | Insurance & Risk Management | NOT STARTED |
| 11 | Fleet & Vehicle Management | NOT STARTED |
| 11 | Uniform & Equipment Issue | NOT STARTED |
| 11 | Training & Certification | NOT STARTED |
| 11 | Digital Handover & Shift Register | NOT STARTED |
| 11 | Mobile Offline Operations (complete) | PARTIAL |
| 12 | Project & Capital Works Management | NOT STARTED |
| 12 | Advanced WMS (3PL, cross-docking, wave picking) | NOT STARTED |
| 13 | Property-Type Feature Packs (Warehouse, Hospitality, Healthcare, Education) | NOT STARTED |

---

## 14. Features Backend-Only (No UI Consumer)

| Feature | API Endpoint | Missing UI |
|---|---|---|
| PropertySite CRUD | `/properties/sites` | `/property-admin` Sites tab |
| Tower CRUD | `/properties/towers` | `/property-admin` Towers tab |
| Room/Zone management | N/A | `/property-admin` Rooms/Zones tab |
| PM Schedule creation | `POST /work-orders/pm/schedules` | `/property-admin` PM Schedules tab |
| Patrol Checkpoint CRUD | `/operations-security/patrol-checkpoints` | `/property-admin` Patrol tab |
| SLA Policy CRUD | `/operations-security/sla-policies` | `/property-admin` SLA tab |
| Vendor Portal | N/A | `/vendor` portal |
| Cost Centre CRUD | `/finance/cost-centres` | `/org-admin` Finance → Cost Centres tab |
| Tax Rule CRUD | `/finance/tax-rules` | `/org-admin` Finance → Tax Rules tab |
| Quotation CRUD | `/finance/quotations` | `/org-admin` Finance → Quotations tab |
| Draft/Void Invoice | `/finance/invoices` (status) | `/org-admin` Finance → Invoices tab |
| Bank Reconciliation | N/A | `/org-admin` Finance → Reconciliation tab |
| Support Ticket Comments | `POST /support/tickets/:id/comments` | `/super-admin` Support → Comments thread |
| FAQ/KB Module | N/A | `/support` knowledge base |
| Scheduled Reports | N/A | `/org-admin` Reports → Scheduled tab |
| PDF/XLSX Export | N/A | All report screens |

---

## 15. Features Frontend-Only (No Backend Execution)

| UI Element | Location | Missing Backend |
|---|---|---|
| Tenant Custom Domain Input | `/org-admin` Settings → Branding | `TenantDomain` table, hostname middleware, DNS verification, SSL provisioning |
| Branding JSON Live Preview | `/org-admin` Settings → Branding | Runtime CSS variable injection from `brandingJson` |
| Integration "Test Connection" Buttons | `/org-admin` Integrations | Actual provider API call in `EnterpriseService.upsertIntegration` |
| Integration Status "CONNECTED" Badge | `/org-admin` Integrations | Real health check via provider ping |
| White-Label Toggle | `/super-admin` Plans | CSS variable injection per tenant |
| Event Multi-choice Poll UI | `/portal` Events | `CommunityPoll.allowMultipleChoices` backend + UI |
| Event Draft→Submit Workflow | `/portal` Events | Status transition `DRAFT` → `PENDING_APPROVAL` UI |

---

## 16. Partially Connected Features (UI ↔ API Mismatch)

| Feature | Frontend Status | Backend Status | Gap |
|---|---|---|---|
| Housekeeping Checklists | Mobile: Hidden; Web: 1-click bulk | API: Full checklist JSON | Mobile must render per-item toggles + camera evidence |
| Housekeeping Zone Creation | Web: Missing | API: `POST /housekeeping/zones` | Add zone create modal in `/property-admin` |
| Patrol Checkpoints | Web: Missing; Mobile: Manual text input | API: Full CRUD + QR tokens | Add UI + camera QR scanner |
| Asset QR Scanning | Web/Mobile: Manual text input | API: `Asset.qrToken` lookup | Add `expo-camera` / `html5-qrcode` scanner |
| Work Order Spare Parts | Web: Missing | API: No link to stores | Add `workOrderItems` → `StockMovement` link |
| Amenity Capacity >1 | Web: Ignored | API: `bookSlot` ignores `capacity` | Fix capacity count including `PENDING` holds |
| Event Waitlist Promotion | Web: Missing | API: Waitlist exists | Auto-promote on cancel; notify waitlisted |
| Resident Billing Razorpay | Web: Synthetic `UPI-${Date.now()}` | API: No checkout for bills | Add Razorpay order per bill; webhook verification |
| Mobile Org/Property Switching | Missing | API: `/auth/me` returns orgs | Add selector in mobile header |
| Mobile MFA Input | Missing | API: `MFA_REQUIRED` error | Add MFA challenge screen in mobile login flow |
| Push Notifications | Missing | API: `NotificationBroadcast` | Add `expo-notifications` + FCM/APNs |

---

## 17. Features With No Actual API Integration

| Feature | Current State | Required API |
|---|---|---|
| Lease Management | NOT STARTED | Full CRUD + rent schedule + escalation |
| Move-In/Out NOC | NOT STARTED | Workflow + approvals + lift booking + damage inspection |
| Mailroom/Parcels | NOT STARTED | Package registration + OTP handover + notifications |
| Lost & Found | NOT STARTED | Registration + claim verification + handover |
| Fleet/Vehicles | NOT STARTED | Vehicle register + fuel + maintenance + trips |
| Uniform/Equipment Issue | NOT STARTED | Issue/return history + replacement requests |
| Training/Certification | NOT STARTED | Programs + assessments + expiry alerts |
| Digital Handover | NOT STARTED | Shift reports + pending tasks + acknowledgements |
| Project/Capital Works | NOT STARTED | WBS + BOQ + milestones + contractors + defect tracking |
| Advanced WMS | NOT STARTED | Racks/bins + wave picking + cross-docking + 3PL segregation |
| IoT Sensor Ingestion | NOT STARTED | MQTT/HTTP ingestion → `UtilityMeterReading` + alerts |
| Lift Register | NOT STARTED | Lift assets + AMC + inspection calendar + certification |
| Water/STP | NOT STARTED | Tank levels + pump status + testing + tanker logs |
| Generator/DG | NOT STARTED | Runtime + diesel + panels + UPS + battery inspections |
| Fire Equipment | NOT STARTED | Extinguishers + hydrants + alarm testing + drill scheduler |
| Digital Kiosks | NOT STARTED | Self-service check-in + QR visitor + emergency alerts |
| Insurance/Risk | NOT STARTED | Policies + claims + incident evidence + risk registers |

---

## 18. Broken Links & Navigation Issues

| Route | Issue | Expected |
|---|---|---|
| `/login` → `/org-admin` | Roles `ORG_DIRECTOR`, `ORG_GM`, `ORG_HR_MANAGER`, `FACILITY_MANAGER`, `SECURITY_SUPERVISOR`, `RECEPTIONIST`, `PROPERTY_ACCOUNTANT`, `COMMITTEE_MEMBER`, `DRIVER`, `CONTRACTOR`, `AMENITY_USER` redirect to `/portal` | Seed missing roles or add explicit routing in `login/page.tsx` |
| `/workforce` for `STOREKEEPER` | Shows attendance/WO/HK tabs — no inventory UI | Add inventory tab or route `STOREKEEPER` to `/org-admin` or `/property-admin` |
| `/portal` for `EVENT_ORGANISER` | No Event create UI | Add Event Organiser create modal in `/portal` |
| `/super-admin` | Missing Platform Employee role cards | Add separate nav/sections per role |
| Mobile App | Single unified app — no role-based navigation split | Split into `WorkforceMobile` and `CustomerMobile` or dynamic nav per `MobileExperience` |

---

## 19. Tenant & Property Security Concerns

| Concern | Location | Severity |
|---|---|---|
| Superuser DB role bypassing all RLS | `docker-compose.yml`, CI, production | P0 |
| 5 tables without RLS policies | `access_scopes`, `audit_logs`, `payment_webhook_events`, `notification_category_preferences`, `notification_broadcasts` | P0 |
| Revoked JWTs accepted for 15 min | `JwtAuthGuard` missing `revokedAt` check | P0 |
| Suspended org bypass without `X-Tenant-Id` | `JwtAuthGuard` default tenant selection | P0 |
| Realtime tokens valid as REST tokens | Same secret, guard ignores `scope` | P0 |
| Resident `PROPERTY` scope instead of `UNIT` | `OccupantsService.createOccupant` | P0 |
| `/search` leaks neighbour complaints/visitor phones | `SearchService` missing `reportedById`/`invitedById` filters | P0 |
| `/enterprise/ai/ask` leaks operational metrics to residents | Only checks `PROPERTY_READ` | P0 |
| `GET /operations-security/sos` readable by any resident | Only requires `PROPERTY_READ` | P0 |
| Feed media `BUILDING`/`FLOOR` bypass | `StorageService.assertCanViewAttachment` | P0 |
| Amenity bookings visible to all `AMENITY_READ` holders | `AmenitiesService.listBookings` missing `userId` filter | P0 |
| `Employee.userId` global unique prevents multi-org work | `schema.prisma:1378` | P1 |
| Financial FKs `onDelete: Cascade` destroys audit trail | `Invoice`, `JournalEntry`, `MaintenanceBill` | P0 |
| No Forgot/Reset Password, Email/Phone OTP | Auth endpoints missing | P1 |
| Web tokens in `localStorage` without CSP | `session.tsx`, `next.config.ts` | P1 |

---

## 20. Financial & Payment Concerns

| Concern | Location | Severity |
|---|---|---|
| SaaS Add-Ons free without checkout | `SaasService.activateAddon` | P0 |
| Razorpay webhook `payment.failed` bricks active subs | `SaasService.handleRazorpayWebhook` | P0 |
| Razorpay webhook missing amount check | `handleRazorpayWebhook` | P0 |
| Razorpay `refund.*` webhooks unhandled | `handleRazorpayWebhook` | P0 |
| No row lock on webhook race condition | `handleRazorpayWebhook` | P0 |
| Paid events concurrent overbooking | `CommunityService.registerForEvent` | P0 |
| Event auto-refunds without gateway | `CommunityService.cancelRegistration` | P0 |
| Amenity capacity ignored | `AmenitiesService.bookSlot` | P0 |
| Amenity unpaid holds block slots forever | `AmenitiesService.bookSlot` | P0 |
| Amenity fake refunds on cancel | `AmenitiesService.cancelBooking` | P0 |
| Resident bill self-settlement with synthetic refs | `SocietyBillingService.payMaintenanceBill` | P0 |
| Credit notes exceed invoice total | `FinanceService.createCreditDebitNote` | P0 |
| `markInvoicePaid` ignores applied credit/debit notes | `FinanceService.markInvoicePaid` | P0 |
| Financial FKs `onDelete: Cascade` | `Invoice`, `JournalEntry`, `MaintenanceBill` | P0 |
| No monetary approval limits | Permissions are flat booleans | P1 |
| No `Idempotency-Key` on financial mutations | Headers not checked | P1 |
| No Bank Reconciliation | Missing module | P2 |
| No Vendor AP Bills | Missing module | P2 |

---

## 21. Missing Database Capabilities

| Capability | Required For |
|---|---|
| `facility360_app` role (`NOSUPERUSER NOBYPASSRLS`) | P0 Security |
| RLS policies on 5 missing tables | P0 Security |
| `@@unique([tenantId, userId])` on `Employee` | P0 Multi-org employment |
| `onDelete: Restrict` on all financial FKs | P0 Audit trail |
| `TenantDomain` table + hostname middleware | P1 Subdomains |
| Warehouse WMS tables (zones, racks, aisles, shelves, bins, docks, yards, batch/serial) | P2 Warehouse |
| House/Villa tables (rooms, zones, appliances, domestic staff) | P2 House |
| Lease/Rental tables (agreements, rent schedules, deposits, inspections) | P2 Lease |
| Fleet/Vehicle tables | P2 Fleet |
| Uniform/Equipment Issue tables | P2 Uniforms |
| Training/Certification tables | P2 Training |
| Mailroom/Courier tables | P2 Mailroom |
| Lost & Found tables | P2 Lost & Found |
| Project/Capital Works tables | P2 Projects |
| Insurance/Risk tables | P2 Insurance |
| Fire Equipment/Drill tables | P2 Fire Safety |
| Digital Kiosk tables | P2 Kiosks |
| Clean migration order (squash/reorder) | P1 CI/CD |

---

## 22. Recommended Implementation Dependencies (Critical Path)

```
P0 Security Foundation (MUST DO FIRST)
├── 1. Provision facility360_app DB role + RLS on all tables
├── 2. Fix JwtAuthGuard: revokedAt check, default org status check, realtime scope rejection
├── 3. Fix OccupantsService: ScopeType.UNIT for occupants
├── 4. Fix SearchService, AmenitiesService, EnterpriseService, OperationsSecurityService: scope filtering
├── 5. Fix Employee unique constraint + migration
├── 6. Fix Financial FKs: onDelete: Restrict + migration
├── 7. Reconcile migration order for clean deploy
│
P0 Payment Integrity
├── 8. SaaS Add-Ons: Require Razorpay checkout + webhook verification
├── 9. Razorpay Webhook: Fix amount check, isolate failed checkouts, handle refunds, row lock
├── 10. Events: Count PENDING holds in capacity, Razorpay gateway, deadline enforcement
├── 11. Amenities: Enforce capacity, hold expiry, Razorpay for paid slots
├── 12. Society Bills: Restrict to FINANCE_INVOICE_APPROVE, Razorpay checkout
├── 13. Credit Notes: Validate remaining balance, Restrict FKs
│
P1 Core Workflow Completion
├── 14. Auth: Forgot/Reset Password, Email Verification, Phone OTP
├── 15. Occupant/Employee Activation: INVITED status + activation tokens
├── 16. Housekeeping: Per-item checklist + evidence (web + mobile)
├── 17. Work Orders: FK validation, prevent self-verification, reassignment guard
├── 18. PM: FOR UPDATE SKIP LOCKED in pm-sweep
├── 19. Assets: Full CRUD + retire/transfer/dispose
├── 20. SLA: Automated escalation worker
├── 21. Vendor: Portal role + RFQ/3-way match
├── 22. Inventory: Store/Item UI + Stocktake/Cycle Count
├── 23. Finance: Cost Centre/Tax Rule/Quotation UI + Draft/Void workflow
├── 24. Billing: Monthly generator + late-fee job + Razorpay
├── 25. Events: Cancellation deadlines + gateway refunds + waitlist promotion
├── 26. Notifications: BullMQ delivery worker + templates
├── 27. Support: Resolution notes input + comment thread UI
├── 28. Mobile: Camera QR, Push, MFA, Org/Property switching
├── 29. Web: Replace all silent .catch(() => []) with proper error handling
├── 30. Scope: Wire unitScopeWhere/departmentScopeWhere into all services
│
P2 Vertical Packs & Advanced Features
├── 31. Portfolio/BU/Branch CRUD
├── 32. PropertySite/Tower CRUD
├── 33. Warehouse WMS Schema + API + UI
├── 34. House/Villa Schema + API + UI
├── 35. UVG Cross-Org Delegation
├── 36. Tenant Subdomains/Custom Domains
├── 37. Lease/Rental Management
├── 38. Monetary Approval Limits + SoD
├── 39. Platform Impersonation
├── 40. Mailroom/Lost & Found
├── 41. Fleet/Vehicles/Uniforms/Training
├── 42. Project/Capital Works
├── 43. IoT Sensor Pipeline
├── 44. Lift/Water/Generator/Fire/Kiosks/Insurance
├── 45. Real LLM + PDF/XLSX/Scheduled Reports
├── 46. Real Integration Connection Testing
│
P3 Polish
├── 47. Premium Design System
├── 48. Mobile Tablet/Deep Link/Offline Conflict UI
├── 49. Advanced Analytics/Drill-down
├── 50. Search/Notification Polish
```

---

## 23. Exact Order of 21 Development Phases (Per Blueprint Part 24)

| Phase | Title | Prerequisites | Exit Criteria |
|---|---|---|---|
| **Phase 1** | Platform and Tenant Foundation | P0 Security Foundation (Items 1-7) | Two independent test tenants cannot access each other's users, records, files, APIs. Platform employees have properly restricted access. |
| **Phase 2** | Property Foundation | Phase 1 complete | One organisation can run multiple sites and users see only their assigned scope. |
| **Phase 3** | Workforce and Task Operations | Phase 2 complete | Guard, cleaner, technician, supervisor complete workflows from mobile with server-verified records. |
| **Phase 4** | Core Facility Management | Phase 3 complete | Each operation connected to real API, audit history, appropriate dashboard. |
| **Phase 5** | Property-Specific Experiences | Phase 4 complete | Each property type gets correct menu, data model, workflow, role-based portal. |
| **Phase 6** | Finance, Procurement and Contracts | Phase 4 complete (parallel OK) | Approved financial transactions, reports, reconciliations work with proper permissions and audit history. |
| **Phase 7** | UVG Service Provider Platform | Phase 1, 2, 4, 6 complete | UVG manages multiple client properties without unrestricted access to client private data. |
| **Phase 8** | Customer and Occupant Portals | Phase 3, 5 complete | Every user gets correct personal experience; no cross-user/organisation data access. |
| **Phase 9** | Advanced Platform Features | Phase 6, 7, 8 complete | Advanced capabilities work with real integrations, clear permission boundaries, monitored failures. |
| **Phase 10** | Production Readiness | All prior phases complete | Production release checklist passes, critical defects closed, no essential workflow relies on dummy data. |
| **Phase 11** | Lease & Rental Management | Phase 5, 6 complete | Lease agreements, rent collection, move-in/out, NOC workflows operational. |
| **Phase 12** | Warehouse & Industrial WMS | Phase 5 complete | 3PL customer segregation, advanced picking, cross-docking, bin optimisation operational. |
| **Phase 13** | Hospitality / Healthcare / Education Verticals | Phase 5 complete | Guest/patient/campus workflows with property-type-adapted UI. |
| **Phase 14** | House / Villa Private Property Pack | Phase 5 complete | Home Owner/Family/House Tenant tailored portal with household budget. |
| **Phase 15** | Project & Capital Works Management | Phase 6 complete | WBS, BOQ, milestones, contractors, defect tracking operational. |
| **Phase 16** | Equipment/IoT & Smart Building | Phase 9 complete | Sensor ingestion, predictive maintenance, energy analytics operational. |
| **Phase 17** | Lift, Water, Generator, Fire Specialised Modules | Phase 9 complete | Equipment registers, inspection calendars, drill schedulers operational. |
| **Phase 18** | Mailroom, Lost & Found, Fleet, Uniforms, Training | Phase 9 complete | All auxiliary modules operational with mobile support. |
| **Phase 19** | Digital Kiosks & Self-Service | Phase 9 complete | QR visitor check-in, emergency alerts, reception kiosk operational. |
| **Phase 20** | Insurance & Risk Management | Phase 9 complete | Policies, claims, risk registers, incident evidence operational. |
| **Phase 21** | Mobile Offline Operations & Advanced Sync | Phase 9 complete | Conflict resolution, failed-sync alerts, audit of offline submissions operational. |

---

## 24. Final Assessment

### Repository Health
- **Code Quality**: High — TypeScript strict, modular architecture, comprehensive Prisma schema, good test coverage for core flows
- **Security Posture**: **Critical gaps** — Superuser DB role, revoked token acceptance, scope leaks, payment flaws
- **Completeness**: ~45% of blueprint implemented; ~30% partial/broken; ~25% not started
- **Technical Debt**: Migration order broken, silent error handling, missing activation flows, global unique constraints

### Readiness for Production
**NOT READY** — P0 security and payment defects must be resolved before any production deployment. The current CI/CD pipeline would deploy with superuser DB access and broken migrations.

### Recommended Immediate Actions (Next 2 Weeks)
1. **Provision `facility360_app` DB role with RLS** — blocks all cross-tenant data exposure at DB layer
2. **Fix `JwtAuthGuard` revokedAt check + default org status + realtime scope** — stops session/realtime token abuse
3. **Change `OccupantsService.createOccupant` to `ScopeType.UNIT`** — stops resident data leaks
4. **Wire scope filtering into `SearchService`, `AmenitiesService`, `EnterpriseService`, `OperationsSecurityService`** — stops PII exposure
5. **Fix `Employee` unique constraint + Financial FKs + Migration order** — enables multi-org employment and clean deploys
6. **Implement Forgot/Reset Password + Activation tokens** — unblocks occupant/employee onboarding
7. **Fix all 7 P0 Payment flows** — prevents revenue loss and financial corruption

---

## 25. Audit Completion Checklist

- [x] Complete source repository inspected
- [x] Product blueprint mapped against implementation
- [x] Existing implementation distinguished from missing features
- [x] Major security and payment risks recorded (17 P0, 20 P1)
- [x] Frontend-to-backend connectivity mapped (17 gaps identified)
- [x] All 21 development phases defined with prerequisites and exit criteria
- [x] Requested audit documents already exist in `/docs` (18 files)
- [x] This master audit report created

---

**End of Audit Report**  
*Awaiting instruction for Prompt 02 (Phase 1 Implementation) or remediation prioritisation.*