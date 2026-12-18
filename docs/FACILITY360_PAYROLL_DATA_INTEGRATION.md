# FACILITY360 — Payroll Data Integration

- **Payroll Periods**: `PayrollPeriod` (`OPEN` -> `REVIEW` -> `EXPORTED` -> `CLOSED`).
- **Input Aggregation**: `POST /api/v1/workforce-ops/payroll/periods/:id/prepare` aggregates attendance counts, approved overtime minutes, and approved timesheet minutes into `PayrollInputRecord`.
- **Safeguards**: Restricted to `EMPLOYEE_SALARY_READ`; `export` returns `integrationStatus: "CONFIGURATION_REQUIRED"` without fabricating external payouts or unverified journal entries.
