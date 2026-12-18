# FACILITY360 — Workforce Deployment

- **Separation of Employment and Deployment**: Employment belongs to the employer `Organisation` (`employees`), while operational site assignment is tracked in `workforce_deployments` (`propertyId`, `department`, `roleLabel`, `startDate`, `endDate`, `isPrimary`).
- **Outsourced & Contractor Support**: `workforceCategory` distinguishes `DIRECT_EMPLOYEE`, `OUTSOURCED`, `CONTRACTOR`, and `TEMPORARY` with `providerName`.
- **Safeguards**: Separated/suspended employees cannot be deployed; overlapping primary deployments are rejected with `409 Conflict`; expired deployments are automatically ended by `runWorkforceDailySweep`.
