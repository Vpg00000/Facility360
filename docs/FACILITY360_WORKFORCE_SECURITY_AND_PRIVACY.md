# FACILITY360 — Workforce Security and Privacy

- **Row-Level Security**: All 15 new Prompt 12 tables enforce `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` under `facility360_app`.
- **Sensitive Permissions**: `EMPLOYEE_SALARY_READ` gates payroll periods/exports; `WORKFORCE_MANAGE` / `EMPLOYEE_SALARY_READ` gates HR documents and confidential performance reviews.
- **Self-Approval Prevention**: Blocked on work-order verification, housekeeping log/task inspection, attendance corrections, and timesheets.
