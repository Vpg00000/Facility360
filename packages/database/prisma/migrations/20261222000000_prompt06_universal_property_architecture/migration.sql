-- CreateEnum
CREATE TYPE "PropertyLifecycleStatus" AS ENUM ('DRAFT', 'ONBOARDING', 'UNDER_VERIFICATION', 'APPROVED', 'ACTIVE', 'OPERATIONAL', 'TEMPORARILY_CLOSED', 'UNDER_CONSTRUCTION', 'UNDER_RENOVATION', 'SUSPENDED', 'DECOMMISSIONED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PropertyStructureType" AS ENUM ('PORTFOLIO', 'CLIENT', 'PROPERTY', 'SITE', 'CAMPUS', 'ZONE', 'BUILDING', 'TOWER', 'BLOCK', 'WING', 'FLOOR', 'FLOOR_DEPARTMENT', 'UNIT', 'ROOM', 'SUITE', 'AISLE', 'RACK', 'BIN', 'BAY', 'DOCK', 'UTILITY_AREA', 'COMMON_AREA', 'PARKING_ZONE', 'CUSTOM');

-- CreateEnum
CREATE TYPE "SpaceCategory" AS ENUM ('RESIDENTIAL', 'OFFICE', 'HOSPITALITY', 'HEALTHCARE', 'INDUSTRIAL', 'WAREHOUSE', 'COMMON_SHARED');

-- CreateEnum
CREATE TYPE "OwnershipPartyRole" AS ENUM ('LEGAL_OWNER', 'MANAGEMENT_ORG', 'FACILITY_OPERATOR', 'CLIENT_ENTITY', 'TENANT_ORG');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PropertyCategory" ADD VALUE 'HEALTHCARE';
ALTER TYPE "PropertyCategory" ADD VALUE 'EDUCATION';
ALTER TYPE "PropertyCategory" ADD VALUE 'WAREHOUSE_LOGISTICS';
ALTER TYPE "PropertyCategory" ADD VALUE 'INSTITUTIONAL_GOVT';
ALTER TYPE "PropertyCategory" ADD VALUE 'SPECIALISED';

-- AlterTable
ALTER TABLE "permission_delegations" ALTER COLUMN "permission_codes" DROP DEFAULT;

-- AlterTable
ALTER TABLE "properties" ADD COLUMN     "built_up_area_value" DECIMAL(12,2),
ADD COLUMN     "carpet_area_value" DECIMAL(12,2),
ADD COLUMN     "completion_date" TIMESTAMP(3),
ADD COLUMN     "condition" VARCHAR(32),
ADD COLUMN     "construction_year" INTEGER,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "district" VARCHAR(120),
ADD COLUMN     "emergency_contact_json" JSONB,
ADD COLUMN     "enabled_modules_json" JSONB,
ADD COLUMN     "geofence_polygon_json" JSONB,
ADD COLUMN     "geofence_radius_meters" INTEGER,
ADD COLUMN     "is_mixed_use" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "land_area_unit" VARCHAR(16),
ADD COLUMN     "land_area_value" DECIMAL(12,2),
ADD COLUMN     "latitude" DECIMAL(10,7),
ADD COLUMN     "lifecycle_status" "PropertyLifecycleStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "locality" VARCHAR(120),
ADD COLUMN     "longitude" DECIMAL(10,7),
ADD COLUMN     "management_end_date" TIMESTAMP(3),
ADD COLUMN     "management_start_date" TIMESTAMP(3),
ADD COLUMN     "map_reference" VARCHAR(255),
ADD COLUMN     "operating_hours_json" JSONB,
ADD COLUMN     "operational_manager_id" UUID,
ADD COLUMN     "primary_type_code" VARCHAR(60),
ADD COLUMN     "registration_number" VARCHAR(80),
ADD COLUMN     "secondary_type_codes" JSONB,
ADD COLUMN     "usage_status" VARCHAR(32);

-- AlterTable
ALTER TABLE "property_portfolios" ADD COLUMN     "manager_id" UUID,
ADD COLUMN     "parent_portfolio_id" UUID,
ADD COLUMN     "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "property_sites" ADD COLUMN     "geofence_radius_meters" INTEGER,
ADD COLUMN     "latitude" DECIMAL(10,7),
ADD COLUMN     "longitude" DECIMAL(10,7),
ADD COLUMN     "manager_name" VARCHAR(120),
ADD COLUMN     "manager_phone" VARCHAR(20),
ADD COLUMN     "site_type" VARCHAR(40) NOT NULL DEFAULT 'OPERATIONAL',
ADD COLUMN     "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "user_sessions" ALTER COLUMN "family_id" DROP DEFAULT;

-- CreateTable
CREATE TABLE "property_type_definitions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "category" "PropertyCategory" NOT NULL,
    "description" TEXT,
    "suggested_hierarchy_json" JSONB NOT NULL,
    "supported_modules_json" JSONB NOT NULL,
    "default_measurement_unit" VARCHAR(16) NOT NULL DEFAULT 'SQFT',
    "facility_features_json" JSONB,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "property_type_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_structure_nodes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "parent_id" UUID,
    "node_type" "PropertyStructureType" NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "property_type_override_code" VARCHAR(60),
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "area_value" DECIMAL(12,2),
    "area_unit" VARCHAR(16) NOT NULL DEFAULT 'SQFT',
    "capacity" INTEGER,
    "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "metadata_json" JSONB,
    "legacy_site_id" UUID,
    "legacy_tower_id" UUID,
    "legacy_building_id" UUID,
    "legacy_floor_id" UUID,
    "legacy_unit_id" UUID,
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "property_structure_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_spaces" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "structure_node_id" UUID,
    "floor_id" UUID,
    "unit_id" UUID,
    "space_code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "space_category" "SpaceCategory" NOT NULL,
    "space_type" VARCHAR(60) NOT NULL,
    "area_value" DECIMAL(12,2),
    "area_unit" VARCHAR(16) NOT NULL DEFAULT 'SQFT',
    "capacity" INTEGER,
    "usage_classification" VARCHAR(60),
    "availability_status" VARCHAR(32) NOT NULL DEFAULT 'AVAILABLE',
    "operational_status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "is_accessible" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "floor_plan_attachment_id" UUID,
    "attributes_json" JSONB,
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "property_spaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_ownership_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "party_role" "OwnershipPartyRole" NOT NULL,
    "party_name" VARCHAR(160) NOT NULL,
    "client_id" UUID,
    "contract_reference" VARCHAR(80),
    "effective_from" TIMESTAMP(3) NOT NULL,
    "effective_to" TIMESTAMP(3),
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_ownership_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "category" "PropertyCategory" NOT NULL,
    "primary_type_code" VARCHAR(60),
    "version" INTEGER NOT NULL DEFAULT 1,
    "structure_blueprint_json" JSONB NOT NULL,
    "amenities_blueprint_json" JSONB,
    "modules_blueprint_json" JSONB,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "property_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_onboarding_drafts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "step_index" INTEGER NOT NULL DEFAULT 1,
    "primary_type_code" VARCHAR(60),
    "property_name" VARCHAR(160),
    "property_code" VARCHAR(40),
    "payload_json" JSONB NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    "created_property_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "property_onboarding_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_import_jobs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID,
    "import_type" VARCHAR(40) NOT NULL,
    "file_name" VARCHAR(180) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'COMPLETED',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "succeeded_rows" INTEGER NOT NULL DEFAULT 0,
    "failed_rows" INTEGER NOT NULL DEFAULT 0,
    "error_report_json" JSONB,
    "created_by_user_id" UUID NOT NULL,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "property_type_definitions_category_is_active_idx" ON "property_type_definitions"("category", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "property_type_definitions_tenant_id_code_key" ON "property_type_definitions"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "property_structure_nodes_tenant_id_property_id_parent_id_idx" ON "property_structure_nodes"("tenant_id", "property_id", "parent_id");

-- CreateIndex
CREATE INDEX "property_structure_nodes_tenant_id_property_id_node_type_idx" ON "property_structure_nodes"("tenant_id", "property_id", "node_type");

-- CreateIndex
CREATE UNIQUE INDEX "property_structure_nodes_tenant_id_property_id_code_key" ON "property_structure_nodes"("tenant_id", "property_id", "code");

-- CreateIndex
CREATE INDEX "property_spaces_tenant_id_property_id_space_category_idx" ON "property_spaces"("tenant_id", "property_id", "space_category");

-- CreateIndex
CREATE INDEX "property_spaces_tenant_id_structure_node_id_idx" ON "property_spaces"("tenant_id", "structure_node_id");

-- CreateIndex
CREATE UNIQUE INDEX "property_spaces_tenant_id_property_id_space_code_key" ON "property_spaces"("tenant_id", "property_id", "space_code");

-- CreateIndex
CREATE INDEX "property_ownership_history_tenant_id_property_id_party_role_idx" ON "property_ownership_history"("tenant_id", "property_id", "party_role", "is_current");

-- CreateIndex
CREATE INDEX "property_templates_category_is_active_idx" ON "property_templates"("category", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "property_templates_tenant_id_code_version_key" ON "property_templates"("tenant_id", "code", "version");

-- CreateIndex
CREATE INDEX "property_onboarding_drafts_tenant_id_status_idx" ON "property_onboarding_drafts"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "property_import_jobs_tenant_id_created_at_idx" ON "property_import_jobs"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "properties_tenant_id_primary_type_code_idx" ON "properties"("tenant_id", "primary_type_code");

-- CreateIndex
CREATE INDEX "properties_tenant_id_lifecycle_status_idx" ON "properties"("tenant_id", "lifecycle_status");

-- CreateIndex
CREATE INDEX "properties_tenant_id_portfolio_id_idx" ON "properties"("tenant_id", "portfolio_id");

-- CreateIndex
CREATE INDEX "property_portfolios_tenant_id_parent_portfolio_id_idx" ON "property_portfolios"("tenant_id", "parent_portfolio_id");

-- AddForeignKey
ALTER TABLE "property_portfolios" ADD CONSTRAINT "property_portfolios_parent_portfolio_id_fkey" FOREIGN KEY ("parent_portfolio_id") REFERENCES "property_portfolios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_type_definitions" ADD CONSTRAINT "property_type_definitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_structure_nodes" ADD CONSTRAINT "property_structure_nodes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_structure_nodes" ADD CONSTRAINT "property_structure_nodes_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_structure_nodes" ADD CONSTRAINT "property_structure_nodes_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "property_structure_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_spaces" ADD CONSTRAINT "property_spaces_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_spaces" ADD CONSTRAINT "property_spaces_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_spaces" ADD CONSTRAINT "property_spaces_structure_node_id_fkey" FOREIGN KEY ("structure_node_id") REFERENCES "property_structure_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_ownership_history" ADD CONSTRAINT "property_ownership_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_ownership_history" ADD CONSTRAINT "property_ownership_history_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_templates" ADD CONSTRAINT "property_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_onboarding_drafts" ADD CONSTRAINT "property_onboarding_drafts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_import_jobs" ADD CONSTRAINT "property_import_jobs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ==========================================
-- PROMPT 06: SAFE DATA BACKFILL, RLS POLICIES & INTEGRITY TRIGGERS
-- ==========================================

-- Backfill primary_type_code for existing seeded properties without changing behaviour
UPDATE "properties"
SET "primary_type_code" = CASE "category"::text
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
WHERE "primary_type_code" IS NULL;

-- 1. Strict tenant-isolated tables
DO $$
DECLARE
  tbl text;
  tenant_tables text[] := ARRAY[
    'property_structure_nodes',
    'property_spaces',
    'property_ownership_history',
    'property_onboarding_drafts',
    'property_import_jobs'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
      ) WITH CHECK (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
      )',
      tbl
    );
  END LOOP;
END $$;

-- 2. Mixed global + tenant-extensible tables (types & templates)
DO $$
DECLARE
  tbl text;
  mixed_tables text[] := ARRAY[
    'property_type_definitions',
    'property_templates'
  ];
BEGIN
  FOREACH tbl IN ARRAY mixed_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY mixed_cat_select_policy ON %I FOR SELECT USING (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR tenant_id IS NULL
        OR tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
      )',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY mixed_cat_insert_policy ON %I FOR INSERT WITH CHECK (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR (tenant_id IS NOT NULL AND tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))
      )',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY mixed_cat_update_policy ON %I FOR UPDATE USING (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR (tenant_id IS NOT NULL AND tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))
      ) WITH CHECK (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR (tenant_id IS NOT NULL AND tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))
      )',
      tbl
    );
    EXECUTE format(
      'CREATE POLICY mixed_cat_delete_policy ON %I FOR DELETE USING (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR (tenant_id IS NOT NULL AND tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))
      )',
      tbl
    );
  END LOOP;
