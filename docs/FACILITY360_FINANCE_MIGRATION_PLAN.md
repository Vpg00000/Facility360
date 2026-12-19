# FACILITY360 — Finance Migration Plan

- **Migration:** `packages/database/prisma/migrations/20261219103000_phase14_finance_accounting_rls/migration.sql`
- **Backward Compatibility:** Preserves all existing `invoices`, `invoice_items`, `credit_debit_notes`, `expenses`, `journal_entries`, `journal_entry_lines`, `cost_centres`, and `tax_rules` rows and IDs.
- **RLS Enforcement:** Enables and forces `tenant_isolation_policy` on all 13 new tenant-owned finance tables (`chart_accounts`, `financial_periods`, `customer_payments`, `payment_allocations`, `finance_receipts`, `finance_refunds`, `vendor_bills`, `vendor_bill_lines`, `vendor_payments`, `org_bank_accounts`, `bank_statements`, `bank_statement_lines`, `bank_reconciliations`).
