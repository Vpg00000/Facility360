# FACILITY360 — Asset Depreciation and Valuation

- **Methods**: `STRAIGHT_LINE`, `WRITTEN_DOWN_VALUE`, `UNITS_OF_PRODUCTION` via `POST /api/v1/assets/:id/depreciation`.
- **Precision**: Uses `Decimal(14,2)` storage and rounded INR calculations; verified mathematically in `prompt11-assets.e2e-spec.ts` (`(120000 - 20000) / 5 = 20000/yr`).
- **Safeguards**: Financial endpoints and exports are restricted by `FINANCE_VIEW` (`fin:ledger:view_financial`), and no unverified accounting journal entries are auto-posted.
