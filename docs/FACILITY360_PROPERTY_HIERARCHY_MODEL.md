# FACILITY360 — Property Hierarchy Model

**Version:** 1.0  
**Date:** 2026-12-15  
**Status:** Implemented (Backend & Database)

---

## 1. Universal Hierarchy Design

The property hierarchy uses a **single recursive table** `PropertyStructureNode` with a 26-value enum `PropertyStructureType` instead of separate tables per level. This enables:

- Variable depth per property type
- Mixed-use properties with different structures per building
- Single query for full tree
- Extensibility without schema changes

---

## 2. Hierarchy Levels (PropertyStructureType)

| Level | Enum Value | Typical Parent | Typical Children | Use Case |
|---|---|---|---|---|
| 1 | PORTFOLIO | — | CLIENT, PROPERTY | Portfolio grouping |
| 2 | CLIENT | PORTFOLIO | PROPERTY | IFM client separation |
| 3 | PROPERTY | CLIENT, PORTFOLIO | SITE, CAMPUS, BUILDING, ZONE, TOWER | Root of physical hierarchy |
| 4 | SITE | PROPERTY | CAMPUS, BUILDING, ZONE | Operational site |
| 5 | CAMPUS | PROPERTY, SITE | ZONE, BUILDING, TOWER, BLOCK | Large multi-building |
| 6 | ZONE | CAMPUS, SITE | BUILDING, TOWER, BLOCK, AISLE | Functional zone |
| 7 | BUILDING | PROPERTY, CAMPUS, ZONE | TOWER, BLOCK, WING, FLOOR | Single structure |
| 8 | TOWER | BUILDING, ZONE | FLOOR | High-rise residential |
| 9 | BLOCK | BUILDING, CAMPUS, SITE | WING, FLOOR, ZONE, BAY | Campus/industrial |
| 10 | WING | BLOCK, BUILDING | FLOOR | Hospital/hotel wings |
| 11 | FLOOR | BUILDING, TOWER, BLOCK, WING | FLOOR_DEPARTMENT, UNIT, ROOM | Horizontal level |
| 12 | FLOOR_DEPARTMENT | FLOOR | ROOM, UNIT | Office dept on floor |
| 13 | UNIT | FLOOR, FLOOR_DEPARTMENT | ROOM | Apartment, office suite |
| 14 | ROOM | UNIT, FLOOR, FLOOR_DEPARTMENT | — | Bedroom, meeting room |
| 15 | SUITE | FLOOR | ROOM | Hotel suite |
| 16 | AISLE | ZONE | RACK | Warehouse aisle |
| 17 | RACK | AISLE | BIN | Warehouse rack |
| 18 | BIN | RACK | — | Storage position |
| 19 | BAY | BLOCK, ZONE | — | Industrial bay |
| 20 | DOCK | BUILDING, ZONE | — | Loading dock |
| 21 | UTILITY_AREA | Any | — | Pump room, electrical |
| 22 | COMMON_AREA | Any | — | Lobby, corridor, garden |
| 23 | PARKING_ZONE | PROPERTY, BUILDING | — | Parking areas |
| 24 | CUSTOM | Any | — | Tenant-defined |

---

## 3. Property Type → Hierarchy Mapping

| Property Category | Typical Hierarchy Path |
|---|---|
| **Independent House** | PROPERTY → BUILDING → ROOM |
| **Apartment Building** | PROPERTY → BUILDING → FLOOR → UNIT |
| **Housing Society** | PROPERTY → TOWER → FLOOR → UNIT → ROOM |
| **Township** | PROPERTY → CAMPUS → ZONE → TOWER → FLOOR → UNIT |
| **Corporate Office** | PROPERTY → BUILDING → FLOOR → FLOOR_DEPARTMENT → ROOM |
| **Business Park** | PROPERTY → CAMPUS → BUILDING → FLOOR → UNIT |
| **Hotel** | PROPERTY → BLOCK → FLOOR → SUITE |
| **Hospital** | PROPERTY → CAMPUS → BUILDING → WING → FLOOR → FLOOR_DEPARTMENT → ROOM |
| **Warehouse** | PROPERTY → BUILDING → ZONE → AISLE → RACK → BIN |
| **Industrial Plant** | PROPERTY → SITE → BLOCK → ZONE → BAY |
| **Mixed-Use** | PROPERTY → CAMPUS → ZONE → (TOWER\|BUILDING) → FLOOR → UNIT |

