# FACILITY360 — Property Database Architecture

**Version:** 1.0  
**Date:** 2026-12-15  
**Migration:** `20261222000000_prompt06_universal_property_architecture`  
**Status:** Applied (Backend & Database)

---

## 1. Schema Overview

The property architecture introduces **6 new tables**, **modifies 3 existing tables**, adds **4 new enums**, and extends **1 existing enum**.

### New Tables (6)

| Table | Purpose | RLS | Trigger |
|---|---|---|---|
| `property_type_definitions` | 110 system + custom property types | Mixed | — |
| `property_structure_nodes` | Universal hierarchy (26 node types) | Strict | Cross-tenant + circular |
| `property_spaces` | Functional spaces (7 categories) | Strict | Cross-tenant + cross-property |
| `property_ownership_history` | Temporal ownership/management | Strict | Cross-tenant + cross-client |
| `property_templates` | Structure/amenity/module blueprints | Mixed | — |
| `property_onboarding_drafts` | Persistent multi-step onboarding | Strict | — |
| `property_import_jobs` | Bulk CSV import audit trail | Strict | — |

### Modified Tables (3)

| Table | New Fields |
|---|---|
| `properties` | 24 fields (lifecycle, areas, geolocation, ownership, mixed-use, modules) |
| `property_portfolios` | `parent_portfolio_id`, `manager_id`, `status` |
| `property_sites` | `latitude`, `longitude`, `geofence_radius_meters`, `manager_name`, `manager_phone`, `site_type`, `status` |

### New Enums (4)

| Enum | Values | Used By |
|---|---|---|
| `PropertyLifecycleStatus` | DRAFT, ONBOARDING, UNDER_VERIFICATION, APPROVED, ACTIVE, OPERATIONAL, TEMPORARILY_CLOSED, UNDER_CONSTRUCTION, UNDER_RENOVATION, SUSPENDED, DECOMMISSIONED, ARCHIVED | `properties.lifecycle_status` |
| `PropertyStructureType` | PORTFOLIO, CLIENT, PROPERTY, SITE, CAMPUS, ZONE, BUILDING, TOWER, BLOCK, WING, FLOOR, FLOOR_DEPARTMENT, UNIT, ROOM, SUITE, AISLE, RACK, BIN, BAY, DOCK, UTILITY_AREA, COMMON_AREA, PARKING_ZONE, CUSTOM | `property_structure_nodes.node_type` |
| `SpaceCategory` | RESIDENTIAL, OFFICE, HOSPITALITY, HEALTHCARE, INDUSTRIAL, WAREHOUSE, COMMON_SHARED | `property_spaces.space_category` |
| `OwnershipPartyRole` | LEGAL_OWNER, MANAGEMENT_ORG, FACILITY_OPERATOR, CLIENT_ENTITY, TENANT_ORG | `property_ownership_history.party_role` |

### Extended Enum (1)

| Enum | New Values | Table |
|---|---|---|
| `PropertyCategory` | HEALTHCARE, EDUCATION, WAREHOUSE_LOGISTICS, INSTITUTIONAL_GOVT, SPECIALISED | `properties.category` |

---

## 2. Table Definitions

### 2.1 property_type_definitions

```sql
CREATE TABLE property_type_definitions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               UUID REFERENCES organisations(id) ON DELETE CASCADE,  -- NULL = system
    code                    VARCHAR(60) NOT NULL,
    name                    VARCHAR(120) NOT NULL,
    category                PropertyCategory NOT NULL,
    description             TEXT,
    suggested_hierarchy_json JSONB NOT NULL,      -- HierarchyLevel[]
    supported_modules_json  JSONB NOT NULL,      -- feature keys[]
    default_measurement_unit VARCHAR(16) NOT NULL DEFAULT 'SQFT',
    facility_features_json  JSONB,               -- string[]
    is_system               BOOLEAN NOT NULL DEFAULT false,
    is_active               BOOLEAN NOT NULL DEFAULT true,
    created_by              UUID,
    created_at              TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMP NOT NULL,
    
    UNIQUE (tenant_id, code)
);

CREATE INDEX property_type_definitions_category_is_active_idx 
  ON property_type_definitions(category, is_active);
```

