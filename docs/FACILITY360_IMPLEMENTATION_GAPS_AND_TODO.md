# FACILITY360 - Implementation Gaps and TODO

**Audit date:** 2026-12-18
**Scope:** Prompt 01 through Prompt 11
**Purpose:** List only missing or unsafe work that should be enhanced in FACILITY360.
**Status:** AUDIT ONLY - no implementation has been started.

## 1. Verification summary

The repository has a substantial foundation:

- 240 Prisma models and 151 enums.
- 32 NestJS controllers and 474 route decorators.
- 17 web pages, 22 web component files and an Expo mobile application.
- Authentication, tenant hierarchy, property hierarchy, work orders, maintenance, security operations and asset register foundations exist.
- 29 of 30 API suites and all web tests currently pass, except the database-security suite.

The repository is not ready for Phase 12 because security, migration replay and several core module workflows are incomplete.

## 2. P0 - Must be fixed before further phases

| ID | Missing/unsafe area | Enhancement required | Code evidence | Acceptance test |
|---|---|---|---|---|
| GAP-001 | Prompt source documents | Restore the original Prompt 01-11 and blueprint content under `docs/Prompt` | All 14 prompt/blueprint files are currently zero-byte Git blobs | Each file contains non-empty prompt text and is tracked with a real blob. |
| GAP-002 | Clean migration replay | Repair the Prompt 09 migration and reconcile out-of-order migrations | [prompt09 migration](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/prisma/migrations/20261218000000_prompt09_helpdesk_sla_kb/migration.sql:1352) contains SQL statements ending in `.` | `prisma migrate deploy` succeeds from an empty PostgreSQL database. |
| GAP-003 | Database owner/runtime separation | Use a migration owner for DDL and `facility360_app` for API/runtime queries | [.env](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/.env:10), [rls-role.sql](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/scripts/rls-role.sql) | Runtime role is `NOSUPERUSER NOBYPASSRLS`; owner role is used only for migrations/seeds. |
| GAP-004 | Live RLS coverage | Add/verify RLS on every tenant-owned table, including 20 Phase 11 asset tables | Live database check: 219 of 239 tables protected/forced | Database-security suite passes all RLS and cross-tenant tests. |
| GAP-005 | Unit-level resident scope | Occupants must receive `UNIT`/`SELF` scope, not property-wide scope | [occupants.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/occupants/occupants.service.ts:149) | Resident A cannot read Resident B complaints, visitors or bookings. |
| GAP-006 | Cross-unit search/media/AI/SOS scope | Add unit/property/entity filters to all resident-facing search and read services | [search.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/search/search.service.ts), [storage.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/storage/storage.service.ts), [enterprise.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/enterprise/enterprise.service.ts) | Negative authorization tests return 403/404 for cross-unit and cross-property records. |
| GAP-007 | Payment verification | Remove synthetic or user-entered payment references as proof of payment | [portal/page.tsx](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/web/app/portal/page.tsx:737), [amenities.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/amenities/amenities.service.ts:215), [community.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/community/community.service.ts:486) | Only provider-captured/webhook-verified payments can mark a transaction paid. |
| GAP-008 | Payment concurrency | Count active payment holds in event/amenity capacity calculations | [community.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/community/community.service.ts:342), [amenities.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/amenities/amenities.service.ts:88) | Concurrent bookings cannot exceed capacity. |
| GAP-009 | Refund and webhook correctness | Verify exact amount/currency, payment status, idempotency and refund state transitions | [saas.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/saas/saas.service.ts:487) | Duplicate/failed/missing-amount/refund webhooks are rejected or processed exactly once. |
| GAP-010 | Financial integrity | Prevent credit notes exceeding remaining invoice balance and protect immutable ledger records | [finance.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/finance/finance.service.ts:598) | Invalid credit notes and over-settlement are rejected. |

## 3. P1 - Core workflow gaps

