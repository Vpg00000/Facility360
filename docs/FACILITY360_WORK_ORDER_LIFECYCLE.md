# FACILITY360 — Work Order Lifecycle

Source of truth: `WO_TRANSITIONS` in `apps/api/src/modules/work-orders/work-orders.service.ts`; all transitions enforced in `updateWorkOrder()` (PATCH `/work-orders/:id`). No generic "set any status" endpoint exists — status changes only via this validated path or dedicated actions (checklist submit, verify, dispatch respond).

## States (22)

`DRAFT → SUBMITTED → PENDING_APPROVAL → APPROVED → PLANNED → READY_FOR_DISPATCH → ASSIGNED → ACCEPTED → IN_PROGRESS → COMPLETION_SUBMITTED → PENDING_VERIFICATION → VERIFIED → COMPLETED → CLOSED`

Side states: `REJECTED`, `ON_HOLD`, `WAITING_FOR_PARTS`, `WAITING_FOR_VENDOR`, `WAITING_FOR_ACCESS`, `WAITING_FOR_APPROVAL`, `VERIFICATION_REJECTED`, `CANCELLED`.

## Valid transitions

| From | To |
|---|---|
| DRAFT | SUBMITTED, CANCELLED |
| SUBMITTED | PENDING_APPROVAL, CANCELLED |
| PENDING_APPROVAL | APPROVED, REJECTED, CANCELLED |
| APPROVED | PLANNED, CANCELLED |
| REJECTED | DRAFT, CANCELLED |
| PLANNED | READY_FOR_DISPATCH, CANCELLED |
| READY_FOR_DISPATCH | ASSIGNED, CANCELLED |
| ASSIGNED | ACCEPTED, IN_PROGRESS, ON_HOLD, CANCELLED |
| ACCEPTED | IN_PROGRESS, ON_HOLD, CANCELLED |
| IN_PROGRESS | ON_HOLD, WAITING_FOR_PARTS, WAITING_FOR_VENDOR, WAITING_FOR_ACCESS, PENDING_VERIFICATION, COMPLETION_SUBMITTED, CANCELLED |
| ON_HOLD / WAITING_FOR_* | IN_PROGRESS, CANCELLED |
| COMPLETION_SUBMITTED | PENDING_VERIFICATION, IN_PROGRESS, CANCELLED |
| PENDING_VERIFICATION | VERIFIED, VERIFICATION_REJECTED, IN_PROGRESS, CANCELLED |
| VERIFICATION_REJECTED | IN_PROGRESS, CANCELLED |
| VERIFIED | COMPLETED, CANCELLED |
| COMPLETED | CLOSED |
| CLOSED / CANCELLED | — (terminal) |

## Guards

- **Actor:** managers (`WORK_ORDER_MANAGE/ASSIGN/APPROVE/CLOSE`) may drive most transitions; executors (`WORK_ORDER_EXECUTE`) limited to own-assigned WOs; reassignment manager-only.
- **Completion integrity:** transition to `PENDING_VERIFICATION`/`COMPLETION_SUBMITTED` requires `completionNotes`; `checklist/submit` auto-advances IN_PROGRESS → COMPLETION_SUBMITTED when all required items done.
- **Verification:** `POST /work-orders/verify` restricted to manage/approve permissions; APPROVED → VERIFIED → COMPLETED; REJECTED → VERIFICATION_REJECTED (rework loop back to IN_PROGRESS). Approval-authority check applied for COMPLETED with material cost.
- **Immutability:** CLOSED/CANCELLED reject all transitions; every transition writes audit + realtime event + timestamps (`actualStartAt`/`actualEndAt`).

## WO numbering

`WO-YYYY-000001` — transaction-scoped `MAX(woNumber)` sequence per tenant+year, zero-padded 6 digits, UTC year rollover. No random/timestamp IDs.

## Status matrix (condensed)

| Status | Meaning | Entered via |
|---|---|---|
| DRAFT | Created, not submitted | POST /work-orders |
| SUBMITTED…APPROVED | Approval chain | PATCH status |
| PLANNED/READY_FOR_DISPATCH | Scheduling | PATCH status |
| ASSIGNED | Dispatch created | POST /dispatch or PATCH |
| ACCEPTED/IN_PROGRESS | Technician execution | dispatch respond / PATCH |
| WAITING_* | Blocked states | PATCH status |
| COMPLETION_SUBMITTED/PENDING_VERIFICATION | Evidence submitted | checklist submit / PATCH |
| VERIFIED/COMPLETED | Supervisor approved | POST /verify |
| CLOSED | Final | PATCH from COMPLETED |
| CANCELLED | Aborted | any non-terminal state |
