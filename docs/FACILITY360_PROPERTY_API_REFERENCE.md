# FACILITY360 — Property API Reference

**Version:** 1.0  
**Date:** 2026-12-15  
**Base URL:** `/api/v1` (via NestJS global prefix)  
**Auth:** Bearer JWT + `X-Tenant-Id` header (or cookie-based tenant context)

---

## 1. Legacy Property APIs (`/properties`)

### List Properties
```
GET /properties
```
**Permissions:** `PROPERTY_READ`

**Query Params:** None

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "name": "Green Valley",
      "code": "GV-01",
      "category": "RESIDENTIAL",
      "client": { "id": "uuid", "name": "Apex Realty" },
      "businessUnit": { "id": "uuid", "name": "Residential Ops", "code": "RES-OPS" },
      "branch": { "id": "uuid", "name": "Pune Branch", "code": "PUN" },
      "_count": { "buildings": 3, "parking": 150 }
    }
  ]
}
```

### Get Property Tree (Full Hierarchy)
```
GET /properties/:id
```
**Permissions:** `PROPERTY_READ`

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "Green Valley",
    "code": "GV-01",
    "category": "RESIDENTIAL",
    "client": { ... },
    "sites": [...],
    "towers": [...],
    "buildings": [
      {
        "id": "uuid",
        "name": "Tower A",
        "code": "TWR-A",
        "totalFloors": 12,
        "floors": [
          {
            "id": "uuid",
            "floorNumber": 1,
            "label": "Ground Floor",
            "units": [
              { "id": "uuid", "unitNumber": "A-101", "unitType": "APARTMENT", "occupancyStatus": "OWNER_OCCUPIED", "areaSqft": 1350 }
            ]
          }
        ]
      }
    ],
    "parking": [...]
  }
}
```

### Create Property
```
POST /properties
```
**Permissions:** `PROPERTY_CREATE`

**Body:**
```json
{
  "name": "Green Valley Phase 2",
  "code": "GV-PH2",
  "categoryCode": "RESIDENTIAL",
  "clientId": "uuid",
  "portfolioId": "uuid",
  "businessUnitId": "uuid",
  "branchId": "uuid",
  "addressLine1": "Survey No. 45, Baner Road",
  "city": "Pune",
  "state": "Maharashtra",
  "country": "India",
  "postalCode": "411045",
  "timezone": "Asia/Kolkata",
  "hierarchyConfig": [
    { "level": "TOWER", "label": "Tower", "enabled": true },
    { "level": "FLOOR", "label": "Floor", "enabled": true },
    { "level": "UNIT", "label": "Apartment", "enabled": true }
  ]
}
```

### Create Building
```
POST /properties/buildings
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "propertyId": "uuid",
  "siteId": "uuid",
  "name": "Tower C",
  "code": "TWR-C",
  "totalFloors": 15
}
```

### Create Floor
```
POST /properties/floors
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "buildingId": "uuid",
  "floorNumber": 5,
  "label": "5th Floor"
}
```

### Create Unit
```
POST /properties/units
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "floorId": "uuid",
  "unitNumber": "C-501",
  "unitType": "APARTMENT",
  "occupancyStatus": "VACANT",
  "areaSqft": 1450
}
```

### Property Dashboard
```
GET /properties/dashboard
```
**Permissions:** `PROPERTY_READ`

**Response:**
```json
{
  "success": true,
  "data": {
    "kpis": {
      "totalProperties": 5,
      "totalClients": 3,
      "totalBuildings": 12,
      "totalUnits": 450,
      "occupiedUnits": 420,
      "vacantUnits": 30
    }
  }
}
```

---

## 2. Universal Property APIs (`/properties/universal`)

### Property Type Catalogue

#### List Property Types
```
GET /properties/universal/types?category=RESIDENTIAL&q=villa&includeInactive=false
```
**Permissions:** `PROPERTY_READ`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "tenantId": null,
      "code": "VILLA",
      "name": "Villa",
      "category": "RESIDENTIAL",
      "description": "Luxury independent villa or estate residence",
      "suggestedHierarchyJson": ["PROPERTY","BUILDING","ROOM"],
      "supportedModulesJson": ["mod_occupants","mod_visitors","mod_complaints","mod_billing","mod_amenities","mod_community"],
      "defaultMeasurementUnit": "SQFT",
      "facilityFeaturesJson": ["PARKING","GARDEN","SWIMMING_POOL"],
      "isSystem": true,
      "isActive": true
    }
  ]
}
```

#### Create Custom Property Type
```
POST /properties/universal/types
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "code": "CUSTOM_VILLA",
  "name": "Custom Villa Type",
  "category": "RESIDENTIAL",
  "description": "Villa with smart home automation",
  "suggestedHierarchy": ["PROPERTY","BUILDING","FLOOR","ROOM"],
  "supportedModules": ["mod_occupants","mod_visitors","mod_assets","mod_iot"],
  "defaultMeasurementUnit": "SQFT",
  "facilityFeatures": ["PARKING","GARDEN","SMART_HOME"]
}
```

---

### Hierarchy Management

#### Get Property Hierarchy Tree
```
GET /properties/universal/:propertyId/hierarchy
```
**Permissions:** `PROPERTY_READ`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "nodeType": "TOWER",
      "code": "TWR-A",
      "name": "Tower A",
      "displayOrder": 1,
      "areaValue": 50000,
      "areaUnit": "SQFT",
      "capacity": null,
      "status": "ACTIVE",
      "children": [
        {
          "id": "uuid",
          "nodeType": "FLOOR",
          "code": "TWR-A-F01",
          "name": "Floor 01",
          "displayOrder": 1,
          "children": [
            { "id": "uuid", "nodeType": "UNIT", "code": "A-101", "name": "Apartment A-101", "areaValue": 1350, "capacity": 4, "children": [] }
          ]
        }
      ]
    }
  ]
}
```

