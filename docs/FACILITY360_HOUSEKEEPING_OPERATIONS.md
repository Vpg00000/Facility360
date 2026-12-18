# FACILITY360 — Housekeeping Operations

- **Zones & Logs**: `HousekeepingZone` and `HousekeepingLog` require complete checklist answers and block self-verification or verifying `PENDING` logs.
- **Scheduled Tasks & Rework**: `HousekeepingTask` supports idempotent daily generation (`POST /api/v1/housekeeping/tasks/generate`), submission (`SUBMITTED_FOR_INSPECTION`), and supervisor inspection (`APPROVED` / `REJECTED` / `REWORK_REQUIRED` with mandatory `rejectionReason`).
