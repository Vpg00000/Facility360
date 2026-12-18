# FACILITY360 — Employee Lifecycle and Onboarding

```mermaid
flowchart LR
    DRAFT --> PENDING_APPROVAL --> ONBOARDING --> PROBATION --> ACTIVE --> CONFIRMED --> NOTICE_PERIOD --> SEPARATED
```

- **Account Creation**: `POST /api/v1/workforce/employees` creates `User` with `PENDING_ACTIVATION` and issues a one-time activation token via `TokenVerificationService` (no plaintext temporary passwords).
- **Employee Numbering**: Supports explicit codes or sequential `EMP-YYYY-XXXXXX` generation per tenant.
- **Offboarding**: `POST /api/v1/hrms/employees/:id/offboard` transitions `lifecycleStatus` to `SEPARATED`, ends active `WorkforceDeployment` records, and revokes tenant-scoped `UserRoleAssignment` rows while preserving `User` identity and unrelated organisation memberships.