---

## 4. Database Schema

### Table: `property_structure_nodes`

```sql
id              UUID PK
tenant_id       UUID FK → organisations(id)
property_id     UUID FK → properties(id)
parent_id       UUID FK → property_structure_nodes(id) [self-ref, RESTRICT delete]
node_type       PropertyStructureType NOT NULL
code            VARCHAR(60) NOT NULL  -- unique per tenant+property
name            VARCHAR(160) NOT NULL
property_type_override_code  VARCHAR(60)  -- mixed-use override
display_order   INTEGER DEFAULT 0
area_value      DECIMAL(12,2)
area_unit       VARCHAR(16) DEFAULT 'SQFT'
capacity        INTEGER
status          VARCHAR(24) DEFAULT 'ACTIVE'
metadata_json   JSONB
legacy_site_id  UUID  -- maps to PropertySite
legacy_tower_id UUID  -- maps to Tower
legacy_building_id UUID -- maps to Building
legacy_floor_id UUID  -- maps to Floor
legacy_unit_id  UUID  -- maps to Unit
created_by      UUID
updated_by      UUID
created_at      TIMESTAMP
updated_at      TIMESTAMP
deleted_at      TIMESTAMP (soft delete)
```

### Indexes
- `(tenant_id, property_id, parent_id)` — tree queries
- `(tenant_id, property_id, node_type)` — type filters
- `(tenant_id, property_id, code)` **UNIQUE** — code uniqueness

### RLS Policy
Strict tenant isolation: `tenant_id = current_setting('app.current_tenant_id')`

### Integrity Trigger
`trg_f360_structure_node_integrity` BEFORE INSERT/UPDATE:
1. Validates `property_id` belongs to `tenant_id`
2. Prevents self-parent (`parent_id = id`)
3. Validates parent belongs to same `tenant_id` + `property_id`
4. On UPDATE: detects circular references via recursive CTE (max 50 levels)

---

## 5. API Operations

### Get Full Hierarchy Tree
```
GET /properties/universal/:propertyId/hierarchy
```
Returns recursive tree with children arrays. Includes both universal nodes and legacy models (Building/Tower/Floor/Unit).

### Create Structure Node
```
POST /properties/universal/:propertyId/structure
```
Body: `{ node_type, code, name, parent_id?, property_type_override_code?, display_order?, area_value?, area_unit?, capacity?, status?, metadata_json? }`

### Update Structure Node
```
POST /properties/universal/structure/:nodeId
```
Body: Partial update of above fields.

### Move Structure Node
```
POST /properties/universal/structure/:nodeId/move
```
Body: `{ new_parent_id?, new_display_order? }`
- Validates new parent same tenant+property
- Trigger prevents circular reference

---

## 6. Legacy Model Mapping

| Legacy Model | Universal Node Type | Mapping Field |
|---|---|---|
| Building | BUILDING | `legacy_building_id` |
| Tower | TOWER | `legacy_tower_id` |
| Floor | FLOOR | `legacy_floor_id` |
| Unit | UNIT | `legacy_unit_id` |
| PropertySite | SITE | `legacy_site_id` |

Existing APIs (`/properties/:id` tree) continue to use legacy models. New universal APIs use `PropertyStructureNode`.

---

## 7. Example Hierarchies

### Housing Society (Green Valley)
```
PROPERTY: GV-01 (HOUSING_SOCIETY)
├── TOWER: TWR-A
│   ├── FLOOR: TWR-A-F01
│   │   ├── UNIT: A-101 (APARTMENT, 1350 sqft)
│   │   ├── UNIT: A-102
│   │   └── ...
│   └── FLOOR: TWR-A-F02
├── TOWER: TWR-B
├── COMMON_AREA: CLB-01 (Clubhouse)
├── PARKING_ZONE: PRK-B1 (Basement)
└── UTILITY_AREA: SEC-01 (Security Cabin)
```

