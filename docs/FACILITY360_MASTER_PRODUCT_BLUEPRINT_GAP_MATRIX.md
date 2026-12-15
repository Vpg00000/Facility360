# FACILITY360 — Master Product Blueprint Gap Matrix

**Audit Baseline:** Branch `main` (`origin/main`), Commit `294df6d3ab69b4a0fb5d9b6f5692537d5d744bba`  
**Audit Type:** Code-First Baseline & Blueprint Mapping (No Runtime Source Modified)  
**Product Owner:** Facility360 Technologies Private Limited (`UVG` is Operational Customer Tenant #1)

---

## Strict Status & Priority Definitions

- **`VERIFIED`**: Complete end-to-end flow across DB, API, RBAC, UI/Mobile, automated tests PASS, and live runtime execution verified with intended roles.
- **`TESTED`**: Implemented end-to-end across DB, API, RBAC, UI, and automated unit/E2E tests pass (pending full live browser/mobile UAT per role).
- **`IMPLEMENTED`**: Full schema + backend + frontend exists, lacks sufficient automated or runtime failure-path verification.
- **`PARTIAL`**: Core slice works, but required blueprint workflows, role filters, CRUD operations, approval rules, or UI bindings are missing.
- **`BROKEN`**: Code exists, but fails due to security bypass, race condition, DB constraint, runtime crash, or blocking config.
- **`BACKEND ONLY`**: Schema and API endpoints exist with no Web/Mobile UI consumer.
- **`FRONTEND ONLY`**: UI controls/config forms exist without runtime backend execution or enforcement.
- **`DATABASE ONLY`**: Prisma models/enums exist with no backend service or frontend implementation.
- **`NOT STARTED`**: Absent from schema, backend, and frontend.
- **`BLOCKED`**: Depends on external credentials, hardware adapters, or prior architectural prerequisite.

**Priorities:** `P0` (Critical security / tenant isolation / financial correctness / data integrity) • `P1` (Broken core workflows / auth / activation / permissions / essential operations) • `P2` (Major incomplete product modules / vertical packs) • `P3` (UI/UX polish, analytics enhancements, convenience).

---

## 1. Master Architecture Capability Evaluation (Blueprint Section 4)

| ID | Capability | Status | Priority | Evidence & Key Findings |
|---|---|---|---|---|
| **ARCH-A** | Independent SaaS customer organisations | **PARTIAL** | `P0` | Tenant `Organisation` + JWT + `withTenant()` works (`phase1.e2e-spec.ts`), **but** DB connects as superuser (`rolsuper=true, rolbypassrls=true`), 5 `tenant_id` tables lack RLS policies, omitting `X-Tenant-Id` skips org suspension check (`jwt-auth.guard.ts:124`), and Cross-Org UVG delegation is absent. |
| **ARCH-B** | Multiple businesses & departments within one org | **PARTIAL** | `P2` | `PropertyPortfolio` (`schema.prisma:508`) and `OfficeDepartment` (`schema.prisma:1525`) exist, `JwtAuthGuard` resolves `BUSINESS_UNIT`/`DEPARTMENT` scopes into `allowedPropertyIds`, **but** no Portfolio/Business Unit/Branch CRUD UI or API exists, `Employee.department` is a plain `VarChar(80)` string, and services do not filter rows by `allowedDepartmentIds`. |
| **ARCH-C** | Multiple properties across different cities & states | **TESTED** | `P2` | `Property` supports `city`, `state`, `country`, `postalCode`, `timezone`, GST intra-state vs inter-state splits (`billing/src/index.ts`), scoped in `property-admin` & `org-admin`, **but** `PropertiesService` (`createBuilding/Floor/Unit`) was recently fixed (`294df6d`) while `WorkOrdersService`/`HousekeepingService` lack DB property ownership checks for org admins. |
| **ARCH-D** | Multiple buildings, towers, floors, units & work areas | **PARTIAL** | `P2` | `Building`, `Floor`, `Unit`, `ParkingSpace`, `HousekeepingZone`, `OfficeWorkstation`, `MeetingRoom` work; `PropertySite` (`schema.prisma:622`) and `Tower` (`637`) are **`DATABASE ONLY`** (no API/UI); Warehouse zones/racks/bins and House rooms/zones are **`NOT STARTED`**. |
| **ARCH-E** | Separate property managers & facility managers | **PARTIAL** | `P1` | `PROPERTY_MANAGER`, `SOCIETY_ADMIN`, `SITE_SUPERVISOR` exist (`permissions/src/index.ts:362-481`); `FACILITY_MANAGER`, `SECURITY_SUPERVISOR`, `RECEPTIONIST`, `PROPERTY_ACCOUNTANT` are **`NOT STARTED`** in permissions/seed (causing fallback to `/portal` or misrouting on login). |
| **ARCH-F** | Different residents, owners, tenants & occupants | **BROKEN** | `P0` | `OccupantsService.createOccupant` creates `ACTIVE` users with unreadable random passwords (`occupants.service.ts:100`) and no activation/reset path, assigns `ScopeType.PROPERTY` instead of `ScopeType.UNIT` (`L150-151`), leaking other units' complaints and visitor phone numbers via `SearchService`. |
| **ARCH-G** | Large workforces with distinct job roles & permissions | **PARTIAL** | `P1` | `TECHNICIAN`, `HOUSEKEEPING_STAFF`, `SECURITY_GUARD`, `STOREKEEPER` exist, **but** `WorkforceService.createEmployee` hits random-password lockout + global `@unique` on `Employee.userId` (`schema.prisma:1378`), `STOREKEEPER` routes to `/workforce` (no inventory screen), and `DRIVER`, `CONTRACTOR`, `GARDENER`, `RECEPTIONIST` are missing. |
| **ARCH-H** | Multiple external vendors & contractors | **PARTIAL** | `P2` | Internal `Vendor` CRUD + POs work (`procurement.service.ts`), **but** no Vendor login role, external contractor portal, SLA/document expiry alerts, or 3-way invoice matching exist. |
| **ARCH-I** | Different property categories & adapted workflows | **PARTIAL** | `P2` | `PropertyCategory` enum (`RESIDENTIAL`, `COMMERCIAL`, `INDUSTRIAL`, `HOSPITALITY`, `MIXED_USE`, `IFM_SITE`) exists; Portal switches between Residential & Office navs only; Property Admin shows identical 12-tab console regardless of property type; Warehouse/House/Hospitality/Healthcare/Education workflows are **`NOT STARTED`**. |
| **ARCH-J** | Independent subscriptions, billing, branding & integrations | **PARTIAL** | `P0` | `SubscriptionPlan`, Razorpay checkout/webhook, `EntitlementService` exist, **but** critical SaaS billing flaws (free add-ons via `POST /subscriptions/addons`, `payment.failed` bricking active subs, missing amount guard), unapplied `brandingJson` (`FRONTEND ONLY`), and metadata-only Integrations (`"CONNECTED"` without real provider tests) remain. |
| **ARCH-K** | Central FACILITY360 Super Admin platform | **PARTIAL** | `P1` | `/super-admin` manages org status, plans, overrides, support tickets, audit logs; missing 3 of 6 Platform Employee roles (`BILLING_ADMIN`, `CUSTOMER_SUPPORT`, `TECH_SUPPORT`), consented support impersonation (`PLATFORM_SUPPORT_IMPERSONATE` unused), onboarding wizard, BullMQ health monitor, and global config UI. |
| **ARCH-L** | Customer web portals, management dashboards & mobile apps | **PARTIAL** | `P1` | 10 Next.js pages + 1 unified Expo mobile app work on happy paths, **but** mobile is missing camera QR scan (`expo-camera` unused), push device registration (`expo-notifications` unused), housekeeping checklists, org switching, MFA input, and resident billing/feed/bookings; web pages swallow errors via `.catch(() => [])`. |

---

## 2. Core 24 Modules Matrix (`M01`–`M24`)

| Module | Name | Status | Prio | DB / Backend / Auth / UI / Test Reality Check |
|---|---|---|---|---|
| **M01** | Organisation & Customer Management | **PARTIAL** | `P1` | Org profile read, member list, invites (+ `accept-invitation` in `294df6d`), clients CRUD work; missing Branches/Business Units CRUD, Org GSTIN/profile `PATCH`, Org KYC documents, `INVITED` user activation emails, and UVG cross-org delegation. |
| **M02** | Property & Building Management | **PARTIAL** | `P1` | Property/Building/Floor/Unit creation + `PropertyManager` scope hardening (`294df6d`) pass tests; missing `PATCH`/`DELETE`, `PropertySite` & `Tower` CRUD (`DATABASE ONLY`), Rooms/Zones, Property Documents UI, Move-In/Out approvals. |
| **M03** | Resident & Occupant Management | **BROKEN** | `P0` | Occupant listing & `FAMILY_MEMBER` dues delegation work; broken by `createOccupant` random passwords (`ACTIVE` with no invite link), `ScopeType.PROPERTY` granting property-wide search access to other flats' data, no Move-Out / vehicle / domestic helper lifecycle. |
| **M04** | Visitor Management | **PARTIAL** | `P1` | Pre-reg QR invites, verify & gate check-in/out pass E2E (`phase2.e2e-spec.ts`); leaks property-wide visitor phones to residents in `SearchService`, no walk-in/OTP verification, delivery/courier log, blacklist, or Guard Gate screen in `/workforce` & Mobile. |
| **M05** | Helpdesk & Complaints | **PARTIAL** | `P1` | Creation, status transitions (`workflow-rules`), comments backend, attachments (`MediaPicker`/`MediaGallery`), CSV export pass tests; `/search` leaks all property complaints to any resident, `/complaints/:id/comments` has no UI thread, web uses `window.prompt` for resolution. |
| **M06** | Technical Maintenance & Work Orders | **PARTIAL** | `P1` | WO creation, start, checklist, evidence upload, supervisor verification pass E2E; `WorkOrdersService` lacks DB validation on `complaintId`/`assetId`/`assignedToId`, allows technician reassignment & manager self-verification, no spare-parts issue link to stores. |
| **M07** | Preventive Maintenance | **PARTIAL** | `P1` | Time-based `MaintenanceSchedule` + `pm-sweep` BullMQ worker work (`phase3`); missing UI to create PM schedules (`POST /work-orders/pm/schedules` is `BACKEND ONLY`), non-atomic concurrency (`FOR UPDATE` missing), no meter-based triggers or breakdown analytics. |
| **M08** | Housekeeping | **PARTIAL** | `P1` | Zones, logs, QA scoring work in API; `/property-admin` lacks create-zone UI, `/workforce` checks all items in 1 click (violates no-auto-complete rule), Mobile hides checklists completely, backend allows verifying `PENDING` logs & self-verification without audit log. |
| **M09** | Workforce & HR | **BROKEN** | `P1` | Geo/Manual attendance, shifts, `workforce/page.tsx` check-in/out pass E2E; **`Employee.userId` global `@unique` blocks multi-org employment**, no activation flow for new employees, no Leave / Overtime / Rosters / Training / Payroll exports, and `/workforce` lacks property selector. |
| **M10** | Asset Management | **PARTIAL** | `P2` | Asset register & QR lookup work (`phase3`); missing edit/retire CRUD, camera QR scanning (manual text input only), warranty/AMC expiry alerts, depreciation, transfers, and disposal workflows. |
| **M11** | SLA & Contract Management | **PARTIAL** | `P2` | `SlaPolicy` & `ServiceContract` creation work in backend; SLA policies have no UI in `/property-admin`, no automated SLA timer/escalation worker, no penalty engine, no contract renewal reminders or cross-org UVG contract delegation. |
| **M12** | Vendor Management | **PARTIAL** | `P2` | `Vendor` list/create in `OrgErpTabs`; missing edit/suspend/documents/compliance expiry, bank details with masked access, RFQs, vendor ratings, and Vendor Login Portal (`NOT STARTED`). |
| **M13** | Procurement & Inventory | **PARTIAL** | `P1` | PO create -> approve -> GRN -> Stock balance -> Stock issue pass E2E (`phase5`); **Store/Item creation & Stock Movements UI missing** (`OrgErpTabs`), `STOREKEEPER` routes to `/workforce` with zero inventory UI, missing PRs/RFQs/3-way match/cycle counts/stock transfers/monetary limits. |
| **M14** | Finance & Accounting | **PARTIAL** | `P0` | GST calculation, Quotations, Immutable Invoices, Credit/Debit Notes, Balanced Journals, Property/Client P&L pass E2E (`phase5`); missing UI for Cost Centres, Tax Rules, Quotations, Draft/Void Invoice, missing `CREDIT` note cap vs invoice total (`markInvoicePaid` ignores notes), no Bank Reconciliation or Vendor AP bills. |
| **M15** | Maintenance Billing | **PARTIAL** | `P0` | Society `MaintenanceBill` + `MaintenanceReceipt` row lock works (`phase2`); `POST /society-billing/bills/:id/pay` allows any resident to mark own bill `PAID` with unverified `UPI-${Date.now()}` synthetic refs; no recurring monthly billing generator, late-fee job, or Razorpay checkout. |
| **M16** | Office & Workplace Management | **TESTED** | `P2` | Desks, Meeting Rooms (double-book lock), Parking, Departments (`DepartmentsPanel`), Directory, Workplace Requests pass `phase4.e2e-spec.ts` + Vitest; missing admin UI to add Desks/Rooms, QR desk check-in, Mailroom, Lost & Found, and Mobile booking actions. |
| **M17** | Events & Community | **PARTIAL** | `P0` | Notices, Polls, Events (`PENDING_APPROVAL`->`PUBLISHED`->Check-in), Social Feed (Photos, **Videos**, **Birthdays**, Moderation, Reports) pass tests; **Critical:** paid event concurrency bug ignores `PENDING` seats in `registerForEvent` & unverified payment refs/auto-refunds; missing Draft->Submit UI & Multi-choice Poll UI. |
| **M18** | Amenities & Reservations | **BROKEN** | `P0` | `FOR UPDATE` single-slot lock & ownership cancel guard (`294df6d`) pass tests; **`bookSlot` ignores `amenity.capacity` (`>1` fails), allows unpaid `PENDING` holds to block slots indefinitely, unverified manual payment refs, and unvalidated auto-refunds on cancel**. |
| **M19** | Security & Incidents | **BROKEN** | `P1` | Patrol QR scan & SOS APIs exist (`phase3`); **`GET /operations-security/sos` only requires `PROPERTY_READ` (any resident can read all SOS incidents)**, `/portal` "Emergency SOS Ready" badge is non-clickable, Patrol Checkpoints have no UI in `/property-admin`, guard rosters/shift handovers missing, no `facility360:sos` Redis publish. |
| **M20** | Utilities & Building Operations | **PARTIAL** | `P2` | `UtilityMeterReading` + z-score anomaly detection + Recharts chart work (`phase8`); accepts unauthenticated `SMART_METER_IOT` from any `WORK_ORDER_READ` user, missing unit sub-metering/utility billing, STP/DG/Water/Solar specialised logs. |
| **M21** | Document Management | **PARTIAL** | `P2` | S3 `MediaAttachment` presign->PUT->confirm->signed GET with magic-byte validation works (`storage.e2e-spec.ts`); **missing `BUILDING`/`FLOOR` feed visibility check in `assertCanViewAttachment`**, missing general Document DMS folders, versioning, expiry alerts, ACL sharing, and malware scanning. |
| **M22** | Communication & Notifications | **PARTIAL** | `P1` | In-app inbox, category preferences, admin broadcasts, Socket.IO gateway work (`phase10`); **Email/SMS/WhatsApp/Push are `BLOCKED` / unimplemented (`SKIPPED_UNCONFIGURED`, no BullMQ delivery worker)**; `settings` category matrix sticks on loading if API fails; missing template CRUD UI. |
| **M23** | Customer Support | **PARTIAL** | `P2` | Tenant ticket creation & Super Admin status resolve work (`phase6`); `super-admin` hardcodes `"Resolved by Facility360 Platform Engineering."`, no comment thread UI (`POST /support/tickets/:id/comments` is `BACKEND ONLY`), no FAQ/KB module. |
| **M24** | AI & Business Intelligence | **PARTIAL** | `P1` | `askFacility360` + `AiInsightLog` + Recharts + CSV exports work (`phase8`); **`POST /enterprise/ai/ask` only checks `PROPERTY_READ` (leaks open complaints, overdue WOs, PMs to residents) and leaks cross-property low-stock inventory**; deterministic SQL rules only (no real LLM), no PDF/XLSX/scheduled reports. |

---

## 3. Additional Blueprint Capabilities Matrix (Prompt 01 Section 8 & 10)

| Capability | Status | Prio | Notes |
|---|---|---|---|
| **Tenant Subdomains & Custom Domains** | **FRONTEND ONLY** | `P1` | `customDomain` stored in `brandingJson`; no `TenantDomain` table, hostname middleware, DNS verification, or runtime `brandingJson` styling. Reserved slug blocklist added in `294df6d`. |
| **Cross-Org UVG Service Provider Delegation** | **NOT STARTED** | `P0` | Required by Blueprint Part 9 (`ABC Residency` ↔ `UVG` contract delegation without mixing tenant records). |
| **Forgot Password / Reset / Email & Phone OTP** | **NOT STARTED** | `P1` | Blocking issue whenever `createOccupant` or `createEmployee` creates accounts without invite links. |
| **Session List, Remote Revocation & Login History UI** | **NOT STARTED** | `P1` | Plus **`JwtAuthGuard` does not enforce `UserSession.revokedAt`**, leaving logged-out JWTs valid for up to 15 min on REST! |
| **Warehouse & Industrial WMS + 3PL Client Portal** | **NOT STARTED** | `P2` | Only `UnitType.WAREHOUSE_BAY`, `PropertyCategory.INDUSTRIAL`, and generic FM stores exist. |
| **House / Villa Private Property Pack** | **NOT STARTED** | `P2` | No Home Owner/Family/House Tenant tailored portal, room appliances, domestic staff schedules, or household budget. |
| **Hospitality / Healthcare / Education Verticals** | **NOT STARTED** | `P3` | `HOSPITALITY` org/property enums exist; zero guest/patient/campus workflows. |
| **Lease & Rental Management / Move-In & Out NOC** | **NOT STARTED** | `P2` | No lease agreements, rent escalation schedules, security deposit ledger, or lift/clearance NOC workflow. |
| **Monetary Approval Limits & Separation of Duties** | **NOT STARTED** | `P1` | Required on Purchases, Expenses, Invoices, Contracts, Stock Adjustments, and Work Orders. |
| **Consented Platform Support Impersonation** | **NOT STARTED** | `P1` | `PLATFORM_SUPPORT_IMPERSONATE` key exists in `packages/permissions`; unassigned and unimplemented. |
| **Mailroom / Parcels & Lost-and-Found** | **NOT STARTED** | `P2` | Listed in Office & Society blueprints; zero schema/API/UI. |
| **Fleet, Vehicles, Uniforms, Staff Training, Insurance** | **NOT STARTED** | `P2` | Listed in Blueprint Parts 11 & 12; zero schema/API/UI. |
| **CI/CD & Production DB Security Posture** | **BROKEN** | `P0` | CI connects as superuser `facility360` (`rolbypassrls=true`), `s3mock` health check uses `curl -f`, migration `20261214224919` is out-of-order (breaks clean `migrate deploy`), and CI has zero Playwright browser tests. |

---

## 4. Major Documentation Contradictions Summary

- **`docs/spec/12-ROADMAP-RISKS-AND-REGISTER.md`** claims *"All 8 Roadmap Phases Complete — 100% — Known Bugs: None"* — contradicted by P0/P1 findings, empty integrations, stubbed mobile features, and broken clean migration order.
- **`docs/FACILITY360_MASTER_FEATURE_AUDIT.md`** & **`FACILITY360_MASTER_STATUS.md`** claim `packages/database/scripts/rls-role.sql` exists and non-superuser role is active in local/CI — **file does not exist** and `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user` proves DB user `facility360` is `rolsuper = true, rolbypassrls = true`.
- **`docs/FACILITY360_MASTER_STATUS.md`** claims *"Fake-data sweep COMPLETE"* — contradicted by synthetic `UPI-${Date.now()}` / `REF-${Date.now()}`, hardcoded ticket resolution text (`super-admin/page.tsx:252`), hardcoded mobile complaint descriptions & patrol notes, and demo form defaults.
- **`docs/PHASE1_PHASE2_REMEDIATION_STATUS.md`** claims DPDP SoD workflow is verified end-to-end — `DpdpAdminPanel.tsx` lacks `/approve`, `/reject`, `/execute` UI and still falsely triggers direct `PENDING` request creation under `"Anonymise User (Irreversible)"`.
- **`docs/spec/05-DATABASE-ARCHITECTURE.md`** & **`09-API-AND-INTEGRATIONS.md`** document ~60 tables (`tenants`, `warehouses`, `leases`, `delivery_records`, `export_jobs`, `coupons`) and API prefixes (`/api/v1/residents`, `/employees`, `/reports`, `/webhooks`) that do not exist in the codebase, plus non-existent PostgreSQL `EXCLUDE USING gist` constraints.
- **`docs/operations/USER-AND-ADMIN-MANUALS.md`** claims mobile has camera QR scanning (`WorkforceScreen` uses a plain `TextInput`) and Razorpay handles resident society dues (uses unverified `UPI-${Date.now()}`).
