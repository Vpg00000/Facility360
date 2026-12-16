# FACILITY360 — Building, Floor, Unit, Space Architecture

**Version:** 1.0  
**Date:** 2026-12-15  
**Status:** Implemented (Backend & Database)

---

## 1. Architecture Overview

FACILITY360 maintains **dual hierarchy systems** for backward compatibility and forward extensibility:

| System | Tables | Purpose |
|---|---|---|
| **Legacy** | Building, Tower, Floor, Unit, PropertySite | Existing residential/commercial APIs, occupant mapping |
| **Universal** | PropertyStructureNode, PropertySpace | All property types, mixed-use, warehouse, healthcare, etc. |

Both coexist. Universal nodes have `legacy_*_id` fields linking to legacy records.

---

## 2. Legacy Models (Preserved)

### Building
```sql
id, tenant_id, property_id, site_id, name, code, total_floors, created_by, created_at, updated_at, deleted_at
```
- One-to-many: Property → Buildings
- One-to-many: Building → Floors
- Index: `(tenant_id, property_id)`

### Tower
```sql
id, tenant_id, property_id, name, code, total_floors, created_by, created_at, updated_at, deleted_at
```
- Alternative to Building for high-rise residential
- One-to-many: Tower → Floors

### Floor
```sql
id, tenant_id, building_id, tower_id, floor_number, label, created_by, created_at, updated_at, deleted_at
```
- Belongs to Building OR Tower (one required)
- One-to-many: Floor → Units
- Unique: `(building_id, floor_number)` / `(tower_id, floor_number)`

### Unit
```sql
id, tenant_id, floor_id, unit_number, unit_type (APARTMENT|VILLA|OFFICE_SUITE|WORKSTATION_ZONE|RETAIL_SHOP|WAREHOUSE_BAY|HOTEL_ROOM|UTILITY_ROOM), occupancy_status (VACANT|OWNER_OCCUPIED|TENANT_OCCUPIED|LEASED_OFFICE|UNDER_MAINTENANCE), area_sqft, created_by, created_at, updated_at, deleted_at
```
- One-to-many: Floor → Units
- Occupants linked via `unit_id`
- Unique: `(floor_id, unit_number)`

### PropertySite
```sql
id, tenant_id, property_id, name, code, address_line1, city, state, country, postal_code, latitude, longitude, geofence_radius_meters, manager_name, manager_phone, site_type (OPERATIONAL|ADMINISTRATIVE|UTILITY), status, created_by, created_at, updated_at, deleted_at
```
- Operational location distinct from Property
- Geofence for attendance
- One property can have multiple sites

---

## 3. Universal Models (New)

### PropertyStructureNode
Replaces Building/Tower/Floor/Unit for new architecture. See `FACILITY360_PROPERTY_HIERARCHY_MODEL.md` for full details.

### PropertySpace
**Functional spaces within physical structures** — more granular than Units.

```sql
id, tenant_id, property_id, structure_node_id, floor_id, unit_id, space_code, name, space_category (RESIDENTIAL|OFFICE|HOSPITALITY|HEALTHCARE|INDUSTRIAL|WAREHOUSE|COMMON_SHARED), space_type, area_value, area_unit, capacity, usage_classification, availability_status (AVAILABLE|OCCUPIED|MAINTENANCE|RESERVED), operational_status (ACTIVE|INACTIVE), is_accessible, description, floor_plan_attachment_id, attributes_json, created_by, updated_by, created_at, updated_at, deleted_at
```

**Key Distinctions:**
| Concept | Unit | Space |
|---|---|---|
| Purpose | Occupancy container (tenant/owner) | Functional area (usage) |
| Granularity | Apartment, office suite | Bedroom, meeting room, rack bin |
| Assignment | Occupants, billing | Assets, work orders, housekeeping zones |
| Hierarchy | Floor → Unit | StructureNode/Floor/Unit → Space |

**SpaceCategory → SpaceType Mapping:**

