# FACILITY360 — Permit to Work & Inspections

- **PTW Lifecycle:** `REQUESTED -> APPROVED -> ACTIVE -> SUSPENDED / CLOSED` via `POST /enterprise/permits/:id/transition`.
- **Segregation of Duties:** Requester cannot approve their own work permit (`403 Forbidden`).
- **Inspections:** Reuses Phase 10/12 `WorkOrder` and `MaintenanceInspection` engines.
