# FACILITY360 — Asset API Reference

- **Register & Labels**: `GET/POST /assets`, `GET /assets/dashboard`, `GET /assets/export`, `GET/PATCH /assets/:id`, `GET /assets/qr/:qrToken`, `GET /assets/:id/label`, `POST /assets/:id/identifiers`.
- **Lifecycle, Condition, Ownership, Custody**: `POST /assets/:id/lifecycle`, `POST /assets/:id/condition-assessments`, `POST /assets/:id/ownership`, `POST /assets/:id/custody`.
- **Movement**: `POST /assets/:id/movements`, `POST /assets/movements/bulk`, `PATCH /assets/movements/:movementId/status`.
- **Warranty, AMC, Calibration, Insurance**: `POST /assets/:id/warranties`, `POST /assets/:id/warranty-claims`, `PATCH /assets/warranty-claims/:claimId`, `POST /assets/amcs`, `POST /assets/amcs/:amcId/visits`, `POST /assets/:id/calibrations`, `POST /assets/:id/calibrations/:calibrationId/records`, `GET/POST /assets/:id/insurance`.
- **Depreciation, Audits, Replacement, Disposal**: `POST /assets/:id/depreciation`, `POST /assets/audits`, `PATCH /assets/audits/:auditId/items/:assetId`, `GET /assets/replacement-proposals`, `POST /assets/:id/replacement-proposals`, `PATCH /assets/replacement-proposals/:proposalId`, `POST /assets/:id/disposals`, `PATCH /assets/disposals/:disposalId/status`.
