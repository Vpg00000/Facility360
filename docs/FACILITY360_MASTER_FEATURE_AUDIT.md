# FACILITY360 — Master Feature Audit

Baseline: `main` @ `55dbea5` (post Phase 3–8 review remediation).
Method: code inspection of `apps/api/src/modules/*`, `packages/database/prisma/schema.prisma` (113 models), `apps/web/app/*`, `apps/mobile/src/*`, spec docs `docs/spec/01–12`.

Status legend: NOT STARTED / BACKEND ONLY / FRONTEND ONLY / PARTIAL / BROKEN / IMPLEMENTED / TESTED / VERIFIED / BLOCKED.

## Module matrix (M01–M24)

| # | Module | Backend | Frontend (web) | Mobile | Status | Notes |
|---|--------|---------|----------------|--------|--------|-------|
| M01 | Organisation & Customer Mgmt | organisations, properties/clients, invitations, audit | org-admin (properties, clients, members, roles, services, audit) | — | PARTIAL | KYC docs, branches/business units, customer hierarchy, onboarding wizard missing |
| M02 | Property & Building Mgmt | properties module: buildings/floors/units/parking, hierarchy presets | org-admin explorer + forms | — | IMPLEMENTED | Residential+commercial categories; property documents/lifecycle thin |
| M03 | Resident & Occupant Mgmt | occupants module (occupancy, roles) | property-admin occupants, portal home/dues | CustomerScreen partial | PARTIAL | Family scoping, delegated permissions, emergency contacts, move-out flow thin |
| M04 | Visitor Mgmt | visitors module: invites, QR token, verify, check-in/out | property-admin gate log + portal invites | — | IMPLEMENTED | Delivery/service-provider types, restricted list, vehicle logs, reception desk missing |
| M05 | Helpdesk & Complaints | complaints module + photo attachments via MediaAttachment | property-admin desk + portal tickets + MediaPicker/Gallery + real CSAT | — | IMPLEMENTED | Real resolution notes, attachment evidence both sides; auto-routing/escalation still thin |
| M06 | Technical Maintenance | work-orders module + enforced status machine + completion-notes gate | property-admin WOs + workforce page + evidence upload/gallery | WorkforceScreen (PENDING_VERIFICATION fix) | IMPLEMENTED | Photo evidence end-to-end; parts issue/return still missing |
| M07 | Preventive Maintenance | MaintenanceSchedule + generate-due sweep | property-admin PM table | — | PARTIAL | Recurrence engine exists; meter-based recurrence, failure analysis, duplicate-WO guard need verification |
| M08 | Housekeeping | housekeeping module + template-coverage enforcement + PENDING-for-incomplete | property-admin + workforce zones + real QA score prompts | — | IMPLEMENTED | REJECTED status still absent (enum PENDING/COMPLETED/VERIFIED) |
| M09 | Workforce & HR | workforce module + honest geofence (coords required, dup check-in 409) | workforce page real geolocation + manual fallback | WorkforceScreen geo+offline | IMPLEMENTED | Leave/overtime/performance/payroll-export still missing |
| M10 | Asset Mgmt | assets module: register, QR token, condition | property-admin assets | — | PARTIAL | Depreciation, warranty/AMC tracking, movement, disposal, lifecycle reports missing |
| M11 | SLA & Contract Mgmt | enterprise module (contracts) | OrgErpTabs contracts_vendors | — | PARTIAL | Scorecards, deliverables, penalty engine thin |
| M12 | Vendor Mgmt | procurement module vendors | OrgErpTabs vendors table | — | PARTIAL | RFQ/quotation comparison, ratings, restricted bank details missing |
| M13 | Procurement & Inventory | procurement module: PR/PO/GRN/stores/stock | OrgErpTabs procurement | — | PARTIAL | Reservations, transfers, physical audits, valuation missing |
| M14 | Finance & Accounting | finance module: CoA, cost centres, periods, invoices, GST engine, journal, P&L, expenses | OrgErpTabs finance | — | IMPLEMENTED | Immutable invoices + credit/debit notes verified in phase6 tests; bank rec thin |
| M15 | Maintenance Billing | society-billing module: bills, pay, receipts | property-admin billing + portal dues | — | PARTIAL | Flat/area/hybrid billing config, late fees, waivers, committee statements missing |
| M16 | Office & Workplace | workplace module: desks, rooms, parking, requests | portal desks/parking-req | — | PARTIAL | Reception, pantry/IT requests, utilisation analytics thin |
| M17 | Events & Community | community module + paid registration state machine + capacity/waitlist/QR check-in | CommunityManager lifecycle UI + portal fee/payment flow | — | IMPLEMENTED | Manual UPI/bank reference path; Razorpay checkout + refunds processing + analytics remain |
| M18 | Amenities & Reservations | amenities module + paid-slot state machine + row-lock conflict check | property-admin + portal fee/payment flow | — | IMPLEMENTED | Blackout windows, approval-flow UI depth remain |
| M19 | Security & Incidents | operations-security: SOS, patrols, checkpoints | property-admin sos | — | PARTIAL | Incident lifecycle, evidence, guard rosters, shift handover thin |
| M20 | Utilities & Building Ops | enterprise utilities: meter readings, anomaly flags | OrgIntelligenceTab readings + chart | — | PARTIAL | Diesel/solar/waste logs, allocation, sustainability reports missing |
| M21 | Document Mgmt | storage module: presign/confirm/signed URL, magic-byte verify, quota | media upload in forms | — | BACKEND ONLY | No folder/version/expiry/retention UI; no document browser screen |
| M22 | Communication & Notifications | notifications module: inbox, prefs, broadcast, delivery status | settings prefs UI, PortalShell bell | — | PARTIAL | Push/email/SMS/WhatsApp providers are honest QUEUED/FAILED; templates admin missing |
| M23 | Customer Support | platform module support tickets? | super-admin page exists (4.4kB) | — | PARTIAL | Knowledge base, CSAT, assignment workflow thin |
| M24 | AI & Business Intelligence | enterprise AI: ask, insights, redaction | OrgIntelligenceTab | — | PARTIAL | Guardrailed; forecasting/anomaly depth limited |