**RLS:** Mixed — system (`tenant_id IS NULL`) visible to all; custom visible to owning tenant only.

---

### 2.2 property_structure_nodes

```sql
CREATE TABLE property_structure_nodes (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    property_id             UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    parent_id               UUID REFERENCES property_structure_nodes(id) ON DELETE RESTRICT,
    node_type               PropertyStructureType NOT NULL,
    code                    VARCHAR(60) NOT NULL,
    name                    VARCHAR(160) NOT NULL,
    property_type_override_code VARCHAR(60),      -- mixed-use override
    display_order           INTEGER NOT NULL DEFAULT 0,
    area_value              DECIMAL(12,2),
    area_unit               VARCHAR(16) NOT NULL DEFAULT 'SQFT',
    capacity                INTEGER,
    status                  VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    metadata_json           JSONB,
    legacy_site_id          UUID,
    legacy_tower_id         UUID,
    legacy_building_id      UUID,
    legacy_floor_id         UUID,
    legacy_unit_id          UUID,
    created_by              UUID,
    updated_by              UUID,
    created_at              TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMP NOT NULL,
    deleted_at              TIMESTAMP
);

CREATE INDEX property_structure_nodes_tenant_id_property_id_parent_id_idx 
  ON property_structure_nodes(tenant_id, property_id, parent_id);
CREATE INDEX property_structure_nodes_tenant_id_property_id_node_type_idx 
  ON property_structure_nodes(tenant_id, property_id, node_type);
CREATE UNIQUE INDEX property_structure_nodes_tenant_id_property_id_code_key 
  ON property_structure_nodes(tenant_id, property_id, code);
```

**RLS:** Strict tenant isolation.

**Trigger:** `trg_f360_structure_node_integrity` BEFORE INSERT/UPDATE
- Validates `property_id` belongs to `tenant_id`
- Prevents self-parent (`parent_id = id`)
- Validates parent belongs to same `tenant_id` + `property_id`
- On UPDATE: detects circular references (recursive CTE, max 50 levels)

---

### 2.3 property_spaces

```sql
CREATE TABLE property_spaces (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    property_id             UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    structure_node_id       UUID REFERENCES property_structure_nodes(id) ON DELETE SET NULL,
    floor_id                UUID REFERENCES floors(id) ON DELETE SET NULL,
    unit_id                 UUID REFERENCES units(id) ON DELETE SET NULL,
    space_code              VARCHAR(60) NOT NULL,
    name                    VARCHAR(160) NOT NULL,
    space_category          SpaceCategory NOT NULL,
    space_type              VARCHAR(60) NOT NULL,
    area_value              DECIMAL(12,2),
    area_unit               VARCHAR(16) NOT NULL DEFAULT 'SQFT',
    capacity                INTEGER,
    usage_classification    VARCHAR(60),
    availability_status     VARCHAR(32) NOT NULL DEFAULT 'AVAILABLE',
    operational_status      VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    is_accessible           BOOLEAN NOT NULL DEFAULT false,
    description             TEXT,
    floor_plan_attachment_id UUID,
    attributes_json         JSONB,
    created_by              UUID,
    updated_by              UUID,
    created_at              TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMP NOT NULL,
    deleted_at              TIMESTAMP
);

CREATE INDEX property_spaces_tenant_id_property_id_space_category_idx 
  ON property_spaces(tenant_id, property_id, space_category);
CREATE INDEX property_spaces_tenant_id_structure_node_id_idx 
  ON property_spaces(tenant_id, structure_node_id);
CREATE UNIQUE INDEX property_spaces_tenant_id_property_id_space_code_key 
  ON property_spaces(tenant_id, property_id, space_code);
```

**RLS:** Strict tenant isolation.

**Trigger:** `trg_f360_property_space_integrity` BEFORE INSERT/UPDATE
- Validates `property_id` belongs to `tenant_id`
- Validates `structure_node_id` belongs to same `tenant_id` + `property_id`
- Validates `floor_id` belongs to same `tenant_id`
- Validates `unit_id` belongs to same `tenant_id`

---

### 2.4 property_ownership_history

