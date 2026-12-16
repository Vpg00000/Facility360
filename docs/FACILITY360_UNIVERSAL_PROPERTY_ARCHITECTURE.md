# FACILITY360 — Universal Property Architecture

**Version:** 1.0  
**Date:** 2026-12-15  
**Status:** Implemented (Backend & Database)

---

## 1. Overview

FACILITY360 implements a **universal property architecture** capable of managing any property type — from independent houses to townships, corporate offices to hospitals, warehouses to data centres — within a single multi-tenant SaaS platform.

The architecture separates:
- **Organisation** (SaaS tenant/customer) from **Property** (physical/operational location)
- **Property** (legal/management entity) from **Site** (operational implementation)
- **Physical hierarchy** (buildings, floors, units) from **Organisational hierarchy** (portfolios, business units, departments)
- **Units** (occupancy containers) from **Spaces** (functional areas within units/structures)

---

## 2. Core Concepts

### 2.1 Organisation ≠ Property
An **Organisation** is the SaaS tenant — the legal entity that subscribes to FACILITY360.  
A **Property** is a managed real-estate or facility asset. One organisation may manage many properties; one property may be owned by one entity and managed by another.

### 2.2 Property ≠ Site
A **Property** represents the managed asset (ownership, contracts, master data).  
A **PropertySite** represents an operational location or implementation (geofence, site manager, attendance boundary). One property may have multiple sites.

### 2.3 Physical ≠ Organisational Hierarchy
| Physical | Organisational |
|---|---|
| Portfolio → Property → Campus → Building → Floor → Unit → Room | Organisation → Business Unit → Branch → Department |
| Warehouse → Zone → Aisle → Rack → Bin | |
| Hospital → Campus → Building → Wing → Floor → Department → Room | |

Spaces bridge both: a `Space` lives in a physical `StructureNode` but may be assigned to a `Department`.

---

## 3. Property Type Catalogue

**110 system property types** across **9 categories**, seeded as `PropertyTypeDefinition` records (`tenant_id = NULL`):

| Category | Count | Examples |
|---|---|---|
| RESIDENTIAL | 20 | INDEPENDENT_HOUSE, VILLA, APARTMENT, HOUSING_SOCIETY, GATED_COMMUNITY, TOWNSHIP, CO_LIVING, SENIOR_LIVING |
| COMMERCIAL | 15 | OFFICE_BUILDING, CORPORATE_OFFICE, BUSINESS_PARK, IT_PARK, COWORKING_SPACE, SHOPPING_MALL, RETAIL_SHOP |
| HOSPITALITY | 12 | HOTEL, RESORT, GUEST_HOUSE, SERVICED_RESIDENCE, BANQUET_HALL, CONVENTION_CENTRE, CLUB |
| HEALTHCARE | 10 | GENERAL_HOSPITAL, MULTI_SPECIALITY_HOSPITAL, CLINIC, DIAGNOSTIC_CENTRE, MEDICAL_COLLEGE, ASSISTED_LIVING |
| EDUCATION | 8 | SCHOOL, COLLEGE, UNIVERSITY, TRAINING_INSTITUTE, RESEARCH_CENTRE, STUDENT_HOSTEL |
| INDUSTRIAL | 10 | FACTORY, MANUFACTURING_PLANT, INDUSTRIAL_PARK, POWER_PLANT, PROCESSING_PLANT, CONSTRUCTION_SITE |
| WAREHOUSE_LOGISTICS | 10 | WAREHOUSE, DISTRIBUTION_CENTRE, FULFILMENT_CENTRE, COLD_STORAGE, LOGISTICS_PARK, CONTAINER_YARD |
| INSTITUTIONAL_GOVT | 10 | GOVERNMENT_OFFICE, POLICE_FACILITY, FIRE_STATION, COURT_BUILDING, DEFENCE_FACILITY |
| SPECIALISED / IFM | 15 | DATA_CENTRE, SPORTS_STADIUM, FILM_STUDIO, RESEARCH_LABORATORY, MIXED_USE_DEVELOPMENT, IFM_CLIENT_FACILITY |

Each type defines:
- `suggestedHierarchyJson` — HierarchyLevel[] for UI onboarding
- `supportedModulesJson` — Feature modules compatible
- `facilityFeaturesJson` — Common amenities
- `defaultMeasurementUnit` — SQFT or SQM

---

## 4. Mixed-Use Properties

A single Property may host multiple functional types:
- **Primary type** — `primary_type_code` (e.g., MIXED_USE_DEVELOPMENT)
- **Secondary types** — `secondary_type_codes` JSON array
- **Building-level override** — `property_type_override_code` on StructureNode

Example: A township with residential towers, retail podium, office block, and hotel — all under one Property record, different StructureNode types per building.

---

## 5. Ownership & Management Relationships

