# FACILITY360 — Asset Lifecycle

- **States**: `REGISTERED`, `INSTALLED`, `COMMISSIONED`, `IN_SERVICE`, `UNDER_MAINTENANCE`, `UNDER_REPAIR`, `TEMPORARILY_OUT_OF_SERVICE`, `UNDER_CALIBRATION`, `TRANSFER_PENDING`, `RETIRED`, `DISPOSED`, `LOST`, `STOLEN`, `ARCHIVED`.
- **Auditability**: Every transition via `POST /api/v1/assets/:id/lifecycle` records an immutable `AssetLifecycleEvent` with actor, timestamp, and reason.
