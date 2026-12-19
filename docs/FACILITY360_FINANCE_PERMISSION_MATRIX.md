# FACILITY360 — Finance Permission Matrix

| Permission | Purpose | Assigned Roles |
|---|---|---|
| `fin:ledger:view_financial` | View ledgers, dashboards, trial balance | `ORG_OWNER`, `ORG_FINANCE_MANAGER`, `PROPERTY_ACCOUNTANT`, `ORG_DIRECTOR` |
| `fin:invoices:create` | Create invoices and vendor bills | `ORG_OWNER`, `ORG_FINANCE_MANAGER`, `PROPERTY_ACCOUNTANT` |
| `fin:invoices:approve` | Approve invoices and vendor bills | `ORG_OWNER`, `ORG_FINANCE_MANAGER` |
| `fin:payments:create` | Initiate gateway or manual payment declarations | `ORG_OWNER`, `ORG_FINANCE_MANAGER`, `PROPERTY_ACCOUNTANT` |
| `fin:payments:verify` | Verify manual payments, allocate, confirm AP | `ORG_OWNER`, `ORG_FINANCE_MANAGER` |
| `fin:payments:refund` | Request and complete refunds | `ORG_OWNER`, `ORG_FINANCE_MANAGER` |
| `fin:accounts:manage` | Manage Chart of Accounts & Financial Periods | `ORG_OWNER`, `ORG_FINANCE_MANAGER` |
| `fin:journals:post` | Approve, post, and reverse manual journals | `ORG_OWNER`, `ORG_FINANCE_MANAGER` |
| `fin:banking:manage` | Manage bank accounts, statements & reconciliations | `ORG_OWNER`, `ORG_FINANCE_MANAGER` |