```sql
CREATE TABLE property_ownership_history (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    property_id             UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
    party_role              OwnershipPartyRole NOT NULL,
    party_name              VARCHAR(160) NOT NULL,
    client_id               UUID REFERENCES clients(id) ON DELETE SET NULL,
    contract_reference      VARCHAR(80),
    effective_from          TIMESTAMP NOT NULL,
    effective_to            TIMESTAMP,
    is_current              BOOLEAN NOT NULL DEFAULT true,
    notes                   TEXT,
    created_by              UUID,
    created_at              TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX property_ownership_history_tenant_id_property_id_party_role_idx 
  ON property_ownership_history(tenant_id, property_id, party_role, is_current);
```

**RLS:** Strict tenant isolation.

**Trigger:** `trg_f360_property_ownership_integrity` BEFORE INSERT/UPDATE
- Validates `property_id` belongs to `tenant_id`
- Validates `client_id` belongs to same `tenant_id`

---

### 2.5 property_templates

```sql
CREATE TABLE property_templates (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                   UUID REFERENCES organisations(id) ON DELETE CASCADE,  -- NULL = system
    code                        VARCHAR(60) NOT NULL,
    name                        VARCHAR(150) NOT NULL,
    description                 TEXT,
    category                    PropertyCategory NOT NULL,
    primary_type_code           VARCHAR(60),
    version                     INTEGER NOT NULL DEFAULT 1,
    structure_blueprint_json    JSONB NOT NULL,
    amenities_blueprint_json    JSONB,
    modules_blueprint_json      JSONB,
    is_system                   BOOLEAN NOT NULL DEFAULT false,
    is_active                   BOOLEAN NOT NULL DEFAULT true,
    created_by                  UUID,
    created_at                  TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMP NOT NULL
);

CREATE INDEX property_templates_category_is_active_idx 
  ON property_templates(category, is_active);
CREATE UNIQUE INDEX property_templates_tenant_id_code_version_key 
  ON property_templates(tenant_id, code, version);
```

**RLS:** Mixed — system (`tenant_id IS NULL`) visible to all; custom visible to owning tenant only.

---

### 2.6 property_onboarding_drafts

```sql
CREATE TABLE property_onboarding_drafts (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id               UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    created_by_user_id      UUID NOT NULL,
    step_index              INTEGER NOT NULL DEFAULT 1,
    primary_type_code       VARCHAR(60),
    property_name           VARCHAR(160),
    property_code           VARCHAR(40),
    payload_json            JSONB NOT NULL,
    status                  VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    created_property_id     UUID REFERENCES properties(id),
    created_at              TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMP NOT NULL
);

CREATE INDEX property_onboarding_drafts_tenant_id_status_idx 
  ON property_onboarding_drafts(tenant_id, status);
```

**RLS:** Strict tenant isolation.

---

### 2.7 property_import_jobs

```sql
CREATE TABLE property_import_jobs (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                   UUID NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
    property_id                 UUID REFERENCES properties(id) ON DELETE SET NULL,
    import_type                 VARCHAR(40) NOT NULL,  -- properties, buildings, towers, etc.
    file_name                   VARCHAR(180) NOT NULL,
    status                      VARCHAR(32) NOT NULL DEFAULT 'COMPLETED',
    total_rows                  INTEGER NOT NULL DEFAULT 0,
    succeeded_rows              INTEGER NOT NULL DEFAULT 0,
    failed_rows                 INTEGER NOT NULL DEFAULT 0,
    error_report_json           JSONB,
    created_by_user_id          UUID NOT NULL,
    completed_at                TIMESTAMP,
    created_at                  TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX property_import_jobs_tenant_id_created_at_idx 
  ON property_import_jobs(tenant_id, created_at);
```

**RLS:** Strict tenant isolation.

---

## 3. Modified Tables

### 3.1 properties (24 new fields)

