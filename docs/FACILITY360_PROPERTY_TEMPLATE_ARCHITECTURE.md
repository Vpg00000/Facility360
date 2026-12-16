# FACILITY360 — Property Template Architecture

**Version:** 1.0  
**Date:** 2026-12-15  
**Status:** Implemented (Backend & Database)

---

## 1. Overview

Property Templates provide **repeatable, versioned blueprints** for property structure, amenities, and module configuration. They accelerate onboarding and ensure consistency across similar properties.

---

## 2. Template Model

```sql
CREATE TABLE property_templates (
    id                      UUID PRIMARY KEY,
    tenant_id               UUID REFERENCES organisations(id),  -- NULL = system template
    code                    VARCHAR(60) NOT NULL,
    name                    VARCHAR(150) NOT NULL,
    description             TEXT,
    category                PropertyCategory NOT NULL,
    primary_type_code       VARCHAR(60),
    version                 INTEGER DEFAULT 1,
    structure_blueprint_json    JSONB NOT NULL,
    amenities_blueprint_json    JSONB,
    modules_blueprint_json      JSONB,
    is_system               BOOLEAN DEFAULT false,
    is_active               BOOLEAN DEFAULT true,
    created_by              UUID,
    created_at              TIMESTAMP DEFAULT NOW(),
    updated_at              TIMESTAMP
);
```

### Unique Constraint
`(tenant_id, code, version)` — allows versioning per tenant

### RLS Policy
- **System templates** (`tenant_id = NULL`, `is_system = true`): Visible to all tenants
- **Custom templates** (`tenant_id = current_org`): Visible only to owning tenant

---

## 3. Blueprint JSON Schemas

### 3.1 Structure Blueprint
Array of node definitions. Each node can reference a parent by `parentCode`.

```json
[
  {
    "code": "TWR-A",
    "name": "Tower A",
    "nodeType": "TOWER",
    "displayOrder": 1,
    "areaValue": 50000,
    "areaUnit": "SQFT",
    "capacity": null,
    "propertyTypeOverrideCode": null
  },
  {
    "code": "TWR-A-F01",
    "name": "Floor 01",
    "nodeType": "FLOOR",
    "parentCode": "TWR-A",
    "displayOrder": 1,
    "areaValue": 15000,
    "areaUnit": "SQFT"
  },
  {
    "code": "A-101",
    "name": "Apartment A-101",
    "nodeType": "UNIT",
    "parentCode": "TWR-A-F01",
    "displayOrder": 1,
    "areaValue": 1350,
    "areaUnit": "SQFT",
    "capacity": 4
  }
]
```

**Fields:**
| Field | Required | Description |
|---|---|---|
| code | Yes | Unique within template |
| name | Yes | Display name |
| nodeType | Yes | PropertyStructureType enum value |
| parentCode | No | Code of parent node in same template |
| displayOrder | No | Sibling ordering (default 0) |
| areaValue | No | Area measurement |
| areaUnit | No | SQFT/SQM (default SQFT) |
| capacity | No | Occupancy capacity |
| propertyTypeOverrideCode | No | Mixed-use: different type for this node |

### 3.2 Amenities Blueprint
```json
[
  {
    "name": "Society Clubhouse",
    "category": "CLUBHOUSE",
    "capacity": 120,
    "feePerSlotInr": 1500,
    "requiresApproval": true
  },
  {
    "name": "Fitness Gymnasium",
    "category": "GYM",
    "capacity": 35,
    "feePerSlotInr": 0
  }
]
```

### 3.3 Modules Blueprint
```json
{
  "mod_occupants": true,
  "mod_visitors": true,
  "mod_complaints": true,
  "mod_billing": true,
  "mod_amenities": true,
  "mod_community": true,
  "mod_work_orders": false,
  "mod_assets": false
}
```
Keys = feature keys from subscription plans. Values = boolean enabled.

---

## 4. System Templates (8 Seeded)

| Code | Name | Category | Primary Type | Description |
|---|---|---|---|---|
| APARTMENT_SOCIETY_DEFAULT | Apartment Society & Condominium Blueprint | RESIDENTIAL | HOUSING_SOCIETY | Towers, residential floors, apartments, clubhouse, parking, security cabin |
| INDEPENDENT_HOUSE_DEFAULT | Independent House & Villa Blueprint | RESIDENTIAL | INDEPENDENT_HOUSE | Main house, rooms, garden, parking, utilities |
| CORPORATE_OFFICE_DEFAULT | Corporate Office & Workplace Blueprint | COMMERCIAL | CORPORATE_OFFICE | Office floors, departmental zones, meeting rooms, reception, server room |
| HOTEL_RESORT_DEFAULT | Hotel & Hospitality Wing Blueprint | HOSPITALITY | HOTEL | Guest blocks, floors, rooms/suites, restaurant, kitchen, banquet |
| HOSPITAL_CLINICAL_DEFAULT | Hospital & Healthcare Wing Blueprint | HEALTHCARE | GENERAL_HOSPITAL | Clinical buildings, wings, floors, departments, wards, OT, utilities |
| WAREHOUSE_LOGISTICS_DEFAULT | Warehouse & Logistics Racking Blueprint | WAREHOUSE_LOGISTICS | WAREHOUSE | Warehouses, zones, aisles, racks, bins, loading docks |
| INDUSTRIAL_PLANT_DEFAULT | Industrial & Manufacturing Plant Blueprint | INDUSTRIAL | FACTORY | Production blocks, assembly bays, workshops, utilities, storage |
| MIXED_USE_TOWNSHIP_DEFAULT | Mixed-Use Complex & Township Blueprint | MIXED_USE | MIXED_USE_DEVELOPMENT | Residential towers, retail podium, commercial office, amenities |

