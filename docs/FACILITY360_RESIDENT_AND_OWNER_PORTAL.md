# FACILITY360 — Resident and Owner Portal

**Version:** 1.0  
**Date:** 2026-12-16  
**Status:** Backend Implemented, Frontend Integration Pending

---

## 1. Portal Architecture

The resident/owner portal uses the existing `/portal` route with role-based navigation. The new occupancy lifecycle APIs power the enhanced portal experience.

### Role-Based Navigation

| Role | Nav Items | Key Features |
|---|---|---|
| `PROPERTY_OWNER` | Dashboard, My Units, Ownership, Household, Dues, Visitors, Complaints, Amenities, Notices, Documents | View owned units, manage household delegation, pay dues, approve visitors |
| `RESIDENT` | Dashboard, My Unit, Household, Visitors, Complaints, Dues, Amenities, Notices, Feed | Service requests, guest invites, amenity booking, community feed |
| `TENANT` | Dashboard, My Unit, Household, Tenancy, Visitors, Complaints, Dues, Notices | View tenancy dates, pay rent, request maintenance |
| `FAMILY_MEMBER` | Dashboard, My Unit, Household, Visitors (delegated), Amenities (delegated), Notices | Limited to delegated permissions |

---

## 2. Resident Dashboard (Enhanced)

### Data Sources (New APIs)
| Section | API Endpoint | Data |
|---|---|---|
| My Profile | `GET /occupancy/people/:personId` | Person details, contacts, identity refs |
| My Unit | `GET /occupancy/occupancies?personId=` | Current occupancy, unit details |
| My Household | `GET /occupancy/households?unitId=` | Household members, relationships |
| My Tenancy | `GET /occupancy/tenancies?personId=` | Tenancy dates, rent, deposit, parties |
| My Ownership | `GET /occupancy/ownerships?personId=` | Ownership shares, units, representatives |
| Move Requests | `GET /occupancy/move-requests?personId=` | Pending/completed move-ins/outs |
| Emergency Contacts | From household + person contacts | Verified emergency contacts |

### Self-Service Actions
| Action | API | Permission Check |
|---|---|---|
| Update contact info | `POST /occupancy/people/:personId` | Self or primary contact |
| Request move-out | `POST /occupancy/move-requests` | Occupant of unit |
| Add household member | `POST /occupancy/households/:id/members` | Primary contact |
| Update delegated permissions | `POST /occupancy/households/:id/members/:personId` | Primary contact |
| Submit profile change request | `POST /occupancy/people/:personId` | Self |
| View documents | `GET /occupancy/people/:personId` (identities) | Self or authorised |

---

## 3. Owner Dashboard

### Data Sources
| Section | API Endpoint | Data |
|---|---|---|
| Owned Properties | `GET /occupancy/ownerships?personId=&isCurrent=true` | Property, unit, share % |
| Occupancy Status | `GET /occupancy/occupancies?ownershipId=` | Current occupant, move-in date |
| Tenancy Details | `GET /occupancy/tenancies?propertyId=` | Tenant info, rent, expiry |
| Representatives | `GET /occupancy/ownerships/:id/representatives` | Active representatives, scopes |
| Dues & Payments | Existing billing APIs | Maintenance bills, receipts |
| Documents | From ownership.documentKeys | Title deeds, agreements |

### Owner Actions
| Action | API | Scope |
|---|---|---|
| View occupancy | `GET /occupancy/occupancies` | Owned units only |
| Manage representatives | `POST /occupancy/ownerships/:id/representatives` | Own ownerships |
| Approve tenant move-in | `POST /occupancy/move-requests/:id` | Property admin scope |
| View tenancy | `GET /occupancy/tenancies` | Owned properties |
| Download documents | Storage API | Own documents |

---

## 4. Tenant Dashboard

### Data Sources
| Section | API Endpoint | Data |
|---|---|---|
| Active Tenancy | `GET /occupancy/tenancies?personId=&status=ACTIVE` | Dates, rent, deposit, landlord |
| Occupied Unit | `GET /occupancy/occupancies?personId=&status=ACTIVE` | Unit details, move-in date |
| Household | `GET /occupancy/households?unitId=` | Approved family members |
| Move Requests | `GET /occupancy/move-requests?personId=` | Pending move-out |

### Tenant Actions
| Action | API | Scope |
|---|---|---|
| Request move-out | `POST /occupancy/move-requests` | Own tenancy |
| Add family member | `POST /occupancy/households/:id/members` | If tenancy allows |
| View tenancy docs | `GET /occupancy/tenancies/:id` | Own tenancy |
| Pay rent | Existing billing | Own unit |

---

## 5. Family Member Access