```sql
ALTER TABLE properties ADD COLUMN lifecycle_status PropertyLifecycleStatus NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE properties ADD COLUMN primary_type_code VARCHAR(60);
ALTER TABLE properties ADD COLUMN secondary_type_codes JSONB;
ALTER TABLE properties ADD COLUMN is_mixed_use BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE properties ADD COLUMN latitude DECIMAL(10,7);
ALTER TABLE properties ADD COLUMN longitude DECIMAL(10,7);
ALTER TABLE properties ADD COLUMN geofence_polygon_json JSONB;
ALTER TABLE properties ADD COLUMN geofence_radius_meters INTEGER;
ALTER TABLE properties ADD COLUMN land_area_unit VARCHAR(16);
ALTER TABLE properties ADD COLUMN land_area_value DECIMAL(12,2);
ALTER TABLE properties ADD COLUMN built_up_area_value DECIMAL(12,2);
ALTER TABLE properties ADD COLUMN carpet_area_value DECIMAL(12,2);
ALTER TABLE properties ADD COLUMN completion_date TIMESTAMP;
ALTER TABLE properties ADD COLUMN condition VARCHAR(32);
ALTER TABLE properties ADD COLUMN construction_year INTEGER;
ALTER TABLE properties ADD COLUMN description TEXT;
ALTER TABLE properties ADD COLUMN district VARCHAR(120);
ALTER TABLE properties ADD COLUMN emergency_contact_json JSONB;
ALTER TABLE properties ADD COLUMN enabled_modules_json JSONB;
ALTER TABLE properties ADD COLUMN locality VARCHAR(120);
ALTER TABLE properties ADD COLUMN management_end_date TIMESTAMP;
ALTER TABLE properties ADD COLUMN management_start_date TIMESTAMP;
ALTER TABLE properties ADD COLUMN map_reference VARCHAR(255);
ALTER TABLE properties ADD COLUMN operating_hours_json JSONB;
ALTER TABLE properties ADD COLUMN operational_manager_id UUID;
ALTER TABLE properties ADD COLUMN registration_number VARCHAR(80);
ALTER TABLE properties ADD COLUMN usage_status VARCHAR(32);
```

**New Indexes:**
- `properties_tenant_id_primary_type_code_idx`
- `properties_tenant_id_lifecycle_status_idx`
- `properties_tenant_id_portfolio_id_idx`

---

### 3.2 property_portfolios (3 new fields)

```sql
ALTER TABLE property_portfolios ADD COLUMN manager_id UUID;
ALTER TABLE property_portfolios ADD COLUMN parent_portfolio_id UUID REFERENCES property_portfolios(id) ON DELETE SET NULL;
ALTER TABLE property_portfolios ADD COLUMN status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE';
```

**New Index:**
- `property_portfolios_tenant_id_parent_portfolio_id_idx`

---

### 3.3 property_sites (5 new fields)

```sql
ALTER TABLE property_sites ADD COLUMN latitude DECIMAL(10,7);
ALTER TABLE property_sites ADD COLUMN longitude DECIMAL(10,7);
ALTER TABLE property_sites ADD COLUMN geofence_radius_meters INTEGER;
ALTER TABLE property_sites ADD COLUMN manager_name VARCHAR(120);
ALTER TABLE property_sites ADD COLUMN manager_phone VARCHAR(20);
ALTER TABLE property_sites ADD COLUMN site_type VARCHAR(40) NOT NULL DEFAULT 'OPERATIONAL';
ALTER TABLE property_sites ADD COLUMN status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE';
```

---

## 4. RLS Policy Summary

| Table | Policy Type | Details |
|---|---|---|
| `property_structure_nodes` | Strict | `tenant_id = current_tenant` |
| `property_spaces` | Strict | `tenant_id = current_tenant` |
| `property_ownership_history` | Strict | `tenant_id = current_tenant` |
| `property_onboarding_drafts` | Strict | `tenant_id = current_tenant` |
| `property_import_jobs` | Strict | `tenant_id = current_tenant` |
| `property_type_definitions` | Mixed | `tenant_id IS NULL OR tenant_id = current_tenant` (SELECT); `tenant_id = current_tenant` (write) |
| `property_templates` | Mixed | `tenant_id IS NULL OR tenant_id = current_tenant` (SELECT); `tenant_id = current_tenant` (write) |

---

## 5. Trigger Details

### 5.1 trg_f360_structure_node_integrity

