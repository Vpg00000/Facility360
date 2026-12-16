# FACILITY360 — Move-In and Move-Out Workflows

**Version:** 1.0  
**Date:** 2026-12-16  
**Status:** Implemented (Backend & Database)

---

## 1. Move Request Model

```prisma
model MoveRequest {
  id                   UUID
  tenantId             UUID
  propertyId           UUID
  unitId               UUID
  occupancyId          UUID?
  personId             UUID
  requestType          MoveRequestType  // MOVE_IN, MOVE_OUT, TRANSFER
  status               MoveRequestStatus  // PENDING_APPROVAL, APPROVED, REJECTED, SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED
  requestedMoveDate    DateTime
  approvedMoveDate     DateTime?
  reason               String?
  handoverChecklist    Json?
  inspectionRequired   Boolean @default(false)
  inspectionCompleted  Boolean @default(false)
  inspectionNotes      String?
  approvedBy           UUID?
  approvedAt           DateTime?
  rejectionReason      String?
  completedAt          DateTime?
  completedBy          UUID?
  createdBy            UUID
  createdAt            DateTime
  updatedAt            DateTime
}
```

---

## 2. Move-In Workflow

### 2.1 Initiation

**Who can initiate:**
- Property admin/manager
- Owner (for their unit)
- Tenant (for their unit)
- Authorised representative

**API:**
```http
POST /occupancy/move-requests
{
  "propertyId": "uuid",
  "unitId": "uuid",
  "occupancyId": "uuid",  // optional for new occupants
  "personId": "uuid",
  "requestType": "MOVE_IN",
  "requestedMoveDate": "2026-01-15T00:00:00Z",
  "reason": "New tenant moving in",
  "handoverChecklist": ["Key handover", "Meter reading", "Condition report"],
  "inspectionRequired": true
}
```

**Validation:**
- Unit exists in property
- Person exists in tenant
- No active exclusive occupancy (if configured)
- Tenancy exists and is APPROVED/ACTIVE (for tenants)
- Ownership isCurrent = true (for owners)

---

### 2.2 Approval Process

**Approvers:**
- Property manager
- Society admin
- Owner (for their unit)

**API:**
```http
POST /occupancy/move-requests/{moveRequestId}
{
  "status": "APPROVED",
  "approvedMoveDate": "2026-01-15T10:00:00Z"
}
```

**On Approval:**
- MoveRequest status → `APPROVED`
- `approvedMoveDate` set
- Occupancy record created with status `SCHEDULED`
- Notifications sent to occupant, security, housekeeping

---

### 2.3 Move-In Day

**On approvedMoveDate:**
- Background job or manual trigger
- MoveRequest status → `IN_PROGRESS`
- Occupancy status → `ACTIVE`
- `moveInDate` = approvedMoveDate
- PropertyOccupancy (legacy) activated
- Access scopes granted
- Household membership created/updated

**Completion:**
```http
POST /occupancy/move-requests/{moveRequestId}/complete
{
  "completedBy": "uuid"
}
```

- MoveRequest status → `COMPLETED`
- `completedAt` = now
- Audit event: `MOVE_IN`

---

## 3. Move-Out Workflow

### 3.1 Initiation

**Who can initiate:**
- Current occupant
- Property admin/manager
- Owner (for tenant)

**API:**
```http
POST /occupancy/move-requests
{
  "propertyId": "uuid",
  "unitId": "uuid",
  "occupancyId": "uuid",
  "personId": "uuid",
  "requestType": "MOVE_OUT",
  "requestedMoveDate": "2026-01-31T00:00:00Z",
  "reason": "Lease ending",
  "handoverChecklist": ["Key return", "Final meter reading", "Condition report", "Dues clearance"],
  "inspectionRequired": true
}
```

**Validation:**
- Occupancy exists and is ACTIVE
- Person matches occupancy.personId
- No blocking dependencies (unpaid dues, pending work orders - configurable)

---

### 3.2 Approval Process

**Approvers:**
- Property manager
- Society admin
- Owner

**API:**
```http
POST /occupancy/move-requests/{moveRequestId}
{
  "status": "APPROVED",
  "approvedMoveDate": "2026-01-31T14:00:00Z"
}
```

**On Approval:**
- MoveRequest status → `APPROVED`
- Occupancy status → `MOVE_OUT_PENDING`
- Notifications sent to occupant, security, housekeeping, finance
- Access revocation scheduled for approvedMoveDate

---

### 3.3 Move-Out Day

**On approvedMoveDate:**
- MoveRequest status → `IN_PROGRESS`
- Occupancy status → `ENDED`
- `moveOutDate` = approvedMoveDate
- PropertyOccupancy (legacy) deactivated
- Access scopes revoked
- Household membership ended (`status: "LEFT"`)
- Dues settlement initiated if applicable

**Completion:**
```http
POST /occupancy/move-requests/{moveRequestId}/complete
{
  "completedBy": "uuid"
}
```

- MoveRequest status → `COMPLETED`
- Audit event: `MOVE_OUT`

---

## 4. Transfer Workflow

### 4.1 Initiation