#### Create Structure Node
```
POST /properties/universal/:propertyId/structure
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "nodeType": "TOWER",
  "code": "TWR-D",
  "name": "Tower D",
  "parentId": "uuid-of-property-root",  // optional, defaults to property root
  "propertyTypeOverrideCode": null,
  "displayOrder": 4,
  "areaValue": 60000,
  "areaUnit": "SQFT",
  "capacity": null,
  "status": "ACTIVE",
  "metadataJson": { "constructionPhase": "2" }
}
```

#### Update Structure Node
```
POST /properties/universal/structure/:nodeId
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:** (all fields optional)
```json
{
  "name": "Tower D (Renamed)",
  "displayOrder": 5,
  "status": "UNDER_CONSTRUCTION",
  "metadataJson": { "constructionPhase": "3" }
}
```

#### Move Structure Node
```
POST /properties/universal/structure/:nodeId/move
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "newParentId": "uuid-of-new-parent",  // or null for property root
  "newDisplayOrder": 2
}
```

---

### Space Management

#### List Spaces
```
GET /properties/universal/:propertyId/spaces?spaceCategory=RESIDENTIAL
```
**Permissions:** `PROPERTY_READ`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "structureNodeId": "uuid",
      "floorId": "uuid",
      "unitId": "uuid",
      "spaceCode": "A-101-BR1",
      "name": "Master Bedroom",
      "spaceCategory": "RESIDENTIAL",
      "spaceType": "BEDROOM",
      "areaValue": 180,
      "areaUnit": "SQFT",
      "capacity": 2,
      "usageClassification": "PRIVATE",
      "availabilityStatus": "AVAILABLE",
      "operationalStatus": "ACTIVE",
      "isAccessible": true,
      "attributesJson": { "hasEnsuite": true, "view": "GARDEN" }
    }
  ]
}
```

#### Create Space
```
POST /properties/universal/:propertyId/spaces
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "structureNodeId": "uuid",
  "floorId": "uuid",
  "unitId": "uuid",
  "spaceCode": "A-101-BR2",
  "name": "Bedroom 2",
  "spaceCategory": "RESIDENTIAL",
  "spaceType": "BEDROOM",
  "areaValue": 150,
  "areaUnit": "SQFT",
  "capacity": 2,
  "usageClassification": "PRIVATE",
  "availabilityStatus": "AVAILABLE",
  "operationalStatus": "ACTIVE",
  "isAccessible": true,
  "description": "Secondary bedroom",
  "attributesJson": { "hasEnsuite": false }
}
```