| Category | Types (examples) |
|---|---|
| RESIDENTIAL | APARTMENT, FLAT, VILLA, HOUSE, BEDROOM, LIVING_ROOM, KITCHEN, BATHROOM, BALCONY, TERRACE, STORE_ROOM |
| OFFICE | PRIVATE_OFFICE, OPEN_WORKSPACE, DESK, MEETING_ROOM, BOARDROOM, CONFERENCE_ROOM, RECEPTION, PANTRY, SERVER_ROOM, TRAINING_ROOM |
| HOSPITALITY | GUEST_ROOM, SUITE, RESTAURANT, COMMERCIAL_KITCHEN, BANQUET_AREA, CONFERENCE_HALL, RECREATION_AREA |
| HEALTHCARE | PATIENT_ROOM, ICU, OPERATION_THEATRE, CONSULTATION_ROOM, EMERGENCY_AREA, LABORATORY, PHARMACY, WARD, DIAGNOSTIC_ROOM |
| INDUSTRIAL | PRODUCTION_AREA, WORKSHOP, MACHINE_ROOM, CONTROL_ROOM, UTILITY_AREA, LOADING_DOCK, STORAGE_AREA, MAINTENANCE_ROOM |
| WAREHOUSE | WAREHOUSE_ZONE, AISLE, RACK, SHELF, BIN, LOADING_BAY, COLD_ROOM, DISPATCH_AREA |
| COMMON_SHARED | LOBBY, CORRIDOR, LIFT_LOBBY, STAIRCASE, PARKING_AREA, GARDEN, CLUBHOUSE, SWIMMING_POOL, PLAYGROUND, UTILITY_ROOM, COMMON_TERRACE, SECURITY_CABIN, PUMP_ROOM |

---

## 4. Relationships

```
Property (1) ──────< (N) PropertyStructureNode
    │
    ├──────< (N) Building (legacy)
    │         └────< (N) Floor (legacy)
    │                  └────< (N) Unit (legacy)
    │
    ├──────< (N) Tower (legacy)
    │         └────< (N) Floor (legacy)
    │                  └────< (N) Unit (legacy)
    │
    ├──────< (N) PropertySite (legacy)
    │
    └──────< (N) PropertyStructureNode (universal)
              │
              ├──── Parent/Child (self-ref)
              │
              └────< (N) PropertySpace
                        │
                        ├──── structure_node_id (physical container)
                        ├──── floor_id (legacy floor)
                        └──── unit_id (legacy unit)
```

**Legacy Sync Fields on PropertyStructureNode:**
- `legacy_site_id` → PropertySite
- `legacy_tower_id` → Tower
- `legacy_building_id` → Building
- `legacy_floor_id` → Floor
- `legacy_unit_id` → Unit

---

## 5. API Endpoints

### Legacy (Existing)
| Method | Path | Description |
|---|---|---|
| GET | `/properties` | List properties (with client, BU, branch, counts) |
| POST | `/properties` | Create property (with hierarchyConfig) |
| GET | `/properties/:id` | Full tree (sites, towers, buildings→floors→units, parking) |
| POST | `/properties/buildings` | Create building |
| POST | `/properties/floors` | Create floor |
| POST | `/properties/units` | Create unit |

### Universal (New)
| Method | Path | Description |
|---|---|---|
| GET | `/properties/universal/:propertyId/hierarchy` | Recursive universal tree |
| POST | `/properties/universal/:propertyId/structure` | Create StructureNode |
| POST | `/properties/universal/structure/:nodeId` | Update StructureNode |
| POST | `/properties/universal/structure/:nodeId/move` | Move StructureNode |
| GET | `/properties/universal/:propertyId/spaces` | List spaces (filter by spaceCategory) |
| POST | `/properties/universal/:propertyId/spaces` | Create Space |
| POST | `/properties/universal/spaces/:spaceId` | Update Space |

---

## 6. Occupant & Billing Integration

### Units (Legacy) → Occupants
- `Occupant.unit_id` FK → `Unit.id`
- Occupancy roles: OWNER, TENANT, RESIDENT, FAMILY_MEMBER, OFFICE_EMPLOYEE
- Billing: `MaintenanceBill.unit_id` → Unit