END $$;

-- 3. Cross-tenant & circular-hierarchy trigger on property_structure_nodes
CREATE OR REPLACE FUNCTION "f360_check_structure_node_integrity"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  has_cycle boolean := false;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "properties" p
    WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on property_structure_nodes (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."parent_id" IS NOT NULL THEN
    IF NEW."parent_id" = NEW."id" THEN
      RAISE EXCEPTION 'Circular property hierarchy rejected: node cannot be its own parent (id=%)', NEW."id" USING ERRCODE = '23503';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM "property_structure_nodes" parent_node
      WHERE parent_node."id" = NEW."parent_id"
        AND parent_node."tenant_id" = NEW."tenant_id"
        AND parent_node."property_id" = NEW."property_id"
    ) THEN
      RAISE EXCEPTION 'Cross-tenant or cross-property parent node reference blocked (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
    END IF;

    IF TG_OP = 'UPDATE' THEN
      WITH RECURSIVE anc AS (
        SELECT "id", "parent_id", 1 AS lvl
        FROM "property_structure_nodes"
        WHERE "id" = NEW."parent_id"
        UNION ALL
        SELECT n."id", n."parent_id", anc.lvl + 1
        FROM "property_structure_nodes" n
        JOIN anc ON n."id" = anc."parent_id"
        WHERE anc.lvl < 50
      )
      SELECT EXISTS(SELECT 1 FROM anc WHERE anc."id" = NEW."id") INTO has_cycle;

      IF has_cycle THEN
        RAISE EXCEPTION 'Circular property hierarchy rejected on move (id=%)', NEW."id" USING ERRCODE = '23503';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_structure_node_integrity"
  BEFORE INSERT OR UPDATE ON "property_structure_nodes"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_structure_node_integrity"();