```sql
CREATE OR REPLACE FUNCTION f360_check_structure_node_integrity() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
DECLARE has_cycle boolean := false;
BEGIN
  -- Cross-tenant property check
  IF NOT EXISTS (
    SELECT 1 FROM properties p
    WHERE p.id = NEW.property_id AND p.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on property_structure_nodes (tenant_id=%)', NEW.tenant_id USING ERRCODE = '23503';
  END IF;

  IF NEW.parent_id IS NOT NULL THEN
    -- Self-parent prevention
    IF NEW.parent_id = NEW.id THEN
      RAISE EXCEPTION 'Circular property hierarchy rejected: node cannot be its own parent (id=%)', NEW.id USING ERRCODE = '23503';
    END IF;

    -- Cross-tenant/cross-property parent check
    IF NOT EXISTS (
      SELECT 1 FROM property_structure_nodes parent_node
      WHERE parent_node.id = NEW.parent_id
        AND parent_node.tenant_id = NEW.tenant_id
        AND parent_node.property_id = NEW.property_id
    ) THEN
      RAISE EXCEPTION 'Cross-tenant or cross-property parent node reference blocked (tenant_id=%)', NEW.tenant_id USING ERRCODE = '23503';
    END IF;

    -- Circular reference detection on UPDATE
    IF TG_OP = 'UPDATE' THEN
      WITH RECURSIVE anc AS (
        SELECT id, parent_id, 1 AS lvl
        FROM property_structure_nodes
        WHERE id = NEW.parent_id
        UNION ALL
        SELECT n.id, n.parent_id, anc.lvl + 1
        FROM property_structure_nodes n
        JOIN anc ON n.id = anc.parent_id
        WHERE anc.lvl < 50
      )
      SELECT EXISTS(SELECT 1 FROM anc WHERE anc.id = NEW.id) INTO has_cycle;

      IF has_cycle THEN
        RAISE EXCEPTION 'Circular property hierarchy rejected on move (id=%)', NEW.id USING ERRCODE = '23503';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_f360_structure_node_integrity
  BEFORE INSERT OR UPDATE ON property_structure_nodes
  FOR EACH ROW EXECUTE FUNCTION f360_check_structure_node_integrity();
```

---

### 5.2 trg_f360_property_space_integrity

```sql
CREATE OR REPLACE FUNCTION f360_check_property_space_integrity() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
BEGIN
  -- Cross-tenant property check
  IF NOT EXISTS (
    SELECT 1 FROM properties p
    WHERE p.id = NEW.property_id AND p.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on property_spaces (tenant_id=%)', NEW.tenant_id USING ERRCODE = '23503';
  END IF;

  -- Cross-tenant/cross-property structure_node check
  IF NEW.structure_node_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM property_structure_nodes sn
    WHERE sn.id = NEW.structure_node_id
      AND sn.tenant_id = NEW.tenant_id
      AND sn.property_id = NEW.property_id
  ) THEN
    RAISE EXCEPTION 'Cross-tenant or cross-property structure node blocked on property_spaces (tenant_id=%)', NEW.tenant_id USING ERRCODE = '23503';
  END IF;

  -- Cross-tenant floor check
  IF NEW.floor_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM floors f WHERE f.id = NEW.floor_id AND f.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'Cross-tenant floor reference blocked on property_spaces (tenant_id=%)', NEW.tenant_id USING ERRCODE = '23503';
  END IF;

  -- Cross-tenant unit check
  IF NEW.unit_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM units u WHERE u.id = NEW.unit_id AND u.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'Cross-tenant unit reference blocked on property_spaces (tenant_id=%)', NEW.tenant_id USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_f360_property_space_integrity
  BEFORE INSERT OR UPDATE ON property_spaces
  FOR EACH ROW EXECUTE FUNCTION f360_check_property_space_integrity();
```

---

### 5.3 trg_f360_property_ownership_integrity