### Spaces (Universal) → Work Orders / Assets / Housekeeping
- `WorkOrder` can reference `space_id` (via metadata_json)
- `Asset.location_label` can map to Space code
- `HousekeepingZone` can map to StructureNode + Spaces

### Migration Path
When onboarding new properties using universal architecture:
1. Create PropertyStructureNodes for buildings/floors/units
2. Create PropertySpaces for functional areas
3. Link legacy Unit records via `legacy_unit_id` for occupant/billing compatibility
4. Legacy APIs continue to work

---

## 7. Example: Apartment Unit → Spaces

```
PropertyStructureNode: UNIT (code: "A-101", name: "Apartment A-101")
    │
    ├─ PropertySpace: BEDROOM (code: "A-101-BR1", area: 180 sqft, capacity: 2)
    ├─ PropertySpace: BEDROOM (code: "A-101-BR2", area: 150 sqft, capacity: 2)
    ├─ PropertySpace: LIVING_ROOM (code: "A-101-LR", area: 350 sqft, capacity: 6)
    ├─ PropertySpace: KITCHEN (code: "A-101-KT", area: 120 sqft, capacity: 0)
    ├─ PropertySpace: BATHROOM (code: "A-101-BT1", area: 60 sqft, capacity: 0)
    ├─ PropertySpace: BATHROOM (code: "A-101-BT2", area: 50 sqft, capacity: 0)
    └─ PropertySpace: BALCONY (code: "A-101-BAL", area: 80 sqft, capacity: 4)
```

---

## 8. Example: Warehouse Rack → Bins

```
PropertyStructureNode: RACK (code: "RCK-01", name: "Rack A1-R01")
    │
    ├─ PropertySpace: BIN (code: "BIN-01", name: "Pallet Bin A1-R01-B01", area: 10 sqm, capacity: 50)
    ├─ PropertySpace: BIN (code: "BIN-02", name: "Pallet Bin A1-R01-B02", area: 10 sqm, capacity: 50)
    └─ PropertySpace: BIN (code: "BIN-03", name: "Pallet Bin A1-R01-B03", area: 10 sqm, capacity: 50)
```

---

## 9. Floor Plan Attachments

`PropertySpace.floor_plan_attachment_id` → `MediaAttachment` (S3-backed)
- Secure signed URLs via Storage service
- RLS enforces tenant isolation
- Used for: space visualization, asset location, emergency evacuation

---

## 10. Attributes JSON (Extensible)

`PropertySpace.attributes_json` stores type-specific fields without schema changes:

```json
// Office desk
{ "hasMonitor": true, "hasDockingStation": false, "deskType": "HOT_DESK" }

// Hospital bed
{ "bedType": "ICU", "hasVentilator": true, "oxygenPort": true }

// Warehouse bin
{ "maxWeightKg": 1000, "dimensionsCm": { "l": 120, "w": 100, "h": 100 }, "temperatureControlled": false }

// Hotel room
{ "roomClass": "DELUXE", "view": "SEA", "maxOccupancy": 2, "hasBathtub": true }
```

---

## 11. Frontend Integration (Pending)

### Required Components
| Component | Data Source |
|---|---|
| `UnitGrid` | `/properties/:id` (legacy) + `/properties/universal/:propertyId/spaces?spaceCategory=RESIDENTIAL` |
| `SpaceManager` | `/properties/universal/:propertyId/spaces` (CRUD) |
| `FloorPlanViewer` | Space floor_plan_attachment_id → signed URL |
| `AssetLocationPicker` | StructureNodes + Spaces |
| `WorkOrderLocationPicker` | StructureNodes + Spaces |

### Data Flow
```
Universal Spaces API → Transform to flat list grouped by StructureNode
    → SpaceManager (create/edit/delete)
    → FloorPlanViewer (click space → show details)
```

---

## 12. Extensibility

- **New space types:** Add to `SpaceCategory` enum + `UNIVERSAL_SPACE_TYPE_CATALOGUE`
- **Custom attributes:** Use `attributes_json` (no migration)
- **New legacy unit types:** Add to `UnitType` enum (backward compat)
- **Space → Space relationships:** Add `parent_space_id` self-ref if needed

---

*See `FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md` for implementation details.*