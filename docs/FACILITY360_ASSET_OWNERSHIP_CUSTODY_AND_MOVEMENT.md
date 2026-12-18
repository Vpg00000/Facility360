# FACILITY360 — Asset Ownership, Custody and Movement

- **Ownership**: `POST /api/v1/assets/:id/ownership` records `ORGANISATION_OWNED`, `CLIENT_OWNED`, `VENDOR_OWNED`, or `LEASED`.
- **Custody**: `POST /api/v1/assets/:id/custody` tracks custodian assignment and handover.
- **Movement**: Single (`POST /api/v1/assets/:id/movements`) and bulk (`POST /api/v1/assets/movements/bulk` with partial-failure reporting) movements follow `REQUESTED -> APPROVED -> IN_TRANSIT -> RECEIVED` (`PATCH /assets/movements/:movementId/status`), updating asset location only upon receipt.
