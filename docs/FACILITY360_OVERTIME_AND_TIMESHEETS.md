# FACILITY360 — Overtime and Timesheets

- **Overtime**: `OvertimeRequest` tracks `workDate`, `minutes`, `reason`, and approval status (`SUBMITTED` -> `APPROVED` / `REJECTED` / `PAID`).
- **Timesheets**: `TimesheetEntry` (`POST /api/v1/workforce-ops/timesheets`) validates `1 <= minutes <= 1440`, property scope, and blocks self-approval (`SELF_APPROVAL_DENIED`).
