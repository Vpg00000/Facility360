# FACILITY360 — Property Onboarding Workflow

**Version:** 1.0  
**Date:** 2026-12-15  
**Status:** Backend Implemented, Frontend Pending

---

## 1. Workflow Overview

The property onboarding wizard is a **10-step persistent workflow** that guides users from property type selection to activation. State is saved in `PropertyOnboardingDraft` at each step, allowing resume after browser close.

---

## 2. Steps

| Step | Title | Key Fields | Validation |
|---|---|---|---|
| 1 | Select Property Type | `primary_type_code` (from catalogue) | Must be active type |
| 2 | Basic Information | `property_name`, `property_code`, `description` | Code unique per tenant |
| 3 | Address & Location | `address_line1`, `city`, `state`, `country`, `postal_code`, `latitude`, `longitude`, `timezone` | Valid coordinates if provided |
| 4 | Ownership & Management | `client_id`, `management_start_date`, `management_end_date`, `operational_manager_id` | Client must belong to tenant |
| 5 | Property Structure | Template selection OR manual hierarchy config | Hierarchy matches type suggestions |
| 6 | Property Characteristics | `land_area_value/unit`, `built_up_area_value`, `carpet_area_value`, `construction_year`, `completion_date`, `condition`, `usage_status`, `registration_number` | Numeric validation |
| 7 | Facilities & Amenities | Amenity selection from template or custom | Capacity > 0 |
| 8 | Operational Configuration | `operating_hours_json`, `emergency_contact_json`, `enabled_modules_json`, `geofence_radius_meters`, `geofence_polygon_json` | Valid JSON |
| 9 | Review | All entered data summary | — |
| 10 | Save / Activate | `activate: boolean` | If activate: full provisioning transaction |

---

## 3. Data Model: PropertyOnboardingDraft

```sql
CREATE TABLE property_onboarding_drafts (
    id                      UUID PRIMARY KEY,
    tenant_id               UUID NOT NULL REFERENCES organisations(id),
    created_by_user_id      UUID NOT NULL,
    step_index              INTEGER DEFAULT 1,
    primary_type_code       VARCHAR(60),
    property_name           VARCHAR(160),
    property_code           VARCHAR(40),
    payload_json            JSONB NOT NULL,      -- All form data
    status                  VARCHAR(24) DEFAULT 'DRAFT',  -- DRAFT, SUBMITTED, ACTIVATED
    created_property_id     UUID REFERENCES properties(id),
    created_at              TIMESTAMP DEFAULT NOW(),
    updated_at              TIMESTAMP
);
```

---

## 4. API Endpoints

### List Drafts
```
GET /properties/universal/onboarding/drafts
```
Returns user's drafts with `step_index`, `property_name`, `status`, `updated_at`.

### Save / Activate Draft
```
POST /properties/universal/onboarding/drafts
```
Body (UpsertOnboardingDraftInput):
```typescript
{
  draftId?: string;                    // For updates
  stepIndex: number;                   // 1-10
  primaryTypeCode: string;
  propertyName: string;
  propertyCode: string;
  payload: Record<string, unknown>;    // All step data
  activate?: boolean;                  // If true, provision property
}
```

**On `activate=true`:**
1. Validates all required fields present
2. Begins transaction
3. Creates Property record with all fields
4. Creates/assigns Portfolio
5. Applies selected template (if any) → StructureNodes + Spaces + Amenities
6. Creates OwnershipHistory records
7. Updates draft `status = 'ACTIVATED'`, `created_property_id`
8. Commits transaction
9. Audit log recorded

---

## 5. Step-by-Step Field Mapping

### Step 1: Property Type
```json
{ "primaryTypeCode": "HOUSING_SOCIETY" }
```

### Step 2: Basic Info
```json
{ "propertyName": "Green Valley Phase 2", "propertyCode": "GV-PH2", "description": "New residential towers" }
```

### Step 3: Address
```json
{
  "addressLine1": "Survey No. 45, Baner Road",
  "city": "Pune",
  "state": "Maharashtra",
  "country": "India",
  "postalCode": "411045",
  "latitude": 18.5593,
  "longitude": 73.7649,
  "timezone": "Asia/Kolkata"
}
```

### Step 4: Ownership
```json
{
  "clientId": "uuid-of-apex-realty",
  "managementStartDate": "2026-01-01T00:00:00Z",
  "managementEndDate": "2031-01-01T00:00:00Z",
  "operationalManagerId": "uuid-of-site-manager"
}
```

