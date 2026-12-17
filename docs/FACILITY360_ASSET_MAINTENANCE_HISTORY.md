# FACILITY360 — Asset Maintenance History

## Relationship model

The existing `Asset` register (Phase 06+) is reused — no duplicate asset model. Maintenance links:

- `WorkOrder.assetId` — validated same-tenant **and** same-property (`assertAssetInTenantProperty`) at creation; asset must exist and belong to the WO's property.
- `MaintenancePlan.assetId` — PM plans attach to an asset or asset category.
- `MaintenanceInspection.assetId`, `MaintenanceBreakdown.assetId`, `MaintenanceMeter.assetId`, `DowntimeRecord.assetId` — same validation pattern.
- `MeterReading.meterId → MaintenanceMeter.assetId` — usage history per asset.

## History composition (per asset)

Queryable via existing list endpoints filtered by `assetId`:

| Record | Endpoint |
|---|---|
| Work orders (PM + corrective + inspection-generated) | `GET /work-orders?propertyId=&type=` — WO rows carry `asset` include |
| Inspections | `GET /work-orders/inspections?assetId=` |
| Breakdowns | `GET /work-orders/breakdowns?assetId=` |
| Downtime | `GET /work-orders/downtimes?assetId=` |
| Failure analyses | `GET /work-orders/failure-analyses` |
| Meter readings | `GET /work-orders/meters/:id/readings` |
| Cost refs | on WO detail (`costRef`, `materialCostInr`, `vendorCostInr`, labour) |

## Repeat-failure signals

`FailureAnalysis` (`@@unique([breakdownId])`, status NOT_ASSESSED/UNDER_REVIEW/CONFIRMED/INCONCLUSIVE) + `MaintenanceBreakdown.isRecurring` + dashboard `breakdownsLast30d`. Repeat-failure *identification* (same asset, configurable window) is data-supported; no automated root-cause claims are made.

## Validation guarantees

- WO cannot reference another tenant's or another property's asset — `ASSET_TENANT_MISMATCH`/`ASSET_PROPERTY_MISMATCH` errors.
- Unregistered equipment: WO can be created with `assetId` null + description; no silent asset creation from WO forms.
- History respects `propertyScopeWhere` — technicians see only assigned-property records.
