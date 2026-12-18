# FACILITY360 — Biometric Integration

- **Device Registry**: `AttendanceDevice` (`POST /api/v1/workforce-ops/devices`) defaults to `status: "UNCONFIGURED"` (never fake `CONNECTED`).
- **Event Ingestion**: `POST /api/v1/workforce-ops/devices/events` validates device-to-property scope, employee lifecycle status, prevents duplicate check-in timestamps (`DUPLICATE_DEVICE_EVENT`), and updates `lastHeartbeatAt`.
