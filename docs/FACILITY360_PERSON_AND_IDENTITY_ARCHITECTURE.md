# FACILITY360 — Person and Identity Architecture

**Version:** 1.0  
**Date:** 2026-12-16  
**Status:** Implemented (Backend & Database)

---

## 1. Core Domain Model

The architecture separates five distinct concepts as specified in the blueprint:

| Concept | Model | Description |
|---|---|---|
| **Person** | `Person` | Individual human being - the central identity |
| **User Account** | `User` + `PersonUserAccount` | Authenticated login identity |
| **Ownership** | `Ownership` | Legal/recorded ownership of property/unit |
| **Tenancy** | `Tenancy` + `TenancyParty` | Rental/contractual relationship |
| **Occupancy** | `Occupancy` | Physical presence in a unit/space |

---

## 2. Person Model

```prisma
model Person {
  id                  UUID
  tenantId            UUID
  fullName            String
  preferredName       String?
  dateOfBirth         DateTime?
  gender              String?
  profilePhotoKey     String?
  status              PersonStatus  // ACTIVE, INACTIVE, ARCHIVED, MERGED
  contacts            PersonContact[]
  identities          PersonIdentityReference[]
  userAccount         PersonUserAccount?
  ownerships          Ownership[]
  tenancies           TenancyParty[]
  households          HouseholdMember[]
  familyLinks         FamilyRelationship[]
  guardianOf          GuardianRelationship[]
  dependents          GuardianRelationship[]
  occupancies         Occupancy[]
  moveRequests        MoveRequest[]
  auditEvents         OccupancyAuditEvent[]
}
```

### Key Design Decisions

1. **Person ≠ User**: A person may exist without a login account. Linking is explicit via `PersonUserAccount`.
2. **Contact Management**: Multiple contact types (PRIMARY_EMAIL, SECONDARY_EMAIL, PRIMARY_PHONE, ALTERNATE_PHONE, EMERGENCY) with verification status.
3. **Identity References**: Support for AADHAAR, PAN, PASSPORT, DRIVING_LICENSE, VOTER_ID with verification workflow.
4. **Tenant Scoping**: All person records belong to a tenant (organisation).

---

## 3. Household Management

### Household
```prisma
model Household {
  id                  UUID
  tenantId            UUID
  propertyId          UUID
  unitId              UUID
  name                String
  displayLabel        String?
  status              HouseholdStatus  // ACTIVE, INACTIVE, DISSOLVED, TRANSFERRED
  primaryContactId    UUID?
  emergencyContactId  UUID?
  settingsJson        Json?
  members             HouseholdMember[]
}
```

### HouseholdMember
```prisma
model HouseholdMember {
  id                     UUID
  householdId            UUID
  personId               UUID
  relationship           String  // SPOUSE, CHILD, PARENT, GUARDIAN, DEPENDENT, DOMESTIC_HELP, OTHER
  memberType             String  // PRIMARY, ADULT, MINOR, DEPENDENT, DOMESTIC_HELP, OTHER
  status                 String  // ACTIVE, INACTIVE, LEFT, REMOVED
  isPrimaryContact       Boolean
  isEmergencyContact     Boolean
  isGuardian             Boolean
  canInviteVisitors      Boolean
  canBookAmenities       Boolean
  canViewDues            Boolean
  canPayMaintenance      Boolean
  delegatedPermissions   Json
}
```

### Delegated Permissions
Granular permissions per household member:
- Visitor invitation
- Amenity booking
- Dues viewing
- Maintenance payment
- Custom permissions via JSON

---

## 4. Family & Guardian Relationships

### FamilyRelationship
```prisma
model FamilyRelationship {
  personId          UUID
  relatedPersonId   UUID
  relationshipType  // SPOUSE, CHILD, PARENT, SIBLING, GRANDPARENT, GRANDCHILD, UNCLE_AUNT, NEPHEW_NIECE, COUSIN, IN_LAW, OTHER
  isVerified        Boolean
  validFrom         DateTime
  validTo           DateTime?
}
```

### GuardianRelationship
```prisma
model GuardianRelationship {
  guardianId        UUID
  dependentId       UUID
  relationshipType  // PARENT, LEGAL_GUARDIAN, CAREGIVER, AUTHORIZED_REPRESENTATIVE
  authorityScope    Json  // medical, financial, educational, travel, facility_access
  validFrom         DateTime
  validTo           DateTime?
  isActive          Boolean
  approvedBy        UUID?
  approvedAt        DateTime?
}
```

---

## 5. Tenancy Management

