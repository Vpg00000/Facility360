# FACILITY360 — Invoice & Billing Engine

- **Canonical Model:** `Invoice` (`invoices`), `InvoiceItem` (`invoice_items`), `CreditDebitNote` (`credit_debit_notes`).
- **Atomic Numbering:** `nextDocumentNumber(tx, tenantId, prefix)` prevents duplicate invoice/receipt/journal numbers under concurrent requests.
- **Allocations:** `PaymentAllocation` updates `Invoice.paidInr` and `Invoice.allocatedInr` inside `FOR UPDATE` row-locked transactions.
- **AR Ageing (`GET /finance/receivables/ageing`):** Real-time buckets (`current`, `days1To30`, `days31To60`, `days61To90`, `days90Plus`) computed from persisted `ISSUED` invoices.