`PropertyOwnershipHistory` tracks temporal relationships:

| Role | Description |
|---|---|
| LEGAL_OWNER | Title holder |
| MANAGEMENT_ORG | Property management company |
| FACILITY_OPERATOR | IFM service provider (e.g., UVG) |
| CLIENT_ENTITY | Client organisation (for IFM) |
| TENANT_ORG | Occupying tenant organisation |

Multiple concurrent roles supported. `is_current` flag for active relationships.

---

## 6. Portfolio Hierarchy

```
Organisation
  └── Portfolio (regional/client grouping)
        └── Portfolio (nested)
              └── Property
                    └── PropertySite (operational)
                          └── StructureNodes (physical)
```

Portfolios are self-referential (`parent_portfolio_id`), have a `manager_id`, and `status`.

---

## 7. Universal Physical Hierarchy

**Single table:** `PropertyStructureNode` with `PropertyStructureType` enum (26 values):

```
PORTFOLIO → CLIENT → PROPERTY → SITE → CAMPUS → ZONE → BUILDING → TOWER → BLOCK → WING → FLOOR → FLOOR_DEPARTMENT → UNIT → ROOM → SUITE
                                              → AISLE → RACK → BIN → BAY → DOCK
                                              → UTILITY_AREA → COMMON_AREA → PARKING_ZONE → CUSTOM
```

**Key features:**
- Recursive parent-child (`parent_id` self-ref)
- `legacy_*_id` fields map to Building/Tower/Floor/Unit for backward compatibility
- `display_order` for sibling ordering
- `property_type_override_code` for mixed-use
- `area_value` + `area_unit` + `capacity`

**Integrity enforced by DB trigger:**
- Cross-tenant property reference blocked
- Self-parent prevention
- Circular hierarchy detection (recursive CTE, 50 levels)
- Cross-property parent reference blocked

---

## 8. Universal Physical Spaces

**Separate table:** `PropertySpace` linked to:
- `structure_node_id` (physical container)
- `floor_id` + `unit_id` (legacy compatibility)

**SpaceCategory enum (7):**
| Category | Examples |
|---|---|
| RESIDENTIAL | APARTMENT, BEDROOM, LIVING_ROOM, KITCHEN, BALCONY |
| OFFICE | PRIVATE_OFFICE, OPEN_WORKSPACE, DESK, MEETING_ROOM, SERVER_ROOM |
| HOSPITALITY | GUEST_ROOM, SUITE, RESTAURANT, BANQUET_AREA |
| HEALTHCARE | PATIENT_ROOM, ICU, OPERATION_THEATRE, LABORATORY |
| INDUSTRIAL | PRODUCTION_AREA, WORKSHOP, MACHINE_ROOM, UTILITY_AREA |
| WAREHOUSE | ZONE, AISLE, RACK, SHELF, BIN, LOADING_BAY, COLD_ROOM |
| COMMON_SHARED | LOBBY, CORRIDOR, PARKING_AREA, GARDEN, CLUBHOUSE, SECURITY_CABIN |

Each space has: `space_type`, `area_value`, `capacity`, `usage_classification`, `availability_status`, `is_accessible`, `attributes_json`.

---

## 9. Property Templates

**System templates (8 seeded):**
1. APARTMENT_SOCIETY_DEFAULT
2. INDEPENDENT_HOUSE_DEFAULT
3. CORPORATE_OFFICE_DEFAULT
4. HOTEL_RESORT_DEFAULT
5. HOSPITAL_CLINICAL_DEFAULT
6. WAREHOUSE_LOGISTICS_DEFAULT
7. INDUSTRIAL_PLANT_DEFAULT
8. MIXED_USE_TOWNSHIP_DEFAULT

**Template blueprint JSON:**
- `structure_blueprint_json` — Array of {code, name, nodeType, parentCode, areaValue, capacity, propertyTypeOverrideCode}
- `amenities_blueprint_json` — Amenity definitions
- `modules_blueprint_json` — Enabled modules

**Application options:**
- Selective sections: structure / amenities / modules
- Skip existing nodes (by code)
- Customise codes (prefix/suffix)

---

## 10. Onboarding & Import

### Persistent Onboarding Drafts
Multi-step wizard state saved in `PropertyOnboardingDraft`:
- `step_index` (1-10)
- `payload_json` (all form data)
- `status`: DRAFT → SUBMITTED → ACTIVATED
- On activation: transactional creation of Property + Portfolio + StructureNodes + Spaces + OwnershipHistory

### Bulk CSV Import
7 import types with templates:
- `properties` — Portfolio, type, address, ownership
- `buildings` — Property, name, code, floors
- `towers` — Property, name, code
- `blocks` — Property, name, code
- `floors` — Building/Tower, floor number, label
- `units` — Floor, unit number, type, area
- `spaces` — StructureNode/Floor/Unit, space type, category, area
- `parking` — Property, code, type, capacity
- `zones` — Property, name, code, type