| ID | Missing/unsafe area | Enhancement required | Code evidence | Acceptance test |
|---|---|---|---|---|
| GAP-011 | Session revocation | Reject revoked access tokens immediately and enforce suspended organisations for implicit/default tenants | [jwt-auth.guard.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/common/guards/jwt-auth.guard.ts:74) | Logout/revoke/suspension produces 401/403 on subsequent API calls. |
| GAP-012 | Employee/occupant activation | Issue activation links instead of active accounts with inaccessible random passwords | [occupants.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/occupants/occupants.service.ts:100), [workforce.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/workforce/workforce.service.ts:69) | Employee/occupant receives and completes activation; password reset works. |
| GAP-013 | Role and scope catalogue | Seed missing roles and add role-specific navigation and server-side unit/department/self scope | [permissions package](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/permissions/src/index.ts) | Every role has a valid destination and cannot access out-of-scope records. |
| GAP-014 | Work-order separation of duties | Prevent technician reassignment and manager/self-verification | [work-orders.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/work-orders/work-orders.service.ts:304) | Reassignment and self-verification are rejected. |
| GAP-015 | Housekeeping separation of duties | Require completed logs and prevent self-verification | [housekeeping.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/housekeeping/housekeeping.service.ts:99) | Pending and self-verified logs cannot be approved. |
| GAP-016 | Phase 09 helpdesk/SLA/KB | Complete schemas, services, controllers, queues, portals and worker processing | [Prompt 09 report](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/docs/FACILITY360_PROMPT_09_IMPLEMENTATION_REPORT.md:436) | A ticket can be created, assigned, escalated, resolved and evaluated by CSAT. |
| GAP-017 | Universal property frontend | Connect templates, sites/towers, universal spaces, imports and lifecycle UI | [property-universal.controller.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/properties/property-universal.controller.ts) | Different property types show tailored hierarchy and menus. |
| GAP-018 | Occupancy lifecycle UI/mobile/workers | Complete move, transfer, renewal, expiry and reminder workflows | [occupancy-lifecycle.controller.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/occupancy/occupancy-lifecycle.controller.ts) | Browser/mobile lifecycle operations pass positive and negative E2E tests. |
| GAP-019 | Asset movement | Add approve/reject/start/receive status transitions and bulk movement safeguards | [assets.controller.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/assets/assets.controller.ts:137) | Movement cannot skip approval or move to an unauthorized property. |
| GAP-020 | Asset warranty/AMC/calibration | Add claim decisions, AMC renewals, service visits and certificate workflows | [assets.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/assets/assets.service.ts:308) | Warranty/AMC/calibration records and history are usable end-to-end. |
| GAP-021 | Asset audit/disposal | Add verification, discrepancy reconciliation, approval and final disposal confirmation | [assets.service.ts](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/api/src/modules/assets/assets.service.ts:344) | Audit exceptions reconcile; disposal requires approval and accounting reference. |
| GAP-022 | Asset depreciation/valuation | Implement straight-line, written-down value, partial periods and disposal adjustments | [schema asset depreciation models](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/packages/database/prisma/schema.prisma:8233) | Independently calculated schedules match rounding and residual-value rules. |
| GAP-023 | Asset native QR | Add Expo camera barcode scanning and asset lookup mode | [WorkforceScreen.tsx](/Users/venkateshprasadgupta/Documents/UV%20Group/application/Facility360/apps/mobile/src/screens/WorkforceScreen.tsx:500) | A real camera scan resolves the correct tenant/property asset. |

## 4. P2 - Operational completeness

| ID | Missing/unsafe area | Enhancement required | Acceptance test |
|---|---|---|---|
| GAP-024 | CMMS scheduling | Add technician calendar, skill/location matching and overlap prevention | Two conflicting jobs cannot be scheduled to the same technician at the same time. |
| GAP-025 | Notification delivery | Configure and verify email, SMS, WhatsApp and push delivery with retry/audit workers | A configured provider receives and reports delivery status; unconfigured providers fail honestly. |
| GAP-026 | Procurement/workflows | Add PR/RFQ/quotation comparison, stock stores/items, transfers and physical audits | PR -> RFQ -> PO -> GRN -> three-way match completes. |
| GAP-027 | HR/leave/roster | Complete leave, overtime, roster, training, fleet and insurance workflows | Employee lifecycle, approval and payroll input report complete. |
| GAP-028 | Lease/governance | Add agreements, rent schedules, deposits, NOC and committee governance | Tenant and society workflows persist approved state and audit history. |
| GAP-029 | WMS/3PL | Add warehouse zones/racks/bins, lot/serial, putaway, pick/pack and isolated client inventory | Separate 3PL clients cannot see each other's stock or orders. |
| GAP-030 | DMS/versioning | Add folders, ACL, versioning, expiry and malware/scan policies | Protected documents cannot be read or overwritten outside their scope. |
| GAP-031 | Browser E2E | Add Playwright journeys for login, roles, property, complaint, asset, maintenance and finance | Critical workflows pass in Chromium with success and permission-failure scenarios. |
| GAP-032 | Mobile E2E | Add device/Expo tests for MFA, QR, offline sync, work orders and housekeeping | Critical workforce and resident journeys pass on Android/iOS emulators or devices. |
| GAP-033 | Silent frontend failures | Replace `.catch(() => [])`, `.catch(() => null)` and `.catch(() => undefined)` with explicit errors/retry UI | A 403/500 response is visible and actionable rather than displayed as empty data. |
| GAP-034 | Integration connection testing | Require an actual provider endpoint handshake before marking any integration `CONNECTED` | Real healthy/unhealthy provider probes produce accurate status and logs. |

## 5. P3 - Product quality

| ID | Enhancement | Acceptance test |
|---|---|---|
| GAP-035 | Replace native browser prompts and synthetic UI text with accessible confirmation/modals | No important action relies on `window.prompt()` or hardcoded success text. |
| GAP-036 | Apply the FACILITY360 design system consistently across web and mobile | Tables, forms, loading, empty and error states are responsive and accessible. |
| GAP-037 | Add i18n for English/Hindi and regional packs | All visible labels, validation and reports switch language without untranslated controls. |
| GAP-038 | Add tablet layouts and accessible keyboard/screen-reader support | WCAG 2.1 AA critical flows pass keyboard and contrast checks. |
| GAP-039 | Add scheduled reports and export jobs | CSV/XLSX/PDF exports complete through a worker and return an RBAC-gated download URL. |

## 6. TODO checklist

### Complete

- [x] Repair Prompt 09 migration and reconcile 09/10/11 migration metadata.
- [x] Separate migration owner and runtime database role.
- [x] Apply and verify Phase 11 asset RLS.
- [x] Re-run the database-security suite successfully.
- [x] Fix the 25-request CMMS performance timeout.
- [x] Implement core Prompt 09 Ticket create/list/detail/status/assign/message runtime.
- [x] Add Prompt 09 core Ticket E2E coverage.
- [x] Implement asset movement approve/start/receive/cancel.
- [x] Implement asset disposal approve/start/confirm/cancel.
- [x] Implement warranty claims, AMC visits, audit items and depreciation schedules.
- [x] Block synthetic maintenance/event/amenity payment success.

### In progress

- [ ] Complete Prompt 09 category/catalogue, team/queue, SLA, conversations, KB, CSAT and UI.
- [ ] Complete Prompt 10 inventory parts, scheduling and concurrent PM locking.
- [ ] Complete Prompt 11 insurance, native QR, labels and asset detail UI.
- [ ] Complete Prompt 12 source document and employee lifecycle.
- [ ] Complete verified payment gateway/refund integration.

### Prompt 02

- [ ] `prompt02-clean-migration-replay`
- [ ] `prompt02-closure-workflow`
- [ ] `prompt02-domain-platform-ui`
- [ ] `prompt02-domain-tls-provider`
- [ ] `prompt02-entitlement-enforcement`
- [ ] `prompt02-lifecycle-transition-map`
- [ ] `prompt02-member-role-privilege-test`
- [ ] `prompt02-mobile-org-switcher`
- [ ] `prompt02-notification-workers`
- [ ] `prompt02-playwright-e2e`
- [ ] `prompt02-registration-edge-tests`
- [ ] `prompt02-rls-live-verification`

### Prompt 03

- [ ] `prompt03-account-deletion`
- [ ] `prompt03-account-security-ui-e2e`
- [ ] `prompt03-cookie-production-verification`
- [ ] `prompt03-email-phone-duplicate-tests`
- [ ] `prompt03-lockout-edge-tests`
- [ ] `prompt03-mfa-mobile-enrollment`
- [ ] `prompt03-mobile-native-runtime`
- [ ] `prompt03-real-email-provider`
- [ ] `prompt03-real-sms-provider`
- [ ] `prompt03-realtime-live-revoke`
- [ ] `prompt03-refresh-race-tests`
- [ ] `prompt03-session-device-security`

### Prompt 04

- [ ] `prompt04-approval-rule-completeness`
- [ ] `prompt04-custom-role-lifecycle-e2e`
- [ ] `prompt04-delegation-route-permissions`
- [ ] `prompt04-full-module-scope-tests`
- [ ] `prompt04-full-route-audit`
- [ ] `prompt04-mobile-controller-decorators`
- [ ] `prompt04-mobile-native-rbac`
- [ ] `prompt04-realtime-permission-revoke`
- [ ] `prompt04-redis-cache-failure-tests`
- [ ] `prompt04-role-ui-coverage`

### Prompt 05

- [ ] `prompt05-backup-restore-drill`
- [ ] `prompt05-encryption-sensitive-fields`
- [ ] `prompt05-monitoring-audit-alerting`
- [ ] `prompt05-platform-bypass-controls`
- [ ] `prompt05-pooling-production-test`
- [ ] `prompt05-raw-sql-inventory`

### Prompt 06

- [ ] `prompt06-floor-plan-linking`
- [ ] `prompt06-geofence-validation`
- [ ] `prompt06-map-provider-integration`
- [ ] `prompt06-mixed-use-type-ui`
- [ ] `prompt06-property-e2e-suite`
- [ ] `prompt06-property-import-production`
- [ ] `prompt06-property-lifecycle-transition`
- [ ] `prompt06-property-lifecycle-type-workflows`
- [ ] `prompt06-property-mobile-ui`
- [ ] `prompt06-property-template-versioning`
- [ ] `prompt06-property-web-ui`
- [ ] `prompt06-space-attributes-schema`
- [ ] `prompt06-structure-bulk-actions`

