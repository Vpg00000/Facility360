# FACILITY360 — Master Asset Register

- **Core Fields**: `assetCode`, `name`, `category`, `subcategory`, `propertyId`, `locationLabel`, `manufacturer`, `modelNumber`, `serialNumber`, `condition`, `criticality`, `lifecycleStatus`, `qrToken`.
- **Numbering**: Sequential tenant-scoped `F360-<PROP>-<CAT>-XXXXXX` allocation on creation.
- **Export**: `GET /api/v1/assets/export` excludes financial fields (`acquisitionCostInr`, `residualValueInr`) unless caller holds `FINANCE_VIEW` (`fin:ledger:view_financial`), and records an audit log entry.