Import validates: headers, parent FKs, duplicate codes, tenant scope. Produces error report JSON.

---

## 11. API Surface

**Base path:** `/properties/universal`

| Capability | Endpoints |
|---|---|
| Property Types | `GET /types`, `POST /types` |
| Hierarchy | `GET /:propertyId/hierarchy`, `POST /:propertyId/structure`, `POST /structure/:nodeId`, `POST /structure/:nodeId/move` |
| Spaces | `GET /:propertyId/spaces`, `POST /:propertyId/spaces`, `POST /spaces/:spaceId` |
| Templates | `GET /templates`, `POST /templates`, `GET /:propertyId/templates/:templateId/preview`, `POST /:propertyId/templates/:templateId/apply` |
| Onboarding | `GET /onboarding/drafts`, `POST /onboarding/drafts` |
| Import | `GET /import/template/:importType`, `GET /import/jobs`, `POST /import` |

**Permissions:** `PROPERTY_READ`, `PROPERTY_CREATE`, `PROPERTY_STRUCTURE_MANAGE`

---

## 12. Database Security

### RLS Policies
| Table | Policy Type |
|---|---|
| property_structure_nodes | Strict tenant isolation |
| property_spaces | Strict tenant isolation |
| property_ownership_history | Strict tenant isolation |
| property_onboarding_drafts | Strict tenant isolation |
| property_import_jobs | Strict tenant isolation |
| property_type_definitions | Mixed (system = tenant_id NULL visible to all) |
| property_templates | Mixed (system = tenant_id NULL visible to all) |

### Integrity Triggers
1. `trg_f360_structure_node_integrity` — Cross-tenant, self-parent, circular hierarchy
2. `trg_f360_property_space_integrity` — Cross-tenant property, cross-property structure_node, cross-tenant floor/unit
3. `trg_f360_property_ownership_integrity` — Cross-tenant property, cross-tenant client

---

## 13. Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           ORGANISATION (TENANT)                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌──────────────────┐  ┌────────────────────────────────┐  │
│  │ Business    │  │ Portfolio        │  │ Property                       │  │
│  │ Units       │  │ (nested)         │  │ ┌────────────────────────────┐ │  │
│  └─────────────┘  └────────┬─────────┘  │ │ PropertySite (operational) │ │  │
│                            │            │ └──────────────┬─────────────┘ │  │
│                            ▼            │                │               │  │
│                     ┌──────────────┐    │ ┌──────────────▼────────────┐ │  │
│                     │ Property     │    │ │ StructureNode Tree        │ │  │
│                     │ (1..N)       │    │ │ (universal, 26 types)     │ │  │
│                     └──────┬───────┘    │ └──────────────┬────────────┘ │  │
│                            │            │                │               │  │
│                            ▼            │                ▼               │  │
│                     ┌──────────────┐    │ ┌────────────────────────┐   │  │
│                     │ Ownership    │    │ │ PropertySpace          │   │  │
│                     │ History      │    │ │ (7 categories)         │   │  │
│                     └──────────────┘    │ └────────────────────────┘   │  │
│                            │            │                                │  │
│                            ▼            │                                │  │
│                     ┌──────────────┐    │ ┌────────────────────────┐   │  │
│                     │ Templates    │    │ │ Legacy Models            │   │  │
│                     │ (8 system +   │    │ │ Building/Tower/Floor/  │   │  │
│                     │  custom)     │    │ │ Unit/Site (mapped via   │   │  │
│                     └──────────────┘    │ │ legacy_*_id)           │   │  │
│                                         │ └────────────────────────┘   │  │
│                                         └────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 14. Extensibility

- **New property types:** INSERT into `property_type_definitions` (tenant_id = NULL for system, tenant_id = org for custom)
- **New hierarchy levels:** Add to `PropertyStructureType` enum + migration
- **New space categories:** Add to `SpaceCategory` enum + migration
- **Custom space attributes:** Use `attributes_json` (no schema change)
- **New template sections:** Extend blueprint JSON structure

---

## 15. Backward Compatibility

Legacy models preserved:
- `Building` → `PropertyStructureNode` (node_type=BUILDING, legacy_building_id)
- `Tower` → `PropertyStructureNode` (node_type=TOWER, legacy_tower_id)
- `Floor` → `PropertyStructureNode` (node_type=FLOOR, legacy_floor_id)
- `Unit` → `PropertyStructureNode` (node_type=UNIT, legacy_unit_id) + `PropertySpace`
- `PropertySite` → separate operational model (unchanged)

Existing APIs (`/properties`, `/properties/:id`) continue to work with legacy hierarchy.

---

*Document generated from implementation. See `FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md` for full details.*