### Tenancy
```prisma
model Tenancy {
  id                     UUID
  tenantId               UUID
  propertyId             UUID
  unitId                 UUID
  tenancyType            TenancyType  // RESIDENTIAL, COMMERCIAL, CORPORATE, STUDENT_ACCOMMODATION, STAFF_ACCOMMODATION, SERVICED_ACCOMMODATION, TEMPORARY_RENTAL, OTHER
  status                 TenancyStatus  // DRAFT, PENDING_APPROVAL, PENDING_DOCUMENTS, APPROVED, SCHEDULED, ACTIVE, RENEWAL_PENDING, NOTICE_GIVEN, TERMINATION_PENDING, EXPIRED, TERMINATED, CANCELLED
  startDate              DateTime
  endDate                DateTime?
  noticeDate             DateTime?
  approvedOccupantCount  Int?
  rentAmount             Decimal?
  rentFrequency          String?
  depositAmount          Decimal?
  depositReference       String?
  agreementReference     String?
  documentKeys           Json?
  responsibleManagerId   UUID?
  approvedBy             UUID?
  approvedAt             DateTime?
  parties                TenancyParty[]
  occupancies            Occupancy[]
}
```

### TenancyParty
```prisma
model TenancyParty {
  tenancyId            UUID
  personId             UUID?
  organisationId       UUID?  // For corporate tenancies
  partyRole            // PRIMARY_TENANT, CO_TENANT, GUARANTOR, LANDLORD_REP, CORPORATE_CONTACT
  isPrimaryContact     Boolean
  emergencyContactId   UUID?
  sharePercentage      Decimal?
  liabilityLimit       Decimal?
  joinedAt             DateTime
  leftAt               DateTime?
}
```

---

## 6. Ownership Management

### Ownership
```prisma
model Ownership {
  id                  UUID
  tenantId            UUID
  propertyId          UUID?
  unitId              UUID?
  personId            UUID?
  organisationId      UUID?  // For company ownership
  ownershipType       OwnershipType  // SOLE, JOINT_TENANTS, TENANTS_IN_COMMON, COMPANY, TRUST, OTHER
  sharePercentage     Decimal @default(100.0)
  startDate           DateTime
  endDate             DateTime?
  isCurrent           Boolean @default(true)
  documentKeys        Json?
  legalEntityName     String?
  registrationNumber  String?
  representatives     OwnerRepresentative[]
}
```

### OwnerRepresentative
```prisma
model OwnerRepresentative {
  ownershipId         UUID
  personId            UUID
  representativeScope RepresentativeScope  // FULL_MANAGEMENT, FINANCIAL_ONLY, MAINTENANCE_ONLY, VISITOR_MANAGEMENT, LIMITED
  scopeDetails        Json?
  validFrom           DateTime
  validTo             DateTime?
  isActive            Boolean @default(true)
  approvedBy          UUID?
  approvedAt          DateTime?
  revokedAt           DateTime?
  revokedBy           UUID?
}
```

---

## 7. Occupancy Management

### Occupancy
```prisma
model Occupancy {
  id                     UUID
  tenantId               UUID
  propertyId             UUID
  unitId                 UUID
  spaceId                UUID?  // Link to PropertySpace
  personId               UUID
  tenancyId              UUID?
  ownershipId            UUID?
  occupancyCategory      OccupancyCategory  // OWNER_OCCUPANT, TENANT_OCCUPANT, FAMILY_MEMBER, CO_TENANT, DEPENDENT, COMPANY_EMPLOYEE, STAFF_ACCOMMODATION, STUDENT, GUEST_EXTENDED_STAY, TEMPORARY_OCCUPANT, OTHER
  status                 OccupancyStatusDetail  // PENDING_APPROVAL, APPROVED, SCHEDULED, ACTIVE, TEMPORARILY_ABSENT, MOVE_OUT_PENDING, ENDED, CANCELLED
  isPrimaryOccupant      Boolean @default(false)
  moveInDate             DateTime?
  moveOutDate            DateTime?
  approvedBy             UUID?
  approvedAt             DateTime?
  approvalReference      String?
  delegatedPermissions   Json?
  householdId            UUID?
  notes                  String?
}
```

---

