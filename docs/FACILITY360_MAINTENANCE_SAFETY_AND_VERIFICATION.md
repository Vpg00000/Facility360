# FACILITY360 — Maintenance Safety, Permits & Verification

## Safety permits (`SafetyPermit`)

Fields: permitNumber (unique/tenant, `EP-…`/`SP-…` style generated), `WorkPermitType` (HOT_WORK, CONFINED_SPACE, ELECTRICAL, HEIGHT, EXCAVATION, GENERAL…), title/scope, propertyId, workOrderId?, requestedById, status (`WorkPermitStatus`: DRAFT/SUBMITTED/APPROVED/ACTIVE/EXPIRED/CLOSED/REJECTED), validFrom/validUntil, approvedById/approvedAt, safetyChecklistJson, ppeAcknowledged, isolationReference, closureNotes.

- `POST /work-orders/safety-permits` — create (DRAFT).
- `PATCH /work-orders/safety-permits/:id/approve` — approver-only; sets APPROVED + approvedBy/At.
- `GET /work-orders/safety-permits?propertyId=` — list.
- `WorkOrder.safetyPermitRequired` flag exists; `safetyPermitId` links WO↔permit.

## Honest limitations

- **No hard enforcement gate** — a WO flagged `safetyPermitRequired` is not yet blocked from IN_PROGRESS by an automated permit check; the link and approval records exist, policy wiring is a follow-up.
- Permit expiry is time-based data (`validUntil`) — no automated EXPIRED transition job yet.
- LOTO/isolation is a reference field, not an engineered control.

## Completion verification (`MaintenanceVerification` + `WorkOrderChecklist`)

- `POST /work-orders/checklist/submit` — technician submits item results; auto-advances WO → COMPLETION_SUBMITTED when all required items pass.
- `POST /work-orders/verify` — supervisor (`WORK_ORDER_MANAGE`/`APPROVE`) records: checklistCompleted, measurementsVerified, evidenceReviewed, safetyCompliance, notes; APPROVED → VERIFIED → COMPLETED, REJECTED → VERIFICATION_REJECTED → rework (IN_PROGRESS). Reject reason preserved; verification history retained on `verification` relation.
- Approval-authority check applied when WO has material cost.

## Quality rules

- Technicians cannot self-verify; terminal states immutable; rejection loop preserves original submission.
- `verificationStatus` mirrored on WO for list filtering.
