# FACILITY360 — Asset Warranty and AMC

- **Warranty & Claims**: `POST /api/v1/assets/:id/warranties`, `POST /api/v1/assets/:id/warranty-claims`, and `PATCH /api/v1/assets/warranty-claims/:claimId` (`APPROVED` / `REJECTED` / `CLOSED`).
- **AMC & Visits**: `POST /api/v1/assets/amcs` and `POST /api/v1/assets/amcs/:amcId/visits`.
- **Automation**: `runAssetExpirySweep` marks active warranties expiring within 30 days as `EXPIRING_SOON`.
