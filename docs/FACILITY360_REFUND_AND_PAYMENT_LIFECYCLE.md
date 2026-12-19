# FACILITY360 — Refund & Payment Lifecycle

```mermaid
flowchart LR
  CREATED --> CONFIRMED --> ALLOCATED_TO_INVOICE
  PENDING_MANUAL --> VERIFIED_CONFIRMED --> RECEIPT_ISSUED
  CONFIRMED --> REFUND_REQUESTED --> REFUND_COMPLETED
```

- **Manual Payments:** `PENDING` on declaration; submitter cannot verify their own declaration (`403 Forbidden`); verification (`fin:payments:verify`) issues atomic `FinanceReceipt` (`RCPT-...`) and posts `Cash/Bank Dr -> AR Cr` journal.
- **Refunds (`finance_refunds`):** `REQUESTED -> APPROVED -> PROCESSING -> COMPLETED`; validates refundable balance (`amountInr - completedRefunds`) and never marks `COMPLETED` on cancellation/request alone.
