# FACILITY360 — People & Occupancy API Reference

**Version:** 1.0  
**Date:** 2026-12-16  
**Base URL:** `/api/v1`  
**Auth:** Bearer JWT + `X-Tenant-Id` header

---

## 1. Person Management

### Create Person
```http
POST /occupancy/people
Content-Type: application/json
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "fullName": "John Doe",
  "preferredName": "John",
  "dateOfBirth": "1990-01-15T00:00:00Z",
  "gender": "MALE",
  "contacts": [
    {"contactType": "PRIMARY_EMAIL", "value": "john@example.com", "isVerified": true, "isPrimary": true, "preferenceOrder": 0},
    {"contactType": "PRIMARY_PHONE", "value": "+919876543210", "isVerified": true, "isPrimary": false, "preferenceOrder": 1}
  ],
  "identityReferences": [
    {"documentType": "AADHAAR", "documentNumber": "123456789012", "issuingAuthority": "UIDAI", "mediaAttachmentId": "uuid"}
  ]
}
```

### List People
```http
GET /occupancy/people?status=ACTIVE&search=john
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Get Person
```http
GET /occupancy/people/{personId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Update Person
```http
POST /occupancy/people/{personId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "preferredName": "Johnny",
  "status": "ACTIVE"
}
```

### Link Person to User Account
```http
POST /occupancy/people/{personId}/link-user
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{"userId": "uuid"}
```

### Add Identity Reference
```http
POST /occupancy/people/{personId}/identities
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "documentType": "PAN",
  "documentNumber": "ABCDE1234F",
  "issuingAuthority": "Income Tax Dept",
  "expiryDate": "2030-01-01T00:00:00Z",
  "mediaAttachmentId": "uuid"
}
```

### Verify Identity Reference
```http
POST /occupancy/identities/{identityId}/verify
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{"isVerified": true, "verifiedBy": "uuid"}
```

---

## 2. Household Management

### Create Household
```http
POST /occupancy/households
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "propertyId": "uuid",
  "unitId": "uuid",
  "name": "Sharma Family",
  "displayLabel": "Unit A-204 - Sharma Family",
  "primaryContactId": "uuid",
  "emergencyContactId": "uuid"
}
```

### List Households
```http
GET /occupancy/households?propertyId=uuid&unitId=uuid
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Get Household
```http
GET /occupancy/households/{householdId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Update Household
```http
POST /occupancy/households/{householdId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "name": "Sharma & Patel Family",
  "status": "ACTIVE",
  "primaryContactId": "uuid"
}
```

### Add Household Member
```http
POST /occupancy/households/{householdId}/members
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "personId": "uuid",
  "relationship": "SPOUSE",
  "memberType": "ADULT",
  "isPrimaryContact": false,
  "isEmergencyContact": true,
  "isGuardian": false,
  "canInviteVisitors": true,
  "canBookAmenities": true,
  "canViewDues": true,
  "canPayMaintenance": false,
  "delegatedPermissions": {
    "canViewDues": true,
    "canPayMaintenance": false,
    "canApproveVisitors": true,
    "canBookAmenities": true
  }
}
```

### Update Household Member
```http
POST /occupancy/households/{householdId}/members/{personId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "canInviteVisitors": true,
  "canBookAmenities": false,
  "delegatedPermissions": {
    "canViewDues": true,
    "canPayMaintenance": true,
    "canApproveVisitors": true,
    "canBookAmenities": true
  }
}
```

### Remove Household Member
```http
POST /occupancy/households/{householdId}/members/{personId}/remove
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

---

## 3. Family & Guardian Relationships

### Create Family Relationship
```http
POST /occupancy/people/{personId}/family
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "relatedPersonId": "uuid",
  "relationshipType": "SPOUSE",
  "validFrom": "2020-01-01T00:00:00Z"
}
```

### Create Guardian Relationship
```http
POST /occupancy/people/{personId}/guardian
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "dependentId": "uuid",
  "relationshipType": "PARENT",
  "authorityScope": {
    "medical": true,
    "financial": true,
    "educational": true,
    "travel": true,
    "facilityAccess": true
  },
  "validFrom": "2026-01-01T00:00:00Z",
  "validTo": "2028-12-31T23:59:59Z"
}
```

---

## 4. Tenancy Management

### Create Tenancy
```http
POST /occupancy/tenancies
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "propertyId": "uuid",
  "unitId": "uuid",
  "tenancyType": "RESIDENTIAL",
  "startDate": "2026-01-01T00:00:00Z",
  "endDate": "2027-12-31T23:59:59Z",
  "approvedOccupantCount": 4,
  "rentAmount": 45000,
  "rentFrequency": "MONTHLY",
  "depositAmount": 90000,
  "depositReference": "DEP-2026-001",
  "agreementReference": "LEASE-2026-ABC-001",
  "documentKeys": ["uuid1", "uuid2"],
  "responsibleManagerId": "uuid",
  "parties": [
    {"personId": "uuid", "partyRole": "PRIMARY_TENANT", "isPrimaryContact": true, "sharePercentage": 100},
    {"personId": "uuid", "partyRole": "CO_TENANT", "sharePercentage": 50}
  ]
}
```

### List Tenancies
```http
GET /occupancy/tenancies?propertyId=uuid&status=ACTIVE
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Get Tenancy
```http
GET /occupancy/tenancies/{tenancyId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Update Tenancy
```http
POST /occupancy/tenancies/{tenancyId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "status": "APPROVED",
  "endDate": "2028-12-31T23:59:59Z",
  "approvedBy": "uuid",
  "approvedAt": "2026-01-15T10:00:00Z"
}
```

### Approve Tenancy
```http
POST /occupancy/tenancies/{tenancyId}/approve
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

