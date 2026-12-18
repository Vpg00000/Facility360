# FACILITY360 — Workforce Management Architecture

## 1. Domain Model: Person, User Account, Employee & Deployment

```mermaid
flowchart LR
    P["Person (Real Individual)"] --> U["User Account (Auth Identity)"]
    U --> E["Employee (Employment in Org A)"]
    E --> D["WorkforceDeployment (Property B Assignment)"]
    E --> R["WorkforceRosterEntry (Shift on Date)"]
    E --> L["LeaveBalanceLedger & LeaveRequest"]
    E --> T["TimesheetEntry & OvertimeRequest"]
    E --> PAY["PayrollInputRecord (Payroll-Ready Export)"]
```

- **Person & User**: Reuses Phase 03/07 `User` and `Person` records; offboarding never deletes `User` or revokes unrelated organisation memberships.
- **Workforce Categories**: Supports `DIRECT_EMPLOYEE`, `OUTSOURCED`, `CONTRACTOR`, and `TEMPORARY` with provider attribution (`providerName`).
- **Property Deployment**: Decoupled from employment (`workforce_deployments`), supporting multi-property FM operations with primary-deployment overlap prevention.

## 2. Workforce Type Matrix

| Workforce category | Employment record | User account | Deployment | Attendance |
|---|---|---|---|---|
| Direct employee | Yes | Where required (activation link) | Where required | Geolocation / Shift / Device |
| Outsourced worker | Provider relationship + Employee record | Where required | Yes (`workforce_deployments`) | Geolocation / Shift / Device |
| Contractor | Contract relationship + Employee record | Where required | Yes (`workforce_deployments`) | Configurable |
| Temporary worker | Applicable employment record | Where required | Yes | Configurable |

## 3. Role Privacy Matrix

| Field / Resource | HR Manager (`WORKFORCE_MANAGE` + `EMPLOYEE_SALARY_READ`) | Property Manager (`WORKFORCE_READ`) | Employee (Self-Service) |
|---|---|---|---|
| Directory & Deployment | Yes | Property-scoped | Own profile |
| Attendance & Roster | Yes | Property-scoped | Own punches & shifts |
| Leave Balances & Requests | Yes | Property-scoped | Own leave & balances |
| Employee Documents | Yes | Denied (`HR_DOCUMENT_FORBIDDEN`) | Own documents |
| Payroll Periods & Export | Yes (`EMPLOYEE_SALARY_READ`) | Denied (403) | Denied (403) |
