# FACILITY360 — Maintenance Checklists & Inspections

## Templates

- **`MaintenanceChecklistTemplate`** — code (unique/tenant), name, `MaintenanceCategory`, `itemsJson` ordered item definitions, description, isActive. `GET/POST /work-orders/checklist-templates`.
- **`InspectionTemplate`** — versioned (`[tenantId, code, version]` + `previousVersionId` chain), category, `itemsJson`, result rules. `GET/POST /work-orders/inspection-templates`.

### Item model (itemsJson)

Each item: `label`, `type` (yes_no | pass_fail | numeric | text | selection | date | photo | measurement | observation | acknowledgement), `required`, and type constraints (`min`/`max` for numeric/measurement, `options` for selection).

## Checklist instances on work orders

`WorkOrderChecklist` snapshots template items at submit time — `itemsJson`, `completedItemsCount`, `totalItemsCount`, `allRequiredCompleted`, `submittedById/At`. Editing a template never rewrites submitted checklists.

`POST /work-orders/checklist/submit {workOrderId, items[], submittedById?}`:
- Validates required items answered and numeric ranges.
- Upserts the WO's checklist record.
- When all required items complete and WO is IN_PROGRESS → auto-transition to COMPLETION_SUBMITTED.

## Inspections

`MaintenanceInspection` — inspectionNumber, templateId (+version snapshot), propertyId, assetId?, workOrderId?, scheduledAt, status (SCHEDULED→IN_PROGRESS→COMPLETED), itemResultsJson, `overallResult` ∈ **PASS / PASS_WITH_OBSERVATION / FAIL / NOT_APPLICABLE / PENDING**, completedAt, completedById.

- `POST /work-orders/inspections` — schedule from template.
- `PATCH /work-orders/inspections/:id/complete` — record result; FAIL/PASS_WITH_OBSERVATION can link a corrective WO (`inspectionId` preserved on the WO).
- `GET /work-orders/inspections?propertyId&assetId&status&from&to`.

## Rules

- Failed checklist item ≠ failed WO — completion path still requires supervisor verification.
- Inspection FAIL generates follow-up WO linkage, never silently marks repair done.
- Only valid `InspectionResult` values accepted; PENDING until completed.
- Checklist/inspection evidence photos reference the existing media/storage module (URL confirmation required before treated as uploaded).
