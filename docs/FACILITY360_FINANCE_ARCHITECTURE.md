# FACILITY360 — Finance Architecture

- **Domain Separation:** Platform SaaS billing (`SubscriptionPaymentTransaction`, `PaymentWebhookEvent`, `PLATFORM_BILLING_READ`) is strictly isolated from Customer Organisation finance (`Invoice`, `CustomerPayment`, `VendorBill`, `Expense`, `JournalEntry`, `OrgBankAccount`).
- **Modular Backend (`apps/api/src/modules/finance/`):** `FinanceService/Controller`, `AccountingService/Controller`, `PaymentsReceivablesService/Controller`, `PayablesBankingService/Controller`.
- **Precision:** Integer-paise and `Prisma.Decimal(14, 2)` arithmetic for all authoritative balances and double-entry checks.
