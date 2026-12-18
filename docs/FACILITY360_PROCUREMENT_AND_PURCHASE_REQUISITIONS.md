# FACILITY360 — Procurement & Purchase Requisitions

```mermaid
flowchart LR
  DRAFT --> SUBMITTED --> APPROVED --> SOURCING --> PARTIALLY_ORDERED --> FULLY_ORDERED
  SUBMITTED --> RETURNED_FOR_CORRECTION --> SUBMITTED
  SUBMITTED --> REJECTED
```

- **Segregation of Duties:** `SourcingRfqService.transitionRequisition` rejects `APPROVE` when `req.requestedById === ctx.userId` (`403 Forbidden`).
- **Budget Control:** Evaluates against `CostCentre.budgetInr` producing `WITHIN_BUDGET`, `BUDGET_WARNING`, `OVER_BUDGET`, or `BUDGET_NOT_CONFIGURED`.
