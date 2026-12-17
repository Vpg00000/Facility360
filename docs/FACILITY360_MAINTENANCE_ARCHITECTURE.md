# FACILITY360 — Maintenance (CMMS) Architecture

**Phase:** Master Prompt 10 · **Status:** Implemented & tested (commit `2bb45a2`)

## 1. Module map

```
apps/api/src/modules/work-orders/
├── work-orders.controller.ts   ~800 lines — all HTTP routes
├── work-orders.service.ts      ~2,800 lines — domain logic
└── (registered in app.module.ts)

packages/validation/src/index.ts — 30+ Zod schemas + types
packages/database/prisma/schema.prisma — 19 maintenance models
services/background-workers/src/main.ts — 3 BullMQ queues
apps/web/components/MaintenanceWorkspace.tsx — property-admin "Maintenance CMMS" tab
apps/mobile/src/screens/WorkforceScreen.tsx — technician workflow + offline queue
packages/mobile-sdk/src/index.ts — WORK_ORDER_CHECKLIST, METER_READING_SUBMIT
```

## 2. Domain areas → code

| Area | Models | Service methods | Routes |
|---|---|---|---|
| Work orders | `WorkOrder`, `WorkOrderChecklist`, `MaintenanceVerification` | `createWorkOrder`, `updateWorkOrder`, `getWorkOrder`, `listWorkOrders`, `submitChecklist`, `verifyWorkOrder` | `/work-orders`, `/:id`, `/checklist/submit`, `/verify` |
| PM engine | `MaintenancePlan`, `MaintenanceOccurrence` | `createMaintenancePlan`, `listMaintenancePlans`, `listMaintenanceOccurrences`, `generatePmOccurrences`, `generateWorkOrderFromOccurrence`, `generateDuePmWorkOrders` | `/work-orders/pm/*` |
| Meters | `MaintenanceMeter`, `MeterReading` | `createMaintenanceMeter`, `submitMeterReading`, `listMeters`, `listMeterReadings` | `/work-orders/meters*` |
| Templates | `MaintenanceJobPlan`, `MaintenanceChecklistTemplate`, `InspectionTemplate`, `JobPlanVersion` | `createJobPlan`, `listJobPlans`, `getJobPlan`, `createChecklistTemplate`, `listChecklistTemplates`, `createInspectionTemplate`, `listInspectionTemplates` | `/work-orders/job-plans*`, `/checklist-templates`, `/inspection-templates` |
| Inspections | `MaintenanceInspection` | `createInspection`, `completeInspection`, `listInspections` | `/work-orders/inspections*` |
| Teams/techs/dispatch | `MaintenanceTeam`, `TechnicianProfile`, `WorkOrderDispatch` | `createMaintenanceTeam`, `listTeams`, `createTechnicianProfile`, `listTechnicianProfiles`, `dispatchWorkOrder`, `respondToDispatch`, `listDispatches` | `/work-orders/teams`, `/technicians`, `/dispatch*` |
| Materials/labour/cost | `WorkOrderMaterial`, `WorkOrderLabour`, `MaintenanceCostReference` | `addMaterial`, `addLabour`, `approveMaterial`, `createCostReference` | `/work-orders/:id/materials|labour`, `/materials/:id/approve`, `/cost-references` |
| Safety | `SafetyPermit` | `createSafetyPermit`, `approveSafetyPermit`, `listSafetyPermits` | `/work-orders/safety-permits*` |
| Breakdowns/downtime/FA | `MaintenanceBreakdown`, `DowntimeRecord`, `FailureAnalysis` | `recordBreakdown`, `resolveBreakdown`, `listBreakdowns`, `recordDowntime`, `listDowntimes`, `recordFailureAnalysis`, `listFailureAnalyses` | `/work-orders/breakdowns*`, `/downtimes`, `/failure-analysis`, `/failure-analyses` |
| Reporting | — | `getMaintenanceDashboard` | `GET /work-orders/dashboard` |

## 3. Cross-cutting design

- **Tenant isolation:** every method uses `requireTenantId(ctx)` + `prisma.withTenant(tenantId, tx => …)`; property scope via `assertPropertyAccess`/`propertyScopeWhere`. RLS policies on all maintenance tables (migration `20261225000000_prompt10_maintenance_cmms`).
- **Permissions:** `ops:work_orders:read|manage|execute|assign|approve|close`, `PM_MANAGE`, `WORKFORCE_MANAGE` via `RequirePermissions` + `tenant-permission.guard`.
- **Audit:** `AuditService.record` on every mutation (WO lifecycle, PM generation, dispatch, permits, meter readings, breakdowns).
- **Realtime:** `work_order:status_changed` published on transitions; notifications on create/dispatch/checklist.
- **Idempotency:** WO numbers via transaction-scoped `MAX(woNumber)` sequence; occurrences via `@@unique([planId, scheduledAt])`; occurrence→WO via `generatedWorkOrderId @unique`; meter alerts deduped on open predictive WO.

## 4. Ticket ↔ work-order boundary

`Complaint` (Phase 09 helpdesk) is *referenced* by `WorkOrder.complaintId` — validated same-tenant + same-property at creation (`assertComplaintInTenantProperty`). Completion of a WO syncs the linked complaint to RESOLVED. PM/meter/inspection/breakdown WOs carry `planId`/`occurrenceId`/`inspectionId`/`breakdownId` origins and never require a ticket.

## 5. Integration boundaries (later phases)

| Integration | Status |
|---|---|
| Inventory stock issue/return | `WorkOrderMaterial` states REQUESTED→APPROVED→ISSUED→RETURNED/CANCELLED; no warehouse engine (Phase 13) |
| Procurement | Material shortage → WAITING_FOR_PARTS status; no auto-PO |
| Finance | `WorkOrderLabour`/`MaintenanceCostReference` store operational cost refs only |
| Vendors/contracts | `SafetyPermit`/vendor fields are references; Phase 13/17 own management |
| Sensor/IoT condition monitoring | `conditionBasedConfigJson` column exists; no verified sensor feed — no fabricated predictive results |