#### Update Space
```
POST /properties/universal/spaces/:spaceId
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:** (all fields optional)

---

### Template Management

#### List Templates
```
GET /properties/universal/templates?category=RESIDENTIAL
```
**Permissions:** `PROPERTY_READ`

#### Create Template
```
POST /properties/universal/templates
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "code": "MY_SOCIETY_TEMPLATE",
  "name": "My Society Template v2",
  "description": "Updated with EV charging",
  "category": "RESIDENTIAL",
  "primaryTypeCode": "HOUSING_SOCIETY",
  "structureBlueprintJson": [...],
  "amenitiesBlueprintJson": [...],
  "modulesBlueprintJson": { "mod_occupants": true, "mod_ev_charging": true }
}
```

#### Preview Template
```
GET /properties/universal/:propertyId/templates/:templateId/preview
```
**Permissions:** `PROPERTY_READ`

**Response:**
```json
{
  "success": true,
  "data": {
    "nodesToCreate": [...],
    "spacesToCreate": [...],
    "amenitiesToCreate": [...],
    "modulesToEnable": ["mod_occupants", "mod_ev_charging"],
    "conflicts": [{ "code": "TWR-A", "message": "Node with this code already exists" }]
  }
}
```

#### Apply Template
```
POST /properties/universal/:propertyId/templates/:templateId/apply
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "sections": ["structure", "amenities", "modules"],
  "skipExisting": true,
  "customiseCodes": { "prefix": "PH2-" }
}
```

---

### Onboarding Drafts

#### List Drafts
```
GET /properties/universal/onboarding/drafts
```
**Permissions:** `PROPERTY_READ`

#### Save/Activate Draft
```
POST /properties/universal/onboarding/drafts
```
**Permissions:** `PROPERTY_CREATE`

**Body:**
```json
{
  "draftId": "uuid",  // optional for update
  "stepIndex": 5,
  "primaryTypeCode": "HOUSING_SOCIETY",
  "propertyName": "Green Valley Phase 2",
  "propertyCode": "GV-PH2",
  "payload": { ... all step data ... },
  "activate": false  // if true, provisions property
}
```

---

### Bulk Import

#### Get CSV Template
```
GET /properties/universal/import/template/properties
```
**Permissions:** `PROPERTY_READ`

**Response:** CSV content with headers + sample row

**Import Types:** `properties`, `buildings`, `towers`, `blocks`, `floors`, `units`, `spaces`, `parking`, `zones`

#### List Import Jobs
```
GET /properties/universal/import/jobs
```
**Permissions:** `PROPERTY_READ`

#### Run CSV Import
```
POST /properties/universal/import
```
**Permissions:** `PROPERTY_STRUCTURE_MANAGE`

**Body:**
```json
{
  "importType": "units",
  "propertyId": "uuid",
  "csvRows": [
    { "floorCode": "TWR-A-F01", "unitNumber": "A-101", "unitType": "APARTMENT", "areaSqft": "1350" },
    { "floorCode": "TWR-A-F01", "unitNumber": "A-102", "unitType": "APARTMENT", "areaSqft": "1250" }
  ],
  "options": { "skipDuplicates": true, "validateOnly": false }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "jobId": "uuid",
    "totalRows": 2,
    "succeededRows": 2,
    "failedRows": 0,
    "errorReportJson": null
  }
}
```

---

## 3. Client Management

### List Clients
```
GET /properties/clients
```
**Permissions:** `ORG_CLIENTS_READ`

### Create Client
```
POST /properties/clients
```
**Permissions:** `ORG_CLIENTS_MANAGE`

**Body:**
```json
{
  "name": "Apex Realty Holdings Pvt. Ltd.",
  "gstin": "27ABCDE1234F1Z5",
  "contactName": "Rajesh Kumar",
  "contactEmail": "rajesh@apexrealty.com",
  "contactPhone": "+919876543210"
}
```

---

## 4. Error Responses

All endpoints return consistent error format:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": { ... }
  }
}
```

**Common Codes:**
| Code | HTTP | Description |
|---|---|---|
| TENANT_CONTEXT_REQUIRED | 403 | No active organisation |
| PROPERTY_ACCESS_DENIED | 403 | User not authorised for property |
| PROPERTY_NOT_FOUND | 404 | Property doesn't exist |
| PROPERTY_CODE_EXISTS | 409 | Duplicate property code |
| CLIENT_NOT_FOUND | 404 | Client not found |
| VALIDATION_ERROR | 400 | Request body invalid |
| ENTITLEMENT_EXCEEDED | 403 | Plan limit reached |

---

## 5. Permission Matrix

| Endpoint | PROPERTY_READ | PROPERTY_CREATE | PROPERTY_STRUCTURE_MANAGE | ORG_CLIENTS_READ | ORG_CLIENTS_MANAGE |
|---|---|---|---|---|---|
| GET /properties | ✓ | | | | |
| GET /properties/:id | ✓ | | | | |
| POST /properties | | ✓ | | | |
| POST /properties/buildings | | | ✓ | | |
| POST /properties/floors | | | ✓ | | |
| POST /properties/units | | | ✓ | | |
| GET /properties/dashboard | ✓ | | | | |
| GET /properties/clients | | | | ✓ | |
| POST /properties/clients | | | | | ✓ |
| GET /properties/universal/types | ✓ | | | | |
| POST /properties/universal/types | | | ✓ | | |
| GET /properties/universal/:id/hierarchy | ✓ | | | | |
| POST /properties/universal/:id/structure | | | ✓ | | |
| POST /properties/universal/structure/:id | | | ✓ | | |
| POST /properties/universal/structure/:id/move | | | ✓ | | |
| GET /properties/universal/:id/spaces | ✓ | | | | |
| POST /properties/universal/:id/spaces | | | ✓ | | |
| POST /properties/universal/spaces/:id | | | ✓ | | |
| GET /properties/universal/templates | ✓ | | | | |
| POST /properties/universal/templates | | | ✓ | | |
| GET /properties/universal/:id/templates/:tid/preview | ✓ | | | | |
| POST /properties/universal/:id/templates/:tid/apply | | | ✓ | | |
| GET /properties/universal/onboarding/drafts | ✓ | | | | |
| POST /properties/universal/onboarding/drafts | | ✓ | | | |
| GET /properties/universal/import/template/:type | ✓ | | | | |
| GET /properties/universal/import/jobs | ✓ | | | | |
| POST /properties/universal/import | | | ✓ | | |

---

*See `FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md` for implementation details.*