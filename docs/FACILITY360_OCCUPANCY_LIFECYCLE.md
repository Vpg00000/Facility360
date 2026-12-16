# FACILITY360 — Occupancy Lifecycle Management

**Version:** 1.0  
**Date:** 2026-12-16  
**Status:** Implemented (Backend & Database)

---

## 1. Overview

The occupancy lifecycle tracks the complete journey of a person's physical presence in a property unit — from move-in request through active occupancy to move-out.

---

## 2. Occupancy Categories

| Category | Description | Typical Source |
|---|---|---|
| `OWNER_OCCUPANT` | Property owner living in their unit | Ownership record |
| `TENANT_OCCUPANT` | Tenant under a lease agreement | Tenancy record |
| `FAMILY_MEMBER` | Family member of owner/tenant | Household membership |
| `CO_TENANT` | Co-tenant on same lease | Tenancy party |
| `DEPENDENT` | Dependent (child, elderly parent) | Guardian relationship |
| `COMPANY_EMPLOYEE` | Employee in company accommodation | Employment + assignment |
| `STAFF_ACCOMMODATION` | Staff in provided housing | Employment + assignment |
| `STUDENT` | Student in institutional housing | Student accommodation record |
| `GUEST_EXTENDED_STAY` | Approved long-term guest | Special approval |
| `TEMPORARY_OCCUPANT` | Short-term occupant | Temporary arrangement |
| `OTHER` | Other configured category | Custom |

---

## 3. Occupancy Status Flow

```
PENDING_APPROVAL
    │
    ├── APPROVED → SCHEDULED → ACTIVE
    │                 │
    │                 ├── TEMPORARILY_ABSENT
    │                 │
    │                 └── MOVE_OUT_PENDING → ENDED
    │
    ├── CANCELLED
    │
    └── (if rejected)
```

### Status Definitions

| Status | Description | Transitions |
|---|---|---|
| `PENDING_APPROVAL` | Move-in requested, awaiting approval | → APPROVED, CANCELLED |
| `APPROVED` | Approved, awaiting move-in date | → SCHEDULED |
| `SCHEDULED` | Move-in date confirmed | → ACTIVE |
| `ACTIVE` | Currently occupying | → TEMPORARILY_ABSENT, MOVE_OUT_PENDING, ENDED |
| `TEMPORARILY_ABSENT` | Away temporarily | → ACTIVE, MOVE_OUT_PENDING |
| `MOVE_OUT_PENDING` | Move-out requested/initiated | → ENDED, ACTIVE (if cancelled) |
| `ENDED` | Occupancy terminated | (terminal) |
| `CANCELLED` | Request cancelled before activation | (terminal) |

---

## 4. Move-In Workflow

### Step-by-Step Process

1. **Initiate Request**
   - POST `/occupancy/move-requests` with `requestType: "MOVE_IN"`
   - Includes: propertyId, unitId, personId, requestedMoveDate, reason

2. **Validation**
   - Unit exists and belongs to property
   - Person exists in tenant
   - No overlapping exclusive occupancy
   - Capacity limits not exceeded

3. **Approval**
   - Property manager/admin reviews
   - POST `/occupancy/move-requests/:id` with `status: "APPROVED"`, `approvedMoveDate`

4. **Activation**
   - On approved move date, occupancy status → `ACTIVE`
   - Occupancy record created/updated
   - Household membership created/updated
   - Access permissions granted

5. **Completion**
   - POST `/occupancy/move-requests/:id/complete`
   - Audit event recorded

---

## 4. Move-Out Workflow

### Step-by-Step Process

1. **Initiate Request**
   - POST `/occupancy/move-requests` with `requestType: "MOVE_OUT"`
   - Includes: occupancyId, requestedMoveDate, reason

2. **Validation**
   - Occupancy exists and is ACTIVE
   - Person matches occupancy
   - No pending operational dependencies (configurable)

3. **Approval**
   - Property manager/admin reviews
   - Inspection may be required (`inspectionRequired: true`)

4. **Execution**
   - On approved date, occupancy status → `ENDED`
   - `moveOutDate` set
   - Household membership ended
   - Access permissions revoked
   - PropertyOccupancy (legacy) deactivated

5. **Completion**
   - POST `/occupancy/move-requests/:id/complete`
   - Audit event recorded

---

## 5. Transfer Workflow

For moving between units within the same property:

1. **Single Request**
   - `requestType: "TRANSFER"`
   - Requires `occupancyId` (current) and new `unitId`

2. **Validation**
   - New unit available
   - Same property
   - No capacity conflicts

3. **Execution**
   - Old occupancy → `ENDED` with `moveOutDate`
   - New occupancy → `ACTIVE` with `moveInDate`
   - Single audit trail

---

## 6. Capacity & Validation Rules

### Occupancy Limits

| Property Type | Default Limit | Configuration |
|---|---|---|
| Residential Unit | Based on unit type/area | `approvedOccupantCount` in Tenancy |
| Commercial Office | Per workstation | Workplace module |
| Hotel Room | Per room category | Hospitality module |
| Staff Quarter | Per bed/room | HR policy |

### Validation Checks