-- 4. Cross-tenant & cross-property FK integrity trigger on property_spaces
CREATE OR REPLACE FUNCTION "f360_check_property_space_integrity"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "properties" p
    WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on property_spaces (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."structure_node_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "property_structure_nodes" sn
    WHERE sn."id" = NEW."structure_node_id"
      AND sn."tenant_id" = NEW."tenant_id"
      AND sn."property_id" = NEW."property_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant or cross-property structure node blocked on property_spaces (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."floor_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "floors" f WHERE f."id" = NEW."floor_id" AND f."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant floor reference blocked on property_spaces (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."unit_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "units" u WHERE u."id" = NEW."unit_id" AND u."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant unit reference blocked on property_spaces (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_property_space_integrity"
  BEFORE INSERT OR UPDATE ON "property_spaces"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_property_space_integrity"();

-- 5. Cross-tenant FK integrity trigger on property_ownership_history
CREATE OR REPLACE FUNCTION "f360_check_property_ownership_integrity"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "properties" p WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on property_ownership_history (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."client_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "clients" c WHERE c."id" = NEW."client_id" AND c."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant client reference blocked on property_ownership_history (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_property_ownership_integrity"
  BEFORE INSERT OR UPDATE ON "property_ownership_history"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_property_ownership_integrity"();
