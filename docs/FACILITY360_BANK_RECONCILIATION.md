# FACILITY360 — Bank Reconciliation

- **Bank Account Master (`org_bank_accounts`):** AES-256-GCM encrypted account numbers (`accountNumberEncrypted`) with masked display (`accountNumberMasked`), gated by `fin:banking:manage`.
- **Statement Import (`bank_statements`, `bank_statement_lines`):** Imports statement periods and transaction lines, computes real `bookBalanceInr` from confirmed customer/vendor payments and `varianceInr = statementBalanceInr - bookBalanceInr`.
- **Matching & Settlement:** `POST /finance/bank-statement-lines/:lineId/match` marks `CustomerPayment.settlementStatus = "SETTLED"` separately from capture/confirmation; `POST /finance/reconciliations/:id/approve` finalises reconciliation.