```sql
CREATE OR REPLACE FUNCTION f360_check_property_ownership_integrity() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = pg_catalog, public
AS $$
BEGIN
  -- Cross-tenant property check
  IF NOT EXISTS (
    SELECT 1 FROM properties p WHERE p.id = NEW.property_id AND p.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on property_ownership_history (tenant_id=%)', NEW.tenant_id USING ERRCODE = '23503';
  END IF;

  -- Cross-tenant client check
  IF NEW.client_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM clients c WHERE c.id = NEW.client_id AND c.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'Cross-tenant client reference blocked on property_ownership_history (tenant_id=%)', NEW.tenant_id USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_f360_property_ownership_integrity
  BEFORE INSERT OR UPDATE ON property_ownership_history
  FOR EACH ROW EXECUTE FUNCTION f360_check_property_ownership_integrity();
```

---

## 6. Data Backfill (Migration)

### Primary Type Code Backfill
```sql
UPDATE properties
SET primary_type_code = CASE category::text
  WHEN 'RESIDENTIAL' THEN 'HOUSING_SOCIETY'
  WHEN 'COMMERCIAL' THEN 'BUSINESS_PARK'
  WHEN 'INDUSTRIAL' THEN 'FACTORY'
  WHEN 'HOSPITALITY' THEN 'HOTEL'
  WHEN 'MIXED_USE' THEN 'MIXED_USE_DEVELOPMENT'
  WHEN 'HEALTHCARE' THEN 'GENERAL_HOSPITAL'
  WHEN 'EDUCATION' THEN 'UNIVERSITY'
  WHEN 'WAREHOUSE_LOGISTICS' THEN 'WAREHOUSE'
  WHEN 'INSTITUTIONAL_GOVT' THEN 'GOVERNMENT_OFFICE'
  WHEN 'SPECIALISED' THEN 'DATA_CENTRE'
  ELSE 'IFM_CLIENT_FACILITY'
END
WHERE primary_type_code IS NULL;
```

### UVG Seed Data (via seed-properties.ts)
- Portfolio: "West & South India IFM Portfolio" (UVG-WEST-COM)
- Properties linked to portfolio
- OwnershipHistory: LEGAL_OWNER (client) + FACILITY_OPERATOR (UVG)
- StructureNodes: Building + Floor per property
- Spaces: Lobby + Pump Room per property

---

## 7. Migration Safety

| Aspect | Approach |
|---|---|
| **Backward compatibility** | Legacy tables (Building, Tower, Floor, Unit, PropertySite) unchanged; `legacy_*_id` fields on StructureNodes |
| **No data loss** | All ADD COLUMN with defaults or NULL; no DROP COLUMN |
| **Unique constraints** | Created after backfill to avoid conflicts |
| **RLS enable** | `FORCE ROW LEVEL SECURITY` ensures no bypass |
| **Trigger safety** | `SET search_path = pg_catalog, public` prevents search_path injection |
| **Rollback** | Standard Prisma migration rollback (dropping new tables, columns, triggers, indexes) |

---

## 8. Performance Considerations

| Query Pattern | Index |
|---|---|
| Hierarchy tree (parent → children) | `(tenant_id, property_id, parent_id)` |
| Type-based node listing | `(tenant_id, property_id, node_type)` |
| Code lookup | `(tenant_id, property_id, code)` UNIQUE |
| Space category filter | `(tenant_id, property_id, space_category)` |
| Space by structure node | `(tenant_id, structure_node_id)` |
| Ownership current roles | `(tenant_id, property_id, party_role, is_current)` |
| Portfolio nesting | `(tenant_id, parent_portfolio_id)` |
| Property by portfolio | `(tenant_id, portfolio_id)` |
| Property by type code | `(tenant_id, primary_type_code)` |
| Property by lifecycle | `(tenant_id, lifecycle_status)` |

---

## 9. Extensibility Points

| Extension | Method |
|---|---|
| New property type | INSERT into `property_type_definitions` (tenant_id = org for custom) |
| New hierarchy level | Add to `PropertyStructureType` enum + migration |
| New space category | Add to `SpaceCategory` enum + migration |
| Custom space attributes | Use `attributes_json` (no schema change) |
| Custom node metadata | Use `metadata_json` (no schema change) |
| New ownership role | Add to `OwnershipPartyRole` enum + migration |
| Template versioning | Increment `version` on custom template update |

---

*See `FACILITY360_PROMPT_06_IMPLEMENTATION_REPORT.md` for implementation details.*