---

## 5. Template Operations

### List Templates
```
GET /properties/universal/templates?category=RESIDENTIAL
```
Returns system + tenant templates filtered by category.

### Create Custom Template
```
POST /properties/universal/templates
```
Body: `{ code, name, description, category, primary_type_code, structure_blueprint_json, amenities_blueprint_json?, modules_blueprint_json? }`
- Creates with `tenant_id = current_org`, `is_system = false`, `version = 1`

### Preview Template Application
```
GET /properties/universal/:propertyId/templates/:templateId/preview
```
**Dry-run** — returns:
- `nodesToCreate[]` — structure nodes that would be created
- `spacesToCreate[]` — spaces from structure nodes with capacity/area
- `amenitiesToCreate[]` — amenity definitions
- `modulesToEnable[]` — feature keys
- `conflicts[]` — existing nodes with same codes (if skipExisting=false)

### Apply Template
```
POST /properties/universal/:propertyId/templates/:templateId/apply
```
Body: `{ sections: ["structure","amenities","modules"], skipExisting: true, customiseCodes: { prefix: "PH2-" }? }`

**Transactional execution:**
1. Validate template exists and is active
2. If `sections` includes "structure":
   - Create StructureNodes in dependency order (parents first)
   - Map template codes → created node IDs
   - If `customiseCodes.prefix` provided, prepend to all codes
   - If `skipExisting=true`, skip nodes where code already exists in property
3. If `sections` includes "amenities":
   - Create Amenity records from blueprint
4. If `sections` includes "modules":
   - Update Property.enabled_modules_json (merge with template)
5. Audit log recorded

---

## 6. Versioning

- **System templates:** Version managed by platform updates
- **Custom templates:** Tenant can create new versions
  - `POST /templates` with same `code` → creates `version = max(version) + 1`
  - Preview/apply can specify `version` (future enhancement)

---

## 7. Extensibility

### Custom Node Properties
Add to structure blueprint nodes:
```json
{
  "code": "CUSTOM-01",
  "name": "Custom Node",
  "nodeType": "CUSTOM",
  "metadata": { "customField": "value" }
}
```
Stored in `StructureNode.metadata_json`.

### Template Inheritance (Future)
- Base template + overlay template
- Merge blueprints with override rules

### Template Marketplace (Future)
- Share templates across tenants
- Rating/review system
- Certification by Facility360

---

## 8. Frontend Integration (Pending)

### Required Components
| Component | Purpose |
|---|---|
| `TemplateGallery` | Grid of templates with preview thumbnails |
| `TemplatePreviewModal` | Show structure tree, amenities list, modules |
| `TemplateApplyWizard` | Section selection, code customisation, conflict resolution |
| `TemplateBuilder` | Visual template creation (drag-drop hierarchy) |
| `VersionSelector` | Choose template version |

### Data Flow
```
GET /templates → TemplateGallery (filter by category)
    → Click template → GET /preview → TemplatePreviewModal
    → Click Apply → TemplateApplyWizard (sections, prefix, skipExisting)
    → POST /apply → Success → Refresh property hierarchy
```

---

## 9. Example: Apartment Society Template Application

**Before:** Empty property `GV-PH2` (HOUSING_SOCIETY)

**Apply APARTMENT_SOCIETY_DEFAULT with prefix "PH2-":**

```
Created StructureNodes:
  PH2-TWR-A (TOWER)
    PH2-TWR-A-F01 (FLOOR)
      PH2-A-101 (UNIT, 1350 sqft)
      PH2-A-102 (UNIT, 1350 sqft)
    PH2-TWR-A-F02 (FLOOR)
      ...
  PH2-TWR-B (TOWER)
  PH2-CLB-01 (COMMON_AREA, Clubhouse)
  PH2-PRK-B1 (PARKING_ZONE)
  PH2-SEC-01 (UTILITY_AREA, Security Cabin)

Created Amenities:
  PH2-Society Clubhouse (CLUBHOUSE, 120 capacity, ₹1500/slot)
  PH2-Fitness Gymnasium (GYM, 35 capacity, ₹0/slot)

Enabled Modules:
  mod_occupants, mod_visitors, mod_complaints, mod_billing, mod_amenities, mod_community
```

---

*See `FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md` for implementation details.*