### Corporate Office (TechPark HQ)
```
PROPERTY: TP-HQ (CORPORATE_OFFICE)
├── BUILDING: BLD-MAIN
│   ├── FLOOR: FLR-01 (Reception & Visitor Hub)
│   ├── FLOOR: FLR-02 (Operations)
│   │   ├── FLOOR_DEPARTMENT: DEPT-ENG (Engineering, 60 capacity)
│   │   └── UTILITY_AREA: SRV-01 (Server Room)
│   └── FLOOR: FLR-03 (Executive)
└── COMMON_AREA: BRD-01 (Boardroom)
```

### Warehouse (Fulfilment Centre)
```
PROPERTY: FC-01 (FULFILMENT_CENTRE)
├── BUILDING: WH-01
│   ├── ZONE: ZN-AMB (Ambient High-Bay)
│   │   ├── AISLE: AIS-01
│   │   │   ├── RACK: RCK-01
│   │   │   │   └── BIN: BIN-01 (Pallet Bin)
│   │   │   └── RACK: RCK-02
│   │   └── AISLE: AIS-02
│   └── DOCK: DOCK-01 (Inbound Loading Dock)
└── UTILITY_AREA: UTL-01 (Pump Room)
```

### Hospital (City Medical Centre)
```
PROPERTY: CM-HOSP (GENERAL_HOSPITAL)
├── CAMPUS: MAIN
│   ├── BUILDING: BLD-CLINIC (Clinical Block)
│   │   ├── WING: WNG-SURG (Surgical Wing)
│   │   │   ├── FLOOR: HFLR-01
│   │   │   │   ├── FLOOR_DEPARTMENT: DEPT-ICU (ICU, 24 beds)
│   │   │   │   │   └── ROOM: OT-01 (Operation Theatre)
│   │   │   │   └── FLOOR_DEPARTMENT: DEPT-WARD
│   │   │   └── FLOOR: HFLR-02
│   └── BUILDING: BLD-DIAG (Diagnostics)
```

### Mixed-Use Township (Riverfront)
```
PROPERTY: RF-MIXED (MIXED_USE_DEVELOPMENT)
├── ZONE: ZN-RES (Residential Zone)
│   ├── TOWER: TWR-R1 (MULTI_TOWER_COMPLEX override)
│   │   └── FLOOR → UNIT → ROOM
├── ZONE: ZN-RET (Retail Podium)
│   ├── BUILDING: BLD-OFC1 (OFFICE_BUILDING override)
│   │   └── FLOOR → FLOOR_DEPARTMENT → ROOM
│   └── BUILDING: BLD-RET1 (SHOPPING_MALL override)
└── COMMON_AREA: CLB-CENTRAL (Clubhouse)
```

---

## 8. Frontend Integration (Pending)

### Required Components
| Component | Purpose |
|---|---|
| `HierarchyTree` | Collapsible tree with drag-drop reorder |
| `NodeEditor` | Create/edit node modal |
| `MoveNodeDialog` | Select new parent + position |
| `NodeTypeSelector` | Filter by property type suggestion |
| `LegacySyncBanner` | Show when legacy models exist |

### Data Flow
```
GET /properties/universal/:propertyId/hierarchy
    → Transform to tree nodes (id, label, children[], type, code, area, capacity)
    → Render in HierarchyTree
    → On create/edit/move: POST to API → Refresh tree
```

---

## 9. Extensibility

- **New hierarchy levels:** Add to `PropertyStructureType` enum + migration
- **Custom node types:** Use `CUSTOM` + `metadata_json` for tenant-specific
- **Property-type validation:** Service validates `node_type` against type's `suggestedHierarchyJson`
- **Cross-property references:** Blocked by trigger

---

*See `FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md` for implementation details.*