### Delegated Permissions Model
```typescript
interface DelegatedPermissions {
  canViewDues: boolean;
  canPayMaintenance: boolean;
  canApproveVisitors: boolean;
  canBookAmenities: boolean;
  custom: Record<string, unknown>;
}
```

### UI Adaptation
- Navigation filtered by permissions
- Buttons hidden/disabled if no permission
- Clear messaging: "You don't have permission to X. Ask the primary contact."

### Emergency Access
- Family members marked `isEmergencyContact` always see:
  - Emergency contact info
  - Property emergency numbers
  - SOS button (if enabled)

---

## 6. Mobile Integration

### Required Screens
| Screen | API Calls | Offline Support |
|---|---|---|
| My Profile | `GET /occupancy/people/:personId` | Cache profile |
| My Unit | `GET /occupancy/occupancies?personId=` | Cache unit details |
| My Household | `GET /occupancy/households?unitId=` | Cache members |
| Move Requests | `GET /occupancy/move-requests?personId=` | Queue offline |
| Visitor Invites | Existing visitor API | Queue offline |
| Complaints | Existing complaints API | Queue offline |
| Dues & Payments | Existing billing API | Show cached |

### Mobile-Specific Features
- Push notifications for move request updates
- QR code for move-in/out verification
- Photo upload for handover checklist
- Biometric auth for sensitive actions

---

## 7. UI Components Required

### New Components
| Component | Purpose |
|---|---|
| `PersonProfileCard` | Display person with contacts, identity status |
| `HouseholdMemberList` | Members with roles, permissions, actions |
| `TenancyTimeline` | Visual timeline of tenancy periods |
| `OwnershipShareChart` | Pie chart of co-ownership shares |
| `MoveRequestTracker` | Stepper: Requested → Approved → Scheduled → In Progress → Completed |
| `HandoverChecklist` | Interactive checklist with photo upload |
| `DelegatedPermissionsEditor` | Toggle switches for family permissions |
| `EmergencyContactCard` | Prominent display with call/SOS buttons |

### Enhanced Existing Components
| Component | Enhancement |
|---|---|
| `PortalShell` | Add ownership/tenancy tabs for owners |
| `TaskCentre` | Include move requests as tasks |
| `MediaPicker` | Support identity document upload |

---

## 8. Data Flow Examples

### Resident Opens Dashboard
```
1. GET /occupancy/people/:personId → Person + contacts + userAccount
2. GET /occupancy/occupancies?personId= → Current occupancy
3. GET /occupancy/households?unitId= → Household + members
4. GET /occupancy/tenancies?personId= → Tenancy (if tenant)
5. GET /occupancy/ownerships?personId= → Ownership (if owner)
6. GET /occupancy/move-requests?personId= → Pending moves
7. Render dashboard with all data
```

### Owner Approves Move-In
```
1. GET /occupancy/move-requests?propertyId= → List requests
2. Click request → GET /occupancy/move-requests/:id → Details
3. POST /occupancy/move-requests/:id {status: "APPROVED", approvedMoveDate}
4. Background: Creates occupancy, grants access, sends notifications
5. UI refreshes list
```

### Family Member Added
```
1. Owner: POST /occupancy/households/:id/members {personId, relationship, permissions}
2. Backend: Creates HouseholdMember, links to Person, applies delegated permissions
3. If new person: Creates Person, sends activation invite
4. Family member: Can now log in with delegated access
```

---

## 9. Security Considerations

### Access Control
- All endpoints use `OCCUPANT_READ` / `OCCUPANT_MANAGE` permissions
- Scope validation: `assertPropertyAccess(ctx, propertyId)`
- Person data filtered by `allowedUnitIds` in `JwtAuthGuard`

### Data Privacy
- List views: Only names, unit numbers (no phone/email)
- Detail views: Full contacts only for self, primary contact, authorised roles
- Identity documents: Never in list views, download requires permission

### Session Security
- Organisation switching clears unit-scoped caches
- Move-out completion triggers `invalidateUserAccess`
- Delegated permissions re-evaluated on each request

---

## 10. Frontend Integration Status

| Feature | Backend API | Frontend Component | Status |
|---|---|---|---|
| Person profile | ✅ | ❌ | PENDING |
| Household management | ✅ | ❌ | PENDING |
| Tenancy view | ✅ | ❌ | PENDING |
| Ownership view | ✅ | ❌ | PENDING |
| Move requests | ✅ | ❌ | PENDING |
| Delegated permissions | ✅ | ❌ | PENDING |
| Emergency contacts | ✅ | ❌ | PENDING |
| Mobile screens | ✅ | ❌ | PENDING |

---

*See `FACILITY360_PROMPT_07_IMPLEMENTATION_REPORT.md` for implementation details.*