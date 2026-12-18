# FACILITY360 — Shift and Roster Management

- **Shift Templates**: `Shift` model per property with start/end times and geofence radius.
- **Duty Rosters**: `WorkforceRosterEntry` (`SCHEDULED` -> `PUBLISHED`) prevents double-booking on `(tenantId, employeeId, rosterDate)` and blocks inactive/separated employees.
- **Integration**: Reuses Phase 08 `GuardShift` for security gate rosters and Phase 10 `WorkOrderDispatch` for technician scheduling.