---

## 5. Ownership Management

### Create Ownership
```http
POST /occupancy/ownerships
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "propertyId": "uuid",
  "unitId": "uuid",
  "personId": "uuid",
  "ownershipType": "SOLE",
  "sharePercentage": 100,
  "startDate": "2025-01-01T00:00:00Z",
  "documentKeys": ["uuid1", "uuid2"],
  "legalEntityName": "John Doe",
  "registrationNumber": "REG-2025-001"
}
```

### List Ownerships
```http
GET /occupancy/ownerships?propertyId=uuid&personId=uuid&isCurrent=true
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Get Ownership
```http
GET /occupancy/ownerships/{ownershipId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Update Ownership
```http
POST /occupancy/ownerships/{ownershipId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "sharePercentage": 75,
  "isCurrent": true
}
```

### Create Owner Representative
```http
POST /occupancy/ownerships/{ownershipId}/representatives
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "personId": "uuid",
  "representativeScope": "FINANCIAL_ONLY",
  "scopeDetails": {"canApproveExpenses": true, "maxAmountInr": 50000},
  "validFrom": "2026-01-01T00:00:00Z",
  "validTo": "2026-12-31T23:59:59Z"
}
```

### Update Owner Representative
```http
POST /occupancy/representatives/{representativeId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "isActive": false,
  "revokedAt": "2026-06-01T00:00:00Z",
  "revokedBy": "uuid"
}
```

---

## 6. Occupancy Management

### Create Occupancy
```http
POST /occupancy
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "propertyId": "uuid",
  "unitId": "uuid",
  "spaceId": "uuid",
  "personId": "uuid",
  "tenancyId": "uuid",
  "ownershipId": "uuid",
  "occupancyCategory": "TENANT_OCCUPANT",
  "status": "PENDING_APPROVAL",
  "isPrimaryOccupant": true,
  "moveInDate": "2026-01-15T00:00:00Z",
  "delegatedPermissions": {
    "canViewDues": true,
    "canPayMaintenance": false,
    "canApproveVisitors": true,
    "canBookAmenities": true
  },
  "householdId": "uuid",
  "notes": "Family of 4"
}
```

### List Occupancies
```http
GET /occupancy?propertyId=uuid&unitId=uuid&status=ACTIVE
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Get Occupancy
```http
GET /occupancy/{occupancyId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Update Occupancy
```http
POST /occupancy/{occupancyId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "status": "ACTIVE",
  "moveInDate": "2026-01-15T10:00:00Z",
  "approvedBy": "uuid",
  "approvedAt": "2026-01-15T10:00:00Z",
  "approvalReference": "APPR-2026-001"
}
```

### Approve Occupancy
```http
POST /occupancy/{occupancyId}/approve
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{"approvalReference": "APPR-2026-001"}
```

---

## 7. Move Requests

### Create Move Request
```http
POST /occupancy/move-requests
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "propertyId": "uuid",
  "unitId": "uuid",
  "occupancyId": "uuid",
  "personId": "uuid",
  "requestType": "MOVE_IN",
  "requestedMoveDate": "2026-01-15T10:00:00Z",
  "reason": "New tenant moving in",
  "handoverChecklist": ["Key handover", "Meter reading", "Condition report"],
  "inspectionRequired": true
}
```

### List Move Requests
```http
GET /occupancy/move-requests?propertyId=uuid&status=PENDING_APPROVAL
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Get Move Request
```http
GET /occupancy/move-requests/{moveRequestId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

### Update Move Request
```http
POST /occupancy/move-requests/{moveRequestId}
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{
  "status": "APPROVED",
  "approvedMoveDate": "2026-01-15T10:00:00Z",
  "handoverChecklist": {
    "items": [
      {"item": "Key handover", "completed": true, "completedAt": "2026-01-15T10:05:00Z"},
      {"item": "Meter reading - Electricity", "completed": true, "reading": "12345", "unit": "KWH"}
    ]
  },
  "inspectionCompleted": true,
  "inspectionNotes": "Unit in good condition"
}
```

### Complete Move Request
```http
POST /occupancy/move-requests/{moveRequestId}/complete
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>

{"completedBy": "uuid"}
```

---

## 8. Audit Events

### Get Audit Events
```http
GET /occupancy/audit-events?propertyId=uuid&personId=uuid&eventType=MOVE_IN
Authorization: Bearer <token>
X-Tenant-Id: <tenantId>
```

---

## 9. Error Responses

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": {}
  }
}
```

### Common Error Codes
| Code | HTTP | Description |
|---|---|---|
| `TENANT_CONTEXT_REQUIRED` | 403 | No active organisation |
| `PROPERTY_ACCESS_DENIED` | 403 | Not authorised for property |
| `PERSON_NOT_FOUND` | 404 | Person doesn't exist |
| `HOUSEHOLD_NOT_FOUND` | 404 | Household doesn't exist |
| `TENANCY_NOT_FOUND` | 404 | Tenancy doesn't exist |
| `OWNERSHIP_NOT_FOUND` | 404 | Ownership doesn't exist |
| `OCCUPANCY_NOT_FOUND` | 404 | Occupancy doesn't exist |
| `MOVE_REQUEST_NOT_FOUND` | 404 | Move request doesn't exist |
| `MEMBER_EXISTS` | 409 | Person already in household |
| `PRIMARY_OCCUPANT_EXISTS` | 409 | Unit already has primary occupant |
| `TENANCY_OVERLAP` | 409 | Overlapping tenancy dates |
| `OWNERSHIP_SHARE_EXCEEDED` | 400 | Total share > 100% |
| `VALIDATION_ERROR` | 400 | Request validation failed |

---

## 10. Permission Matrix

| Endpoint | OCCUPANT_READ | OCCUPANT_MANAGE |
|---|---|---|
| POST /occupancy/people | | ✓ |
| GET /occupancy/people | ✓ | |
| GET /occupancy/people/:id | ✓ | |
| POST /occupancy/people/:id | | ✓ |
| POST /occupancy/people/:id/link-user | | ✓ |
| POST /occupancy/people/:id/identities | | ✓ |
| POST /occupancy/identities/:id/verify | | ✓ |
| POST /occupancy/households | | ✓ |
| GET /occupancy/households | ✓ | |
| GET /occupancy/households/:id | ✓ | |
| POST /occupancy/households/:id | | ✓ |
| POST /occupancy/households/:id/members | | ✓ |
| POST /occupancy/households/:id/members/:personId | | ✓ |
| POST /occupancy/households/:id/members/:personId/remove | | ✓ |
| POST /occupancy/people/:id/family | | ✓ |
| POST /occupancy/people/:id/guardian | | ✓ |
| POST /occupancy/tenancies | | ✓ |
| GET /occupancy/tenancies | ✓ | |
| GET /occupancy/tenancies/:id | ✓ | |
| POST /occupancy/tenancies/:id | | ✓ |
| POST /occupancy/tenancies/:id/approve | | ✓ |
| POST /occupancy/ownerships | | ✓ |
| GET /occupancy/ownerships | ✓ | |
| GET /occupancy/ownerships/:id | ✓ | |
| POST /occupancy/ownerships/:id | | ✓ |
| POST /occupancy/ownerships/:id/representatives | | ✓ |
| POST /occupancy/representatives/:id | | ✓ |
| POST /occupancy | | ✓ |
| GET /occupancy | ✓ | |
| GET /occupancy/:id | ✓ | |
| POST /occupancy/:id | | ✓ |
| POST /occupancy/:id/approve | | ✓ |
| POST /occupancy/move-requests | | ✓ |
| GET /occupancy/move-requests | ✓ | |
| GET /occupancy/move-requests/:id | ✓ | |
| POST /occupancy/move-requests/:id | | ✓ |
| POST /occupancy/move-requests/:id/complete | | ✓ |
| GET /occupancy/audit-events | ✓ | |

---

*See `FACILITY360_PROMPT_07_IMPLEMENTATION_REPORT.md` for implementation details.*