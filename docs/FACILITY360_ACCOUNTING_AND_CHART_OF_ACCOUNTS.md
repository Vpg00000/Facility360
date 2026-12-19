# FACILITY360 — Accounting & Chart of Accounts

- **Chart of Accounts (`chart_accounts`):** Configurable `ASSET`, `LIABILITY`, `EQUITY`, `INCOME`, `EXPENSE` accounts with default CoA seeding (`POST /finance/accounts/seed-defaults`).
- **Financial Periods (`financial_periods`):** `OPEN | LOCKED | CLOSED` periods block manual journal creation or posting into locked/closed dates.
- **Double-Entry Journals (`journal_entries`, `journal_entry_lines`):** Enforces `totalDebitPaise === totalCreditPaise`, blocks self-approval (`createdById !== ctx.userId`), and preserves immutability via contra reversals (`POST /finance/journals/:id/reverse`).
- **Trial Balance (`GET /finance/trial-balance`):** Aggregates posted `JournalEntryLine` rows and verifies `isBalanced`.
