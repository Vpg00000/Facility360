# FACILITY360 Guard Roster & Shift Management Architecture

**Service:** `apps/api/src/modules/security-operations/guard-patrol.service.ts`  
**Schema Models:** `GuardProfile`, `GuardShift`, `ShiftHandover`

---

## 1. Shift Scheduling & Conflict Prevention (`GuardShift`)

### Shift Lifecycle States
- `SCHEDULED` -> `PUBLISHED` -> `IN_PROGRESS` -> `COMPLETED`, plus `MISSED`, `REPLACED`, and `CANCELLED`.
- `POST /api/v1/security/shifts/:id/start` transitions eligible `SCHEDULED`/`PUBLISHED` shifts to `IN_PROGRESS` and timestamps `actualStartAt`.
- `POST /api/v1/security/shifts/:id/end` closes `IN_PROGRESS` shifts as `COMPLETED` with `actualEndAt`.

### Validation & Overlap Guards
1. Rejects shifts where `endTime <= startTime` (`400 INVALID_SHIFT_TIMES`).
2. Validates active `OrganisationMember` + `GuardProfile.deploymentStatus === "ACTIVE"` + matching `assignedPropertyId` if pinned (`403 GUARD_WRONG_PROPERTY`).
3. Queries same-date active/scheduled shifts (`shiftDate` + `startTime < endTime` AND `endTime > startTime`) and rejects simultaneous double-booking (`409 DUPLICATE_SIMULTANEOUS_SHIFT`).

---

## 2. Digital Shift Handover Logbook (`ShiftHandover`)

When submitting a shift handover via `POST /api/v1/security/handovers`:
- Backend automatically snapshots live open operational counts at submission time:
  - `pendingVisitors`: open walk-in requests awaiting approval.
  - `pendingDeliveries`: undelivered/holding parcels (`ARRIVED`, `NOTIFIED`, `IN_HOLDING`).
  - `ongoingIncidents`: active security incidents (`status NOT IN (CLOSED, CANCELLED)`).
- Captures `equipmentStatus` JSON and `outgoingNotes`.
- Incoming guard or supervisor acknowledges receipt via `POST /api/v1/security/handovers/:id/acknowledge` recording `incomingAcknowledgedAt` and optional `supervisorReviewedAt` + review notes.
