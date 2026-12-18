# FACILITY360 — RFQ & Quotation Comparison

```mermaid
flowchart LR
  RFQ_DRAFT --> PUBLISHED --> VENDOR_QUOTATIONS --> COMPARISON_MATRIX --> AWARDED --> PURCHASE_ORDER
```

- **Server-Side Arithmetic:** `SourcingRfqService.submitQuotation` computes line totals, taxes, and `landedTotalInr` server-side and flags `isLate = new Date() > rfq.closingDate`.
- **Comparison Matrix:** `GET /procurement/rfqs/:id/comparison` ranks quotations by `landedTotalInr`, delivery days, warranty, and vendor evaluation score.
- **Documented Award:** `POST /procurement/rfqs/:id/award` (`proc:rfq:award`) requires `rationale` and optionally generates a `DRAFT` Purchase Order.