### Step 5: Structure
```json
{
  "useTemplate": true,
  "templateId": "uuid-of-apartment-society-template",
  "customHierarchy": null
}
// OR
{
  "useTemplate": false,
  "customHierarchy": [
    { "level": "TOWER", "label": "Tower", "enabled": true },
    { "level": "FLOOR", "label": "Floor", "enabled": true },
    { "level": "UNIT", "label": "Apartment", "enabled": true }
  ]
}
```

### Step 6: Characteristics
```json
{
  "landAreaValue": 50000,
  "landAreaUnit": "SQFT",
  "builtUpAreaValue": 200000,
  "carpetAreaValue": 150000,
  "constructionYear": 2026,
  "completionDate": "2026-12-31T00:00:00Z",
  "condition": "EXCELLENT",
  "usageStatus": "UNDER_CONSTRUCTION",
  "registrationNumber": "MH/REG/2026/045"
}
```

### Step 7: Facilities
```json
{
  "amenities": [
    { "name": "Clubhouse", "category": "CLUBHOUSE", "capacity": 150, "feePerSlotInr": 2000 },
    { "name": "Swimming Pool", "category": "SWIMMING_POOL", "capacity": 50, "feePerSlotInr": 500 }
  ]
}
```

### Step 8: Operations
```json
{
  "operatingHoursJson": { "mon-fri": "08:00-20:00", "sat": "09:00-18:00", "sun": "10:00-16:00" },
  "emergencyContactJson": { "security": "9876543210", "maintenance": "9876543211", "fire": "101" },
  "enabledModulesJson": { "mod_occupants": true, "mod_visitors": true, "mod_billing": true },
  "geofenceRadiusMeters": 200,
  "geofencePolygonJson": { "type": "Polygon", "coordinates": [...] }
}
```

### Step 9: Review
Read-only summary of all above.

### Step 10: Activate
```json
{ "activate": true }
```

---

## 6. Validation Rules

| Rule | Implementation |
|---|---|
| Property code unique | DB unique index `(tenant_id, code)` + service check |
| Client belongs to tenant | `Client.tenant_id = current_tenant` |
| Template active & compatible | `Template.is_active = true`, `Template.category = Property.category` |
| Hierarchy codes unique | `StructureNode` unique index `(tenant_id, property_id, code)` |
| Geofence valid GeoJSON | PostGIS validation (future) / JSON schema |
| Modules match entitlements | `EntitlementService.assertEntitlement()` |

---

## 7. Error Handling

| Error | HTTP | Resolution |
|---|---|---|
| DUPLICATE_PROPERTY_CODE | 409 | Change code |
| CLIENT_NOT_FOUND | 404 | Select valid client |
| TEMPLATE_INCOMPATIBLE | 400 | Select compatible template |
| ENTITLEMENT_EXCEEDED | 403 | Upgrade plan or delete properties |
| VALIDATION_FAILED | 400 | Fix highlighted fields |

---

## 8. Frontend Integration (Pending)

### Wizard Component Structure
```
PropertyOnboardingWizard
├── StepIndicator (1-10, clickable for completed)
├── Step1_PropertyTypeSelector
├── Step2_BasicInfoForm
├── Step3_AddressForm (with map picker)
├── Step4_OwnershipForm (client selector)
├── Step5_StructureConfig (template gallery + hierarchy builder)
├── Step6_CharacteristicsForm
├── Step7_AmenitiesSelector
├── Step8_OperationsConfig (JSON editors + geofence map)
├── Step9_ReviewSummary
└── Step10_ActivateConfirm
```

### State Management
- Single `payload` object updated per step
- Auto-save to draft API on step change / field blur
- `draftId` stored in localStorage for resume
- Progress persisted via `step_index`

### Resume Flow
1. User visits `/property-admin/new` or `/onboarding`
2. Check `localStorage.getItem('onboarding_draft_id')`
3. If exists: `GET /onboarding/drafts/:draftId` → populate form
4. Continue from `step_index`

---

## 9. Mobile Considerations

- Stepper UI with swipe navigation
- Map picker using native maps
- Camera for document photos (ownership docs)
- Offline draft save → sync when online

---

## 10. Future Enhancements

| Feature | Description |
|---|---|
| Collaborative onboarding | Multiple users edit draft simultaneously |
| AI-assisted field suggestions | Pre-fill from property type defaults |
| Bulk onboarding | CSV import → multiple drafts |
| Approval workflow | Draft → Review → Approve → Activate (for regulated properties) |
| Integration with land records | Auto-fetch from government APIs |

---

*See `FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md` for implementation details.*