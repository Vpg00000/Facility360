# FACILITY360 — Maintenance & Asset Procurement Integration

- **Maintenance Integration:** `InventoryReservation.workOrderId` and `PurchaseRequisition.workOrderId` link work-order material needs to store reservations and procurement; existing `WorkOrderMaterial` and `/procurement/stock-issue` continue using the central `StockMovement` ledger.
- **Asset Capitalisation (`POST /procurement/asset-acquisitions/register`):** Converts eligible PO/GRN items into Phase 11 `Asset` records via `AssetAcquisitionRef`, preventing duplicate registration for the same PO line/serial.
