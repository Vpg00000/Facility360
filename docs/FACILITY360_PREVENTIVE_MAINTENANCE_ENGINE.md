# FACILITY360 — Preventive Maintenance Engine

## Models

- **`MaintenancePlan`** — name, code, propertyId, assetId?, jobPlanId?, checklistTemplateId?, assignedTeamId?, frequency (`PmFrequency`: DAILY/WEEKLY/MONTHLY/QUARTERLY/ANNUAL/CUSTOM…), `customIntervalDays`, `specificWeekdays[]`, `specificDaysOfMonth[]`, `specificDates[]`, `meterBasedConfigJson`, `conditionBasedConfigJson`, `maintenanceWindowStart/End` (HH:MM strings), start/end dates, priority, category, version/previousVersionId, isActive.
- **`MaintenanceOccurrence`** — planId, propertyId, assetId?, `scheduledAt`, `dueAt`, status (PENDING/GENERATED/CANCELLED/…), `planVersion`, `planSnapshotJson` (immutable plan copy), `generatedWorkOrderId @unique`, `generationAttemptedAt`.

## Generation flow

`POST /work-orders/pm/occurrences/generate {planId, fromDate, toDate}` → walks `cursor` from `max(plan.startDate, fromDate)` while `cursor <= min(toDate, plan.endDate)`, stepping via `advanceDate(cursor, plan.frequency)` (UTC calendar arithmetic — month/year rollover handled by `setUTCMonth`/`setUTCFullYear`; CUSTOM uses `customIntervalDays`).

**Idempotency:** before each create, `findFirst({planId, scheduledAt: cursor})` skips existing; `@@unique([planId, scheduledAt])` is the DB backstop. Safe under worker retries, restarts, concurrent workers, manual regeneration.

## Occurrence → Work Order

`POST /work-orders/pm/occurrences/:id/generate-wo` — creates WO (type PREVENTIVE, status PLANNED, `planId`+`occurrenceId` refs, title `[PM] <plan> — <asset>`, plannedStart/End + slaDueAt from occurrence), then sets occurrence `status=GENERATED`, `generatedWorkOrderId`. Repeat call returns `{alreadyGenerated: true, workOrder}` — never duplicates.

## Scheduling

- `POST /work-orders/pm/generate-due` and BullMQ `facility360-pm-occurrence` (15 min) sweep active plans and generate occurrences in a lookback window.
- Legacy `maintenanceSchedule` sweep (`facility360-pm-sweep`) retained for backward compatibility.
- Dashboard surfaces `dueOccurrences`, `overdueOccurrences`, `generatedLast30d`, `compliancePercent`.

## Recurrence honesty notes

- `specificWeekdays`/`specificDaysOfMonth`/`specificDates`/`meterBasedConfigJson`/`conditionBasedConfigJson` are **stored configuration**; the engine currently advances on `frequency` (+`customIntervalDays`). Fine-grained calendar rules (holidays, month-end pinning, pause/resume) are schema-ready but not yet evaluated — documented limitation, not simulated.
- Missed-occurrence recovery = regeneration over a date window is idempotent by design.

## Meter-based trigger

See `FACILITY360_MAINTENANCE_API_REFERENCE.md` §Meters: `submitMeterReading` compares `readingValue >= nextServiceThreshold` → creates one PREDICTIVE WO (`[Meter Alert] …`) unless an open alert WO for that meter exists.
