# FACILITY360 — Asset Maintenance Integration

- Reuses Phase 10 `WorkOrder`, `MaintenanceSchedule`, and `MaintenanceMeter` models directly via `assetId`.
- Asset maintenance history is queried from canonical work orders and PM schedules without creating a parallel maintenance history table.