```typescript
// On move-in request
- Unit exists in property
- Person exists in tenant
- No active exclusive occupancy (if configured)
- Occupant count ≤ approvedOccupantCount
- Tenancy status = ACTIVE (for tenants)
- Ownership isCurrent = true (for owners)

// On move-out
- Occupancy is ACTIVE
- Person matches occupancy
- No blocking dependencies (configurable)
```

---

## 7. Access Permission Lifecycle

| Event | Permission Action |
|---|---|
| Occupancy APPROVED | Grant UNIT scope for person |
| Occupancy ACTIVE | Enable portal access, visitor invites, amenity booking |
| Occupancy TEMPORARILY_ABSENT | Maintain access, flag for security |
| Occupancy MOVE_OUT_PENDING | Begin access revocation process |
| Occupancy ENDED | Revoke UNIT scope, deactivate PropertyOccupancy, revoke delegated permissions |
| MoveRequest COMPLETED | Final access cleanup, audit |

### Scope Management

- Uses Phase 04 `AccessScope` with `ScopeType.UNIT`
- Linked to `UserRoleAssignment` for `PROPERTY_OWNER`, `TENANT`, `RESIDENT`, `FAMILY_MEMBER`
- `PersonUserAccount` links Person → User for auth context

---

## 8. Household Integration

### On Move-In
- Create/find household for unit
- Add person as household member
- Set `isPrimaryContact` based on role
- Apply delegated permissions

### On Move-Out
- End household membership (`status: "LEFT"`, `endDate`)
- If last member, household → `DISSOLVED` or `INACTIVE`
- Revoke household-based permissions

### Transfer
- Move household membership to new unit
- Update `Household.unitId`
- Preserve member history

---

## 9. Background Jobs

### Scheduled Processes (via BullMQ)

| Job | Frequency | Action |
|---|---|---|
| `occupancy-expiry-check` | Daily | Find occupancies with `moveOutDate` in past → auto-transition to `ENDED` |
| `tenancy-expiry-reminder` | Daily | Notify 30/15/7 days before tenancy `endDate` |
| `move-in-reminder` | Daily | Notify pending move-ins scheduled for tomorrow |
| `move-out-overdue` | Daily | Flag move-outs past `approvedMoveDate` |
| `guardian-expiry` | Daily | Notify expiring guardian relationships |
| `representative-expiry` | Daily | Notify expiring owner representatives |

---

## 10. Audit Events

All lifecycle transitions create `OccupancyAuditEvent`:

| Event Type | Trigger | Key Data |
|---|---|---|
| `MOVE_IN` | Occupancy → ACTIVE | `moveInDate`, `approvalReference` |
| `MOVE_OUT` | Occupancy → ENDED | `moveOutDate`, `handoverChecklist` |
| `TRANSFER` | MoveRequest TRANSFER | `fromUnitId`, `toUnitId` |
| `HOUSEHOLD_CHANGE` | Member add/remove | `householdId`, `personId`, `relationship` |
| `OWNERSHIP_CHANGE` | Ownership create/update | `ownershipId`, `sharePercentage` |
| `TENANCY_CHANGE` | Tenancy status change | `tenancyId`, `oldStatus`, `newStatus` |
| `DELEGATION_CHANGE` | HouseholdMember permissions | `memberId`, `oldPerms`, `newPerms` |
| `ACCESS_REVOKED` | Occupancy ended | `scopeType`, `scopeEntityId` |

---

## 11. API Integration Points

### Move-In Request → Occupancy Creation
```typescript
// On move request approval with approvedMoveDate
await tx.occupancy.upsert({
  where: { tenantId_unitId_personId_tenancyId_isPrimaryOccupant: {...} },
  create: { status: OccupancyStatusDetail.ACTIVE, moveInDate: approvedMoveDate, ... },
  update: { status: OccupancyStatusDetail.ACTIVE, moveInDate: approvedMoveDate },
});
```

### Move-Out Request → Occupancy End
```typescript
// On move request completion
await tx.occupancy.update({
  where: { id: occupancyId },
  data: { status: OccupancyStatusDetail.ENDED, moveOutDate: completedAt },
});
```

### Legacy PropertyOccupancy Sync
```typescript
// On occupancy ACTIVE
await tx.propertyOccupancy.upsert({
  where: { tenantId_unitId_userId_isActive: {...} },
  create: { isActive: true, ... },
  update: { isActive: true, moveInDate: occupancy.moveInDate },
});

// On occupancy ENDED
await tx.propertyOccupancy.update({
  where: { tenantId_unitId_userId_isActive: {...} },
  data: { isActive: false, moveOutDate: occupancy.moveOutDate },
});
```

---

## 12. Edge Cases Handled

| Scenario | Handling |
|---|---|
| Overlapping move-in requests | Rejected at validation |
| Move-out without approval | Requires approval workflow |
| Occupant dies | Status → ENDED, household updated, audit logged |
| Unit condemned/demolished | Bulk move-out via admin, all occupancies → ENDED |
| Tenancy expires | Background job triggers move-out workflow |
| Owner sells unit | Ownership → ended, occupancy → ENDED if owner-occupant |
| Company employee leaves | Employment end triggers accommodation review |

---

*See `FACILITY360_PROMPT_07_IMPLEMENTATION_REPORT.md` for implementation details.*