### Prompt 07

- [ ] `prompt07-commercial-tenancy-ui`
- [ ] `prompt07-dedicated-e2e-suite`
- [ ] `prompt07-identity-document-security`
- [ ] `prompt07-mobile-occupancy-ui`
- [ ] `prompt07-move-acceptance-completion`
- [ ] `prompt07-occupancy-background-workers`
- [ ] `prompt07-occupancy-capacity`
- [ ] `prompt07-occupancy-transition-validation`
- [ ] `prompt07-ownership-transfer`
- [ ] `prompt07-person-dedup-merge`
- [ ] `prompt07-property-admin-occupancy-ui`
- [ ] `prompt07-resident-owner-portals`
- [ ] `prompt07-tenancy-renewal-termination`

### Prompt 08

- [ ] `prompt08-browser-e2e`
- [ ] `prompt08-facial-recognition-review`
- [ ] `prompt08-guard-roster-depth`
- [ ] `prompt08-hardware-mock-tests`
- [ ] `prompt08-incident-chain-custody`
- [ ] `prompt08-live-cctv-anpr`
- [ ] `prompt08-mobile-e2e`
- [ ] `prompt08-push-provider`
- [ ] `prompt08-realtime-sos-gate`
- [ ] `prompt08-rfid-nfc-access`
- [ ] `prompt08-security-analytics`
- [ ] `prompt08-sms-email-whatsapp`

### Prompt 09

- [ ] `prompt09-agent-manager-ui`
- [ ] `prompt09-approvals-relations`
- [ ] `prompt09-automation-workers`
- [ ] `prompt09-category-catalogue`
- [ ] `prompt09-csat-surveys`
- [ ] `prompt09-knowledge-base`
- [ ] `prompt09-notification-providers`
- [ ] `prompt09-platform-support-ui`
- [ ] `prompt09-requester-mobile-ui`
- [ ] `prompt09-sla-engine`
- [ ] `prompt09-support-teams-queues`
- [ ] `prompt09-ticket-conversations`
- [ ] `prompt09-workorder-asset-vendor`

### Prompt 10

- [ ] `prompt10-browser-e2e`
- [ ] `prompt10-condition-predictive-sensors`
- [ ] `prompt10-finance-vendor-contract`
- [ ] `prompt10-inventory-parts-integration`
- [ ] `prompt10-maintenance-mtbf-mttr`
- [ ] `prompt10-mobile-e2e`
- [ ] `prompt10-notification-provider`
- [ ] `prompt10-pm-concurrency-locking`
- [ ] `prompt10-sla-escalation-worker`
- [ ] `prompt10-window-prompt-cleanup`
- [ ] `prompt10-work-schedule-calendar`

### Prompt 11

- [ ] `prompt11-asset-ui-detail`
- [ ] `prompt11-condition-meter-inspection`
- [ ] `prompt11-dedicated-e2e-suite`
- [ ] `prompt11-insurance-workflow`
- [ ] `prompt11-mobile-native-qr`
- [ ] `prompt11-printable-identifiers`
- [ ] `prompt11-procurement-finance-integration`

### Prompt 12

- [ ] `prompt12-source-document`
- [ ] `prompt12-employee-lifecycle`
- [ ] `prompt12-leave-overtime`
- [ ] `prompt12-roster-scheduling`
- [ ] `prompt12-biometric-attendance`
- [ ] `prompt12-housekeeping-operations`
- [ ] `prompt12-payroll-data`
- [ ] `prompt12-mobile-workforce`

### Cross-phase

- [ ] `restore-master-prompts`
- [ ] `close-financial-integrity`
- [ ] `complete-asset-workflows`
- [ ] `complete-browser-mobile-e2e`
- [ ] `complete-helpdesk-phase09`
- [ ] `complete-notification-providers`
- [ ] `complete-property-occupancy-ui`
- [ ] `fix-unit-scopes`
- [ ] `harden-session-enforcement`
- [ ] `harden-web-error-ui`
- [ ] `secure-payment-workflows`

## 7. Recommended implementation order

1. Restore source prompts and clean migration replay.
2. Restricted database role and RLS.
3. Session, account activation and scope hardening.
4. Payment, refund and financial integrity.
5. Prompt 09 helpdesk.
6. Prompt 06/07 property and occupancy completion.
7. Prompt 11 asset workflows and native QR.
8. Procurement, HR, lease and WMS domains.
9. Notification, DMS and live integrations.
10. Playwright/mobile E2E and production certification.

Do not begin Phase 12 until migration, RLS and cross-tenant security gates pass.