**API:**
```http
POST /occupancy/move-requests
{
  "propertyId": "uuid",
  "unitId": "uuid",  // NEW unit
  "occupancyId": "uuid",  // CURRENT occupancy
  "personId": "uuid",
  "requestType": "TRANSFER",
  "requestedMoveDate": "2026-02-01T00:00:00Z",
  "reason": "Moving to larger unit in same society"
}
```

**Validation:**
- Current occupancy exists and is ACTIVE
- New unit exists in same property
- New unit available (no active exclusive occupancy)
- Person matches occupancy.personId

---

### 4.2 Approval & Execution

**On Approval:**
- `approvedMoveDate` set
- MoveRequest status → `APPROVED`

**On approvedMoveDate:**
- Old occupancy: status → `ENDED`, `moveOutDate` = approvedMoveDate
- New occupancy: created/updated, status → `ACTIVE`, `moveInDate` = approvedMoveDate
- Household.unitId updated
- Single audit event: `TRANSFER` with `oldValues: {unitId}` and `newValues: {unitId}`

---

## 5. Handover Checklist

### Structure
```json
{
  "items": [
    {"item": "Key handover", "completed": true, "completedAt": "2026-01-15T10:05:00Z", "completedBy": "uuid"},
    {"item": "Meter reading - Electricity", "completed": true, "reading": "12345", "unit": "KWH"},
    {"item": "Meter reading - Water", "completed": true, "reading": "567", "unit": "KL"},
    {"item": "Condition report", "completed": true, "notes": "Minor scratches on floor"},
    {"item": "Dues clearance certificate", "completed": true, "documentKey": "uuid"}
  ]
}
```

### API Updates
```http
POST /occupancy/move-requests/{moveRequestId}
{
  "handoverChecklist": {
    "items": [
      {"item": "Key handover", "completed": true},
      {"item": "Final meter reading", "completed": false}
    ]
  },
  "inspectionCompleted": true,
  "inspectionNotes": "Unit in good condition"
}
```

---

## 6. Inspection Workflow

### When Required
- `inspectionRequired: true` on move request
- Configured per property type/policy
- Mandatory for commercial, staff accommodation

### Process
1. Inspector assigned
2. Inspection conducted on/after approvedMoveDate
3. `inspectionCompleted: true`, `inspectionNotes` recorded
4. If issues found: rejection or conditional approval
5. MoveRequest completion requires inspection completion (if required)

---

## 7. Rejection Handling

### Move-In Rejection
```http
POST /occupancy/move-requests/{moveRequestId}
{
  "status": "REJECTED",
  "rejectionReason": "Unit not ready - maintenance pending"
}
```
- MoveRequest status → `REJECTED`
- Occupancy (if created) → `CANCELLED`
- Person notified
- No access granted

### Move-Out Rejection
```http
POST /occupancy/move-requests/{moveRequestId}
{
  "status": "REJECTED",
  "rejectionReason": "Outstanding dues of ₹15,000"
}
```
- MoveRequest status → `REJECTED`
- Occupancy remains `ACTIVE`
- Person notified with reason
- Re-initiation allowed after resolution

---

## 8. Cancellation

### By Requester
```http
POST /occupancy/move-requests/{moveRequestId}
{
  "status": "CANCELLED"
}
```
- Only if status = `PENDING_APPROVAL` or `APPROVED` (before move date)
- Occupancy reverts to previous state

### By Admin
- Force cancellation with reason
- Audit logged

---

## 9. Notifications

### Triggered Events
| Event | Recipients | Channel |
|---|---|---|
| Move request submitted | Property admin, owner | In-app, Email |
| Move request approved | Occupant, security, housekeeping | In-app, Email, SMS |
| Move request rejected | Occupant | In-app, Email |
| Move-in day reminder | Occupant, security | In-app, SMS |
| Move-out day reminder | Occupant, security, finance | In-app, SMS |
| Move completed | Property admin, finance | In-app |
| Access revoked | Occupant | In-app, Email |

### Template Variables
- `{{personName}}`, `{{unitNumber}}`, `{{propertyName}}`
- `{{requestedMoveDate}}`, `{{approvedMoveDate}}`
- `{{handoverChecklistUrl}}`, `{{inspectionReportUrl}}`

---

## 10. Edge Cases

| Scenario | Handling |
|---|---|
| Occupant disappears without notice | Admin force move-out after grace period |
| Unit damaged during occupancy | Inspection notes → damage charges via finance |
| Tenant sublets without approval | Violation → tenancy termination workflow |
| Owner sells occupied unit | New ownership → existing occupancy reviewed |
| Emergency evacuation | Temporary `TEMPORARILY_ABSENT` status |
| Dispute over move-out date | Mediation → admin decision → audit logged |

---

## 11. API Summary

| Operation | Endpoint | Permission |
|---|---|---|
| Create move request | `POST /occupancy/move-requests` | OCCUPANT_MANAGE |
| List move requests | `GET /occupancy/move-requests` | OCCUPANT_READ |
| Get move request | `GET /occupancy/move-requests/:id` | OCCUPANT_READ |
| Update move request | `POST /occupancy/move-requests/:id` | OCCUPANT_MANAGE |
| Complete move request | `POST /occupancy/move-requests/:id/complete` | OCCUPANT_MANAGE |

---

*See `FACILITY360_PROMPT_07_IMPLEMENTATION_REPORT.md` for implementation details.*