# FACILITY360 — Maintenance Job Plans, Checklists & Inspections

## Job plans (`MaintenanceJobPlan` + `JobPlanVersion`)

Reusable, versioned work procedures: name, code, category, description, `expectedDurationMinutes`, `requiredSkillsJson`, `tasksJson` (ordered steps), `checklistTemplateId?`, `materialsJson`, `safetyRequirementsJson`, `toolsJson`, `approvalRequired`, `version`, `previousVersionId`, isActive.

- **Versioning:** `POST /work-orders/job-plans` — if a plan with the same `code` exists, creates version N+1 linked via `previousVersionId` (uniqueness `[tenantId, code, version]`). Historical WOs keep `planSnapshotJson`/references to the version used — template edits never rewrite history.
- `GET /work-orders/job-plans`, `GET /work-orders/job-plans/:id` (with versions).

## Checklist templates (`MaintenanceChecklistTemplate`)

Named, coded templates per `MaintenanceCategory` with `itemsJson` (ordered items: label, type yes/no|numeric|text|photo, required flag, min/max for numerics). Unique per `[tenantId, code]`. `GET/POST /work-orders/checklist-templates`.

## Inspections (`InspectionTemplate` + `MaintenanceInspection`)

- **`InspectionTemplate`** — versioned like job plans (`[tenantId, code, version]`), `itemsJson` checklist + `resultRulesJson`.
- **`MaintenanceInspection`** — links template version, property, optional asset/WO, `scheduledAt`, status SCHEDULED→IN_PROGRESS→COMPLETED, per-item results, `overallResult` ∈ PASS / PASS_WITH_OBSERVATION / FAIL / NOT_APPLICABLE / PENDING.
- `POST /work-orders/inspections` schedules; `PATCH /work-orders/inspections/:id/complete` records result. FAIL/PASS_WITH_OBSERVATION findings can spawn a corrective WO (`inspectionId` link preserved).

## Runtime checklists on work orders

`WorkOrderChecklist` (per-WO instance): `itemsJson` snapshot, `completedItemsCount`/`totalItemsCount`, `allRequiredCompleted`, submittedBy/At. `POST /work-orders/checklist/submit` validates required items; when all required complete and WO is IN_PROGRESS it auto-transitions → COMPLETION_SUBMITTED. Template edits never mutate submitted checklist snapshots.

## Rules enforced

- Required items must be answered; numeric readings validated against item min/max.
- Failed inspection ≠ completed repair — corrective WO is a separate linked record.
- Checklist/inspection versions preserved; no silent template mutation of history.
