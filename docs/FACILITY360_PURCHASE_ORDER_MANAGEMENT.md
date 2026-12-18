# FACILITY360 — Purchase Order Management

```mermaid
flowchart LR
  DRAFT --> APPROVED --> SENT_TO_VENDOR --> ACKNOWLEDGED --> PARTIALLY_RECEIVED --> FULLY_RECEIVED
```

- **Unique Numbering:** `nextDocumentNumber(tx, tenantId, "PO")` generates sequential `PO-YYYY-NNNNNN`.
- **Controlled Amendments:** `PATCH /procurement/purchase-orders/:id/amend` records `PurchaseOrderAmendment` (`amendmentNo`, `previousJson`, `updatedJson`, `reason`, `amendedById`) and increments `amendmentCount`.
- **Dispatch & Acknowledgement:** `POST /procurement/purchase-orders/:id/dispatch` transitions `APPROVED -> SENT_TO_VENDOR`; vendor portal acknowledges via `POST /procurement/vendor-portal/purchase-orders/:id/acknowledge`.
