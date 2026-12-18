# FACILITY360 — Asset Audit and Disposal

- **Physical Audits**: `POST /api/v1/assets/audits` and `PATCH /api/v1/assets/audits/:auditId/items/:assetId` record physical verification outcomes (`VERIFIED`, `NOT_FOUND`, `LOCATION_MISMATCH`, etc.) without silently mutating the asset register.
- **Replacement & Disposal**: `POST /api/v1/assets/:id/replacement-proposals`, `PATCH /api/v1/assets/replacement-proposals/:proposalId`, `POST /api/v1/assets/:id/disposals`, and `PATCH /api/v1/assets/disposals/:disposalId/status` (`APPROVE`/`REJECT`/`START`/`CONFIRM`/`CANCEL`).
