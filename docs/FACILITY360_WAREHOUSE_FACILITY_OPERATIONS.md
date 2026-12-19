# FACILITY360 — Warehouse Facility Operations

- **Dock Scheduling (`warehouse_dock_schedules`):** `POST /enterprise/warehouse/docks` prevents overlapping reservations (`409 Conflict`) at the same `propertyId` and `dockCode`.
- **Cold Storage & Inventory:** Integrates Phase 13 warehouse inventory with Phase 16 `EnvironmentalReading` temperature monitoring.
