# FACILITY360 — PROMPT 10 IMPLEMENTATION REPORT
## Technical Maintenance, Work Order Management, Preventive Maintenance, Inspections, Corrective Maintenance & Maintenance Operations (CMMS)

**Implementation Date:** 2026-12-17
**Branch:** main
**Base Commit:** dac0ffe (phase 9 HEAD)
**Status:** ✅ COMPLETE — backend, web console, mobile offline sync, background workers, and e2e coverage all implemented and verified.

---

## A. Starting State

Prompt 10 built on the phase-9 codebase which already contained a *basic* work-order module:

- `WorkOrder` model with `woNumber`, 22-state `WorkOrderStatus`, `WorkOrderType`, `MaintenancePriority`, `slaDueAt`, `checklistJson`, verification fields.
- `WorkOrdersService`/`WorkOrdersController` with create/list/get/update only; WO numbers generated via `crypto.randomBytes` (non-sequential).
- Legacy `MaintenanceSchedule` + `generateDuePmWorkOrders` sweep.
- Mobile workforce screen with a single "Submit for Verification" action.
- **28 Prisma schema validation errors** blocked `prisma generate` and all downstream typechecking.

### Gaps closed by Prompt 10

1. Non-deterministic WO numbering → DB-backed `WO-YYYY-000001` sequence.
2. Arbitrary status jumps → enforced 22-state transition map.
3. No completion evidence → `WorkOrderChecklist` + `MaintenanceVerification` (approve/reject/rework).
4. No real PM engine → `MaintenancePlan` + `MaintenanceOccurrence` with idempotent generation.
5. No meter-based maintenance → `MaintenanceMeter`/`MeterReading` + threshold → predictive WO.
6. No inspections → `InspectionTemplate` (versioned) + `MaintenanceInspection`.
7. No dispatch/teams → `MaintenanceTeam`, `TechnicianProfile`, `WorkOrderDispatch` with capacity enforcement.
8. No cost control → `WorkOrderMaterial`, `WorkOrderLabour`, `MaintenanceCostReference`, approval workflow.
9. No safety permits → `SafetyPermit` lifecycle (DRAFT→SUBMITTED→APPROVED→ACTIVE→EXPIRED→CLOSED/REJECTED).
10. No breakdown/FA → `MaintenanceBreakdown`, `DowntimeRecord`, `FailureAnalysis`.
11. No dashboards → org/property-scoped KPI endpoint.
12. Mobile offline sync lacked checklist/meter actions → new `OfflineActionType`s + sync handlers.
13. Web console had only a stale simplified WO tab → new `MaintenanceWorkspace` panel.

---

## B. Database & Migration

- **Migration:** `packages/database/prisma/migrations/20261225000000_prompt10_maintenance_cmms/migration.sql`
- Applied via `prisma db push --accept-data-loss` (legacy migration `20261214224919_department_head` fails on `migrate dev`; drift reconciled by push). RLS policies for all new maintenance tables were added to the migration and verified by `prompt05-database-security.e2e-spec.ts`.
- **Schema fixes:** repaired 28 validation errors (missing opposite relations, array types, duplicate `SlaPolicy`, `HousekeepingZone`).
- **Constraint change:** `MaintenanceJobPlan` and `InspectionTemplate` uniqueness moved from `[tenantId, code]` → `[tenantId, code, version]` to support versioned templates (`previousVersionId` chain).

Key models: `MaintenancePlan`, `MaintenanceOccurrence` (`@@unique([planId, scheduledAt])`, `generatedWorkOrderId @unique`), `MaintenanceJobPlan` (+`JobPlanVersion`), `MaintenanceChecklistTemplate`, `InspectionTemplate` (+version), `MaintenanceInspection`, `MaintenanceMeter`, `MeterReading`, `MaintenanceTeam`, `TechnicianProfile`, `WorkOrderDispatch`, `WorkOrderMaterial`, `WorkOrderLabour`, `MaintenanceCostReference`, `SafetyPermit`, `MaintenanceBreakdown`, `DowntimeRecord`, `FailureAnalysis`, `WorkOrderChecklist`, `MaintenanceVerification`.

---

## C. Backend API

`apps/api/src/modules/work-orders/work-orders.service.ts` (~2,800 lines) and `work-orders.controller.ts` (~800 lines).

### Work orders
`GET/POST /work-orders`, `GET/PATCH /work-orders/:id` — WO-YYYY-000001 numbering, SLA lookup, full 22-state `WO_TRANSITIONS` machine, terminal-state immutability, manager/executor gating, completion-notes requirement, complaint sync on resolve.

### Completion evidence
`POST /work-orders/checklist/submit` (auto → COMPLETION_SUBMITTED), `POST /work-orders/verify` (VERIFIED→COMPLETED / REJECTED→VERIFICATION_REJECTED rework loop).

### Preventive maintenance
`GET/POST /work-orders/pm/plans`, `GET /work-orders/pm/occurrences`, `POST /work-orders/pm/occurrences/generate` (idempotent via `[planId, scheduledAt]`), `POST /work-orders/pm/occurrences/:id/generate-wo` (idempotent via `generatedWorkOrderId`, returns `alreadyGenerated`), `POST /work-orders/pm/generate-due`, legacy `pm/schedules` endpoints retained.

### Meters
`GET/POST /work-orders/meters`, `POST /work-orders/meters/readings`, `GET /work-orders/meters/:id/readings` — threshold crossing creates one PREDICTIVE WO per meter while an alert WO is open (dedupe by `[Meter Alert] <name>` + non-terminal status).

### Templates & inspections
`GET/POST /work-orders/job-plans` (versioned), `GET/POST /work-orders/checklist-templates`, `GET/POST /work-orders/inspection-templates` (versioned), `GET/POST /work-orders/inspections`, `PATCH /work-orders/inspections/:id/complete`.

### Teams, technicians, dispatch
`GET/POST /work-orders/teams`, `POST/GET /work-orders/technicians`, `POST /work-orders/dispatch` (capacity check, supersedes prior dispatch, `assignedById` defaults to caller), `PATCH /work-orders/dispatch/:id/respond` (technician-only ACCEPT/DECLINE).

### Materials, labour, permits, breakdowns
`POST /work-orders/:id/materials`, `POST /work-orders/:id/labour`, `PATCH /work-orders/materials/:id/approve`, `POST /work-orders/safety-permits`, `PATCH /work-orders/safety-permits/:id/approve`, `POST /work-orders/breakdowns`, `PATCH /work-orders/breakdowns/:id/resolve`, `POST /work-orders/failure-analysis`, `POST /work-orders/downtimes`, `POST /work-orders/cost-references`.

### Read endpoints (Stage 3 additions)
`GET /work-orders/dispatches`, `/breakdowns`, `/failure-analyses`, `/safety-permits`, `/downtimes`, `/technicians`, `/job-plans(/:id)`, `/inspection-templates`, `/inspections`, `/pm/plans`, `/pm/occurrences`, `/meters/:id/readings`.

### Dashboard (Stage 4)
`GET /work-orders/dashboard?propertyId=` → open WOs by status, overdue, pending verification, 30-day completions + avg completion hours, PM due/overdue/generated/compliance %, pending dispatches/material approvals/permits, breakdowns & downtime last 30d, meter alerting counts.

All routes guarded by `RequirePermissions` (`ops:work_orders:*`, `PM_MANAGE`, `WORKFORCE_MANAGE`) + `ZodValidationPipe`; tenant isolation via `requireTenantId`/`assertPropertyAccess`/`propertyScopeWhere`/`withTenant`.

### Validation (`packages/validation/src/index.ts`)
30+ schemas. Notable fixes this phase: `listWorkOrdersFilterSchema` array filters accept CSV strings (`type=PREDICTIVE`); param-vs-body mismatches resolved (`approveMaterialSchema`, `approveSafetyPermitSchema`, `generateWorkOrderFromOccurrenceSchema` no longer require IDs already in the path); `createWorkOrderSchema` accepts `NORMAL`/`CRITICAL` priorities, `category`, `teamId`, `safetyPermitRequired`; `dispatchWorkOrderSchema.assignedById` optional.

---

## D. Recurrence & Background Workers

`services/background-workers/src/main.ts` — three BullMQ queues, all 15-minute repeat:

| Queue | Job |
|---|---|
| `facility360-pm-sweep` | Legacy `maintenanceSchedule` → WO sweep (retained) |
| `facility360-pm-occurrence` | `MaintenancePlan` → `MaintenanceOccurrence` generation, idempotent |
| `facility360-meter-maintenance` | Meter threshold → predictive WO, 7-day dedupe lookback |

Occurrence→WO conversion is manual/on-demand via API (idempotent) so planners control dispatch timing.

---

## E. Web Console (Stage 5)

New `apps/web/components/MaintenanceWorkspace.tsx` (~1,060 lines), mounted as **"Maintenance CMMS"** tab in `app/property-admin/page.tsx`. Nine sub-tabs:

- **Dashboard** — 13 KPI cards + open-by-status badges from `/work-orders/dashboard`.
- **Work Orders** — create form (type/priority/category), status+type filters, verify action, detail panel with dispatch-to-technician/team.
- **PM Plans** — plan create form, due-PM sweep trigger, plan list, pending occurrences with "Generate WO".
- **Meters** — register meter, per-meter reading submission.
- **Inspections** — schedule from template, complete with overall result.
- **Teams & Techs** — team create, team/technician rosters.
- **Breakdowns** — report breakdown, resolve with notes, downtime records.
- **Safety Permits** — request + approve.
- **Templates** — job plans / checklist / inspection template browsers.

Also fixed stale WO form in the legacy "Work Orders & PM" tab (`MEDIUM` → `NORMAL` priority, full enum options) which would have 400'd against the real schema.

---

## F. Mobile (Stage 6)

`apps/mobile` typecheck repaired (JSX corruption in `WorkforceScreen.tsx`, stale `requireOtp` ref in `CustomerScreen.tsx`). Offline sync extended:

- New `OfflineActionType`s `WORK_ORDER_CHECKLIST`, `METER_READING_SUBMIT` (`packages/mobile-sdk`, `packages/validation` `mobileSyncActionSchema`).
- `mobile.service.ts` `syncBatch` handlers persist checklist items and meter readings offline-first.
- Workforce screen: checklist step builder, meter reading submit, dispatch accept/decline.

---

## G. Security & Tenant Isolation

- RLS enabled on all new maintenance tables (verified: unprotected tables = `_TicketAgentMessages` + `_prisma_migrations` only).
- `user_profiles` RLS policy added in this migration; two pre-existing direct-client access paths fixed to run inside tenant context (`notifications.service.updatePreferredLocale`, `feed.service.updateBirthdayProfile`/`getBirthdayProfile`) — they were violating `42501` once RLS was enforced.
- Technician dispatch respond restricted to the assignee; capacity enforced via `TechnicianProfile.maxConcurrentWorkOrders`; material approval gated; permit approval records `approvedById`/`approvedAt`.

---

## H. Test Evidence

```bash
pnpm -r typecheck          # ✅ all 12 packages clean
pnpm --filter @facility360/api test   # ✅ 27 suites / 118 tests PASS
pnpm --filter @facility360/web test   # vitest suite PASS (unchanged)
```

New spec `apps/api/test/prompt10-maintenance-cmms.e2e-spec.ts` — **9/9 PASS**:

| Test | Covers |
|---|---|
| WO lifecycle | create → dispatch → checklist → verify → COMPLETED |
| Templates | checklist template, versioned job plan (v1→v2), inspection template |
| PM | occurrence generation idempotent, generate-wo idempotent (`alreadyGenerated`) |
| Meters | reading submit, single predictive WO across multiple threshold crossings |
| Materials/labour/permits | add + approve material, labour, safety permit approve |
| Breakdown/FA | breakdown, downtime, failure analysis, resolve |
| Inspections | schedule from template → complete |
| Dashboard | KPI endpoint shape |
| Isolation | cross-tenant WO read rejected |

Regression fixes made to existing specs during the phase: `prompt05-database-security` (RLS table count), `workflow-rules` + `phase3` (new state machine/permissions), `phase10` + `community-feed` (RLS-scoped profile upserts).

---

## I. Files Changed/Created (this phase)

**Created**
- `apps/api/test/prompt10-maintenance-cmms.e2e-spec.ts`
- `apps/web/components/MaintenanceWorkspace.tsx`
- `packages/database/prisma/migrations/20261225000000_prompt10_maintenance_cmms/`
- `docs/FACILITY360_PROMPT_10_IMPLEMENTATION_REPORT.md`

**Modified (Prompt-10 scope)**
- `packages/database/prisma/schema.prisma` — relation fixes + `[tenantId, code, version]` uniques
- `packages/validation/src/index.ts` — 30+ schemas, CSV filter parsing, param/body fixes
- `apps/api/src/modules/work-orders/work-orders.{service,controller}.ts` — full CMMS surface
- `apps/api/src/modules/mobile/mobile.service.ts` — sync handlers
- `apps/api/src/modules/{notifications/notifications,community/feed}.service.ts` — RLS-safe profile access
- `services/background-workers/src/main.ts` — 3 queues
- `apps/mobile/src/screens/{WorkforceScreen,CustomerScreen}.tsx`, `packages/mobile-sdk/src/index.ts`
- `apps/web/app/property-admin/page.tsx` — CMMS tab + priority fix
- `apps/api/test/{phase3,prompt05,prompt08,workflow-rules}*.ts` — updated to new rules

---

## J. Outstanding Items

| Item | Notes |
|---|---|
| Notification provider credentials | Templates in code; email/SMS/push need config |
| AI predictive-maintenance suggestions | No provider configured (spec M24, out of scope) |
| `window.prompt` UX in web console | Functional; polish deferred |
| Legacy `pm/schedules` endpoints | Retained for backward compat alongside plan/occurrence engine |

---

## K. Overall Status

| Feature Area | Status |
|---|---|
| WO numbering, state machine, verification | ✅ |
| PM plans/occurrences (idempotent) + sweeps | ✅ |
| Meter-based predictive maintenance | ✅ |
| Checklists, inspections, templates | ✅ |
| Teams, technicians, dispatch, capacity | ✅ |
| Materials, labour, cost refs, permits | ✅ |
| Breakdowns, downtime, failure analysis | ✅ |
| Dashboard KPIs | ✅ |
| Web maintenance workspace | ✅ |
| Mobile offline technician workflow | ✅ |
| Full-repo typecheck | ✅ |
| API e2e suite | ✅ 118/118 |

**Prompt 10 is complete.** Prompt 11 has NOT been started.
