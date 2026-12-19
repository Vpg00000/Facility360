# FACILITY360 — Hospitality Operations

- **Room Readiness (`hospitality_room_statuses`):** `VACANT_CLEAN | VACANT_DIRTY | OCCUPIED_CLEAN | OCCUPIED_DIRTY | CLEANING_IN_PROGRESS | INSPECTION_PENDING | READY_FOR_USE | MAINTENANCE_HOLD | OUT_OF_SERVICE`.
- **Safety Guard:** `IndustryOperationsService.upsertHospitalityRoom` rejects `READY_FOR_USE` if `maintenanceHold === true` or if housekeeping/inspection have not passed.
