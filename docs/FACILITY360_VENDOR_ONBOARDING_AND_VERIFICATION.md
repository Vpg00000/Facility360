# FACILITY360 — Vendor Onboarding & Verification

```mermaid
flowchart LR
  DRAFT --> SUBMITTED --> UNDER_REVIEW --> APPROVED
  UNDER_REVIEW --> ADDITIONAL_INFORMATION_REQUIRED --> SUBMITTED
  UNDER_REVIEW --> REJECTED
  APPROVED --> SUSPENDED --> APPROVED
```

- Registration via `POST /procurement/vendors/register`.
- Verification transitions via `PATCH /procurement/vendors/:id/verification` (`proc:vendors:verify`), requiring a non-empty reason for `REJECTED` or `SUSPENDED`.
- Supporting documents uploaded via `POST /procurement/vendors/:id/documents` and verified via `PATCH /procurement/vendors/documents/:docId/verify`.
