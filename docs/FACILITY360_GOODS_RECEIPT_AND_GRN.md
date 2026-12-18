# FACILITY360 — Goods Receipt & GRN

```mermaid
flowchart LR
  PO_APPROVED --> GRN_CREATED --> ACCEPTED_QTY_TO_STOCK_LEDGER
  GRN_CREATED --> REJECTED_QTY_TO_QUARANTINE
  QUARANTINE --> SUPPLIER_RETURN
```

- **Line-Level GRN (`POST /procurement/purchase-orders/:id/grn`):** Validates `acceptedQty + rejectedQty === receivedQty`.
- **Quarantine Isolation:** Only `acceptedQty` increments `StockBalance` and posts `GRN_IN` to `StockMovement`; `rejectedQty` is isolated in `InventoryBatch` with `status = "QUARANTINE"` and never becomes available stock.
- **Quality Inspection & Returns:** `POST /procurement/grns/:id/inspect` records `QualityInspection`; `POST /procurement/supplier-returns` records `SupplierReturn` and `SUPPLIER_RETURN` ledger movements.