## 8. Move Requests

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
}
```

---

## 9. Audit Trail

```prisma
model OccupancyAuditEvent {
  id                  UUID
  tenantId            UUID
  propertyId          UUID
  unitId              UUID
  personId            UUID
  eventType           String  // MOVE_IN, MOVE_OUT, TRANSFER, HOUSEHOLD_CHANGE, OWNERSHIP_CHANGE, TENANCY_CHANGE, DELEGATION_CHANGE, ACCESS_REVOKED
  eventDescription    String
  oldValues           Json?
  newValues           Json?
  actorId             UUID
  actorRole           String?
  createdAt           DateTime
}
```

---

## 10. API Endpoints

### Person Management
| Method | Endpoint | Permission |
|---|---|---|
| POST | `/occupancy/people` | OCCUPANT_MANAGE |
| GET | `/occupancy/people` | OCCUPANT_READ |
| GET | `/occupancy/people/:personId` | OCCUPANT_READ |
| POST | `/occupancy/people/:personId` | OCCUPANT_MANAGE |
| POST | `/occupancy/people/:personId/link-user` | OCCUPANT_MANAGE |
| POST | `/occupancy/people/:personId/identities` | OCCUPANT_MANAGE |
| POST | `/occupancy/identities/:identityId/verify` | OCCUPANT_MANAGE |

### Household Management
| Method | Endpoint | Permission |
|---|---|---|
| POST | `/occupancy/households` | OCCUPANT_MANAGE |
| GET | `/occupancy/households` | OCCUPANT_READ |
| GET | `/occupancy/households/:householdId` | OCCUPANT_READ |
| POST | `/occupancy/households/:householdId` | OCCUPANT_MANAGE |
| POST | `/occupancy/households/:householdId/members` | OCCUPANT_MANAGE |
| POST | `/occupancy/households/:householdId/members/:personId` | OCCUPANT_MANAGE |
| POST | `/occupancy/households/:householdId/members/:personId/remove` | OCCUPANT_MANAGE |

### Family & Guardian
| Method | Endpoint | Permission |
|---|---|---|
| POST | `/occupancy/people/:personId/family` | OCCUPANT_MANAGE |
| POST | `/occupancy/people/:personId/guardian` | OCCUPANT_MANAGE |

### Tenancy
| Method | Endpoint | Permission |
|---|---|---|
| POST | `/occupancy/tenancies` | OCCUPANT_MANAGE |
| GET | `/occupancy/tenancies` | OCCUPANT_READ |
| GET | `/occupancy/tenancies/:tenancyId` | OCCUPANT_READ |
| POST | `/occupancy/tenancies/:tenancyId` | OCCUPANT_MANAGE |
| POST | `/occupancy/tenancies/:tenancyId/approve` | OCCUPANT_MANAGE |

### Ownership
| Method | Endpoint | Permission |
|---|---|---|
| POST | `/occupancy/ownerships` | OCCUPANT_MANAGE |
| GET | `/occupancy/ownerships` | OCCUPANT_READ |
| GET | `/occupancy/ownerships/:ownershipId` | OCCUPANT_READ |
| POST | `/occupancy/ownerships/:ownershipId` | OCCUPANT_MANAGE |
| POST | `/occupancy/ownerships/:ownershipId/representatives` | OCCUPANT_MANAGE |
| POST | `/occupancy/representatives/:representativeId` | OCCUPANT_MANAGE |

### Occupancy
| Method | Endpoint | Permission |
|---|---|---|
| POST | `/occupancy` | OCCUPANT_MANAGE |
| GET | `/occupancy` | OCCUPANT_READ |
| GET | `/occupancy/:occupancyId` | OCCUPANT_READ |
| POST | `/occupancy/:occupancyId` | OCCUPANT_MANAGE |
| POST | `/occupancy/:occupancyId/approve` | OCCUPANT_MANAGE |

### Move Requests
| Method | Endpoint | Permission |
|---|---|---|
| POST | `/occupancy/move-requests` | OCCUPANT_MANAGE |
| GET | `/occupancy/move-requests` | OCCUPANT_READ |
| GET | `/occupancy/move-requests/:moveRequestId` | OCCUPANT_READ |
| POST | `/occupancy/move-requests/:moveRequestId` | OCCUPANT_MANAGE |
| POST | `/occupancy/move-requests/:moveRequestId/complete` | OCCUPANT_MANAGE |

### Audit
| Method | Endpoint | Permission |
|---|---|---|
| GET | `/occupancy/audit-events` | OCCUPANT_READ |

---

## 11. Permission Mapping

| Role | Scope | Capabilities |
|---|---|---|
| `ORG_OWNER` | Organisation | Full access to all people, households, tenancies, ownerships |
| `PROPERTY_MANAGER` | Property | Manage occupancy, households, move requests for assigned properties |
| `SOCIETY_ADMIN` | Property | Manage residents, households, tenancies, ownerships |
| `PROPERTY_OWNER` | Unit | View own ownership, household, occupancy; manage family delegation |
| `RESIDENT` | Unit | View own household, submit move requests, manage family |
| `TENANT` | Unit | View own tenancy, household, submit move requests |
| `FAMILY_MEMBER` | Unit | Delegated permissions only (visitor, amenities, dues) |

---

## 12. Security & Privacy

### Data Isolation
- All models have `tenantId` with RLS policies
- Cross-tenant references blocked by DB triggers
- Person, household, tenancy, ownership, occupancy all scoped to tenant

### Access Control
- Person data only visible to authorised roles
- Household members only see delegated information
- Tenancy details restricted to parties
- Ownership shares validated (≤100%)

### Privacy
- Personal contacts not exposed in list views
- Emergency contacts restricted
- Identity documents access-controlled
- Audit trail for sensitive operations

---

*Generated from implementation. See `FACILITY360_PROMPT_07_IMPLEMENTATION_REPORT.md` for full details.*