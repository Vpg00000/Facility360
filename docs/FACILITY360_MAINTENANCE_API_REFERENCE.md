# FACILITY360 — Maintenance API Reference

Base: `/api/v1/work-orders` · Auth: Bearer JWT + `X-Tenant-Id` (+ `X-Property-Id` scope) · Permissions noted per group. All responses `{success, data}`.

## Work orders

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/work-orders?propertyId&status&status&…&type&type&assignedToId&teamId&priority&from&to` | READ | `{items,total}`; status/type accept CSV or repeated params |
| POST | `/work-orders` | MANAGE | createWorkOrderSchema; WO-YYYY-NNNNNN |
| GET | `/work-orders/:id` | READ | full relations (verification, checklist, materials, labour, dispatches, costRef, permit) |
| PATCH | `/work-orders/:id` | EXECUTE/MANAGE | validated transition only |
| POST | `/work-orders/checklist/submit` | EXECUTE | items[]; auto → COMPLETION_SUBMITTED |
| POST | `/work-orders/verify` | MANAGE/APPROVE | approve/reject completion |

## PM

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET/POST | `/work-orders/pm/plans?propertyId` | PM_MANAGE | list / create plan |
| GET | `/work-orders/pm/occurrences?planId&propertyId&status&from&to` | PM_MANAGE | occurrence list |
| POST | `/work-orders/pm/occurrences/generate` | PM_MANAGE | `{planId,fromDate,toDate}` idempotent |
| POST | `/work-orders/pm/occurrences/:id/generate-wo` | PM_MANAGE | idempotent; `{workOrder, alreadyGenerated}` |
| POST | `/work-orders/pm/generate-due` | PM_MANAGE | sweep due plans |
| GET/POST | `/work-orders/pm/schedules` | PM_MANAGE | legacy schedule (retained) |

## Meters

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET | `/work-orders/meters?propertyId` | READ | includes last 5 readings |
| POST | `/work-orders/meters` | PM_MANAGE | register meter + thresholds |
| POST | `/work-orders/meters/readings` | EXECUTE/PM_MANAGE | submit reading; threshold → deduped PREDICTIVE WO |
| GET | `/work-orders/meters/:id/readings` | READ | reading history |

## Templates & inspections

| Method | Path | Perm |
|---|---|---|
| GET/POST | `/work-orders/job-plans`, `/job-plans/:id` | READ / PM_MANAGE (versioned) |
| GET/POST | `/work-orders/checklist-templates` | READ / PM_MANAGE |
| GET/POST | `/work-orders/inspection-templates` | READ / PM_MANAGE (versioned) |
| GET/POST | `/work-orders/inspections` | READ / PM_MANAGE |
| PATCH | `/work-orders/inspections/:id/complete` | PM_MANAGE |

## Teams / technicians / dispatch

| Method | Path | Perm | Notes |
|---|---|---|---|
| GET/POST | `/work-orders/teams` | READ / PM_MANAGE | |
| GET/POST | `/work-orders/technicians` | READ / WORKFORCE_MANAGE | profile unique per user (409 on dup) |
| POST | `/work-orders/dispatch` | ASSIGN/MANAGE | capacity-checked; assignedById optional |
| PATCH | `/work-orders/dispatch/:id/respond` | EXECUTE | assignee-only ACCEPT/DECLINE |
| GET | `/work-orders/dispatches` | READ | filters: workOrderId/technicianId/teamId/status |

## Materials / labour / permits / breakdowns

| Method | Path | Perm | Notes |
|---|---|---|---|
| POST | `/work-orders/:id/materials` | EXECUTE/MANAGE | request material |
| POST | `/work-orders/:id/labour` | EXECUTE/MANAGE | labour entry |
| PATCH | `/work-orders/materials/:id/approve` | APPROVE/MANAGE | `{quantityApproved}` |
| POST | `/work-orders/safety-permits` | MANAGE | create permit |
| PATCH | `/work-orders/safety-permits/:id/approve` | APPROVE/MANAGE | |
| GET | `/work-orders/safety-permits` | READ | |
| POST | `/work-orders/breakdowns` | EXECUTE/MANAGE | report breakdown |
| PATCH | `/work-orders/breakdowns/:id/resolve` | MANAGE | resolution notes |
| GET | `/work-orders/breakdowns` | READ | |
| POST | `/work-orders/failure-analysis` | MANAGE | `@@unique([breakdownId])` |
| GET | `/work-orders/failure-analyses` | READ | |
| POST | `/work-orders/downtimes` | EXECUTE/MANAGE | downtime record |
| GET | `/work-orders/downtimes` | READ | |
| POST | `/work-orders/cost-references` | MANAGE | vendor/service cost ref |

## Reporting

| Method | Path | Perm |
|---|---|---|
| GET | `/work-orders/dashboard?propertyId` | READ |