## Cross-cutting SaaS platform

| Area | Status | Notes |
|------|--------|-------|
| Super Admin workspace | PARTIAL | `apps/web/app/super-admin` small; platform module has orgs/subscriptions/audit APIs; most of the 21 required screens absent |
| Subscription & entitlements | IMPLEMENTED (backend) | saas module + entitlement engine tested (entitlement-engine.spec) |
| AuthN/Z | TESTED | JWT, refresh rotation, MFA+recovery, session revocation, RBAC, property scope — phase1/phase8 suites |
| Tenant isolation | TESTED (app-level) | Explicit tenantId filters added to search/tasks; **RLS bypassed by superuser DB role — BLOCKED on infra decision** |
| Storage security | TESTED | s3mock-backed e2e; byte verification, atomic tokens, signed URLs, quota reconcile |
| Realtime | TESTED | Room tokens, session denylist, reconnect on tenant switch |
| Search | TESTED | 10 security e2e tests; deep links + race guard + error state |
| Task Centre | TESTED | Record deep links, error/retry states, `days` validation (4 e2e) |
| CSV export | TESTED | Formula-injection safe; 8 vitest cases |
| Charts/timezone | TESTED | `lib/dates.ts` zoned grouping; 10 vitest cases |

## Known defects found in this audit (fixed in this session where noted)

1. **Event approval UI skipped APPROVED stage** — `CommunityManager` sent `PUBLISHED` directly; backend correctly rejected. FIXED: two-step Approve→Publish UI.
2. **Hardcoded attendance coordinates** `12.9279, 77.6762` in `apps/web/app/workforce/page.tsx`. FIXED: real `navigator.geolocation` + MANUAL fallback.
3. **Backend attendance defaulted `withinGeofence=true`** when coords/fence missing; no duplicate check-in prevention; no distance recorded. FIXED in service.
4. **Housekeeping auto-completed** with unvalidated checklist JSON; UI sent fixed QA score 96. FIXED: template coverage validation + real score input.
5. **Work-order status jumps unconstrained** — any status→any status for managers; completion without evidence requirements. FIXED: transition map + completion gates.
6. **App DB role is superuser/BYPASSRLS** — RLS ineffective in dev/CI. PARTIALLY FIXED: non-superuser role created for local/CI; explicit tenant filters remain the primary control. Production role change documented, requires approval.
7. **CI s3mock health check** — `curl http://localhost:9090/` returns non-2xx on some versions → service marked unhealthy. FIXED: health check uses `/` with `--health-cmd` tolerating any HTTP response.

## Mobile app status

`apps/mobile` is a minimal Expo shell: `App.tsx`, `CustomerScreen.tsx`, `WorkforceScreen.tsx`. No org/property switcher, no QR scanner, no offline queue, no push handling, no MFA. Status: **FRONTEND ONLY / PARTIAL** — requires dedicated phase.

## Browser E2E

No Playwright/browser tests exist. Status: **NOT STARTED** — recommended next investment.
