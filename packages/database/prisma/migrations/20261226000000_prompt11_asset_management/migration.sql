-- PROMPT 11: Complete asset management

DO $$ BEGIN
  ALTER TYPE "AssetCondition" ADD VALUE IF NOT EXISTS 'NEW';
EXCEPTION WHEN undefined_object THEN
  CREATE TYPE "AssetCondition" AS ENUM ('NEW','EXCELLENT','GOOD','FAIR','POOR','CRITICAL','UNUSABLE','RETIRED');
END $$;
DO $$ BEGIN ALTER TYPE "AssetCondition" ADD VALUE IF NOT EXISTS 'CRITICAL'; EXCEPTION WHEN undefined_object THEN NULL; END $$;
DO $$ BEGIN ALTER TYPE "AssetCondition" ADD VALUE IF NOT EXISTS 'UNUSABLE'; EXCEPTION WHEN undefined_object THEN NULL; END $$;

DO $$ BEGIN CREATE TYPE "AssetCriticality" AS ENUM ('LOW','MEDIUM','HIGH','CRITICAL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetLifecycleStatus" AS ENUM ('REQUESTED','ORDERED','RECEIVED','UNDER_INSPECTION','REGISTERED','INSTALLED','COMMISSIONED','IN_SERVICE','UNDER_MAINTENANCE','UNDER_REPAIR','TEMPORARILY_OUT_OF_SERVICE','UNDER_CALIBRATION','TRANSFER_PENDING','RETIRED','DISPOSED','SOLD','LOST','STOLEN','ARCHIVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetOwnershipType" AS ENUM ('ORGANISATION','CLIENT','VENDOR','EMPLOYEE','OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetCustodianType" AS ENUM ('USER','DEPARTMENT','TEAM','VENDOR','PROPERTY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetMovementType" AS ENUM ('INTERNAL_TRANSFER','PROPERTY_TRANSFER','LOCATION_CHANGE','TEMPORARY_LOAN','LOAN_RETURN','STORE_ISSUE','STORE_RECEIPT','OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetMovementStatus" AS ENUM ('DRAFT','REQUESTED','PENDING_APPROVAL','APPROVED','IN_TRANSIT','RECEIVED','REJECTED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetWarrantyStatus" AS ENUM ('PENDING','ACTIVE','EXPIRING_SOON','EXPIRED','CLAIM_SUBMITTED','CLAIM_APPROVED','CLAIM_REJECTED','CLOSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "WarrantyClaimStatus" AS ENUM ('SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','CLOSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetAMCStatus" AS ENUM ('DRAFT','ACTIVE','EXPIRING_SOON','EXPIRED','RENEWED','TERMINATED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetAMCType" AS ENUM ('COMPREHENSIVE','NON_COMPREHENSIVE','PREVENTIVE','BREAKDOWN_SUPPORT','VENDOR_SERVICE','EQUIPMENT_SUPPORT','OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetServiceVisitStatus" AS ENUM ('SCHEDULED','COMPLETED','MISSED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CalibrationStatus" AS ENUM ('NOT_REQUIRED','DUE','SCHEDULED','IN_PROGRESS','PASSED','FAILED','OVERDUE','OUT_OF_SERVICE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CalibrationResult" AS ENUM ('PASSED','FAILED','INCONCLUSIVE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "DepreciationMethod" AS ENUM ('STRAIGHT_LINE','WRITTEN_DOWN_VALUE','UNITS_OF_PRODUCTION','OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetAuditStatus" AS ENUM ('DRAFT','ACTIVE','COMPLETED','APPROVED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetAuditItemResult" AS ENUM ('PENDING','VERIFIED','NOT_FOUND','LOCATION_MISMATCH','CUSTODIAN_MISMATCH','CONDITION_MISMATCH','IDENTIFIER_MISMATCH','DUPLICATE_RECORD','DAMAGED','RETIRED_BUT_REGISTERED','OTHER_EXCEPTION'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetDisposalStatus" AS ENUM ('DRAFT','PENDING_APPROVAL','APPROVED','REJECTED','IN_PROGRESS','DISPOSED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetDisposalMethod" AS ENUM ('SALE','RECYCLE','SCRAP','DONATION','RETURN_TO_VENDOR','DESTRUCTION','OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AssetDisposalReason" AS ENUM ('END_OF_LIFE','BEYOND_ECONOMICAL_REPAIR','OBSOLETE','DAMAGED','LOST','STOLEN','REPLACED','SOLD','DONATED','RECYCLED','OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ReplacementProposalStatus" AS ENUM ('PROPOSED','UNDER_REVIEW','APPROVED','REJECTED','IMPLEMENTED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "asset_code" VARCHAR(40);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "subcategory" VARCHAR(60);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "asset_type" VARCHAR(40);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "classification" VARCHAR(40);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "category_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "criticality" "AssetCriticality";
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "lifecycle_status" "AssetLifecycleStatus" NOT NULL DEFAULT 'REGISTERED';
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "operational_status" VARCHAR(30);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "manufacturer" VARCHAR(120);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "brand" VARCHAR(120);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "model" VARCHAR(120);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "model_number" VARCHAR(80);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "country_of_origin" VARCHAR(60);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "manufacturing_date" TIMESTAMP(3);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "acquisition_date" TIMESTAMP(3);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "acquisition_method" VARCHAR(30);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "purchase_ref" VARCHAR(80);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "po_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "grn_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "vendor_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "acquisition_cost_inr" DECIMAL(14,2);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "currency" VARCHAR(8);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "tax_ref" VARCHAR(80);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "invoice_ref" VARCHAR(80);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "building_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "floor_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "unit_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "department_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "custodian_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "custodian_type" VARCHAR(20);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "asset_manager_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "commissioning_date" TIMESTAMP(3);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "useful_life_months" INTEGER;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "capitalized_at" TIMESTAMP(3);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "residual_value_inr" DECIMAL(14,2);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "depreciation_method" VARCHAR(30);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "cost_center" VARCHAR(80);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "ledger_ref" VARCHAR(80);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "parent_asset_id" UUID;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "is_serialized" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "condition_updated_at" TIMESTAMP(3);
ALTER TABLE "assets" ADD COLUMN IF NOT EXISTS "notes" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "assets_tenant_id_asset_code_key" ON "assets"("tenant_id","asset_code");
CREATE INDEX IF NOT EXISTS "assets_tenant_id_lifecycle_status_idx" ON "assets"("tenant_id","lifecycle_status");
CREATE INDEX IF NOT EXISTS "assets_tenant_id_criticality_idx" ON "assets"("tenant_id","criticality");

CREATE TABLE IF NOT EXISTS "asset_categories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(120) NOT NULL, "description" TEXT, "parent_id" UUID,
  "applicable_property_types" JSONB, "depreciation_eligible" BOOLEAN NOT NULL DEFAULT false,
  "maintenance_applicable" BOOLEAN NOT NULL DEFAULT true,
  "calibration_applicable" BOOLEAN NOT NULL DEFAULT false, "warranty_applicable" BOOLEAN NOT NULL DEFAULT true,
  "default_criticality" "AssetCriticality", "default_inspection_profile" VARCHAR(60),
  "is_active" BOOLEAN NOT NULL DEFAULT true, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "asset_categories_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "asset_categories_tenant_id_code_key" UNIQUE ("tenant_id","code"),
  CONSTRAINT "asset_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "asset_categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "asset_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
DO $$ BEGIN
  ALTER TABLE "assets" ADD CONSTRAINT "assets_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "asset_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "asset_identifiers" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "kind" VARCHAR(20) NOT NULL, "value" VARCHAR(120) NOT NULL, "reader_ref" VARCHAR(120),
 "is_active" BOOLEAN NOT NULL DEFAULT true, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"), UNIQUE ("tenant_id","kind","value"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_ownerships" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "owner_type" "AssetOwnershipType" NOT NULL, "owner_ref" VARCHAR(120), "owner_name" VARCHAR(160),
 "start_at" TIMESTAMP(3) NOT NULL, "end_at" TIMESTAMP(3), "document_ref" VARCHAR(160),
 "created_by_id" UUID, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_custodies" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "custodian_type" "AssetCustodianType" NOT NULL, "custodian_id" UUID NOT NULL, "custodian_name" VARCHAR(160),
 "start_at" TIMESTAMP(3) NOT NULL, "end_at" TIMESTAMP(3), "handover_by_id" UUID, "handover_at" TIMESTAMP(3),
 "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', "notes" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_movements" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "movement_type" "AssetMovementType" NOT NULL, "status" "AssetMovementStatus" NOT NULL DEFAULT 'REQUESTED',
 "from_location_json" JSONB, "to_location_json" JSONB NOT NULL, "batch_id" UUID,
 "reason" TEXT, "requested_by_id" UUID, "approved_by_id" UUID, "responsible_id" UUID,
 "planned_at" TIMESTAMP(3), "actual_at" TIMESTAMP(3), "received_by_id" UUID, "received_at" TIMESTAMP(3),
 "rejection_reason" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_lifecycle_events" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "from_status" "AssetLifecycleStatus", "to_status" "AssetLifecycleStatus" NOT NULL, "actor_id" UUID,
 "reason" TEXT, "reference" VARCHAR(160), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_condition_assessments" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "condition" "AssetCondition" NOT NULL, "observations" TEXT, "assessed_by_id" UUID,
 "assessed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "evidence_keys" JSONB,
 "recommended_action" TEXT, "follow_up_at" TIMESTAMP(3), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_warranties" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "provider" VARCHAR(160), "warranty_type" VARCHAR(60), "start_at" TIMESTAMP(3), "end_at" TIMESTAMP(3),
 "coverage" TEXT, "exclusions" TEXT, "document_ref" VARCHAR(160), "claim_procedure" TEXT,
 "provider_contact" VARCHAR(160), "status" "AssetWarrantyStatus" NOT NULL DEFAULT 'PENDING',
 "reminder_days" INTEGER[] NOT NULL DEFAULT ARRAY[90,60,30,7], "last_reminder_at" TIMESTAMP(3),
 "created_by_id" UUID, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_warranty_claims" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "warranty_id" UUID, "claim_ref" VARCHAR(80), "issue" TEXT NOT NULL, "work_order_id" UUID,
 "evidence_keys" JSONB, "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "provider_response" TEXT, "status" "WarrantyClaimStatus" NOT NULL DEFAULT 'SUBMITTED',
 "decision" VARCHAR(40), "outcome" TEXT, "decided_at" TIMESTAMP(3), "decided_by_id" UUID,
 "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("warranty_id") REFERENCES "asset_warranties"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_amcs" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "name" VARCHAR(160) NOT NULL,
 "contract_ref" VARCHAR(80), "amc_type" "AssetAMCType", "vendor_id" UUID, "service_contract_id" UUID,
 "property_id" UUID, "asset_ids" JSONB, "start_at" TIMESTAMP(3) NOT NULL, "end_at" TIMESTAMP(3) NOT NULL,
 "amount_inr" DECIMAL(14,2), "service_frequency" VARCHAR(40), "scope" TEXT, "exclusions" TEXT,
 "response_target" VARCHAR(80), "resolution_target" VARCHAR(80), "agreement_ref" VARCHAR(160),
 "responsible_id" UUID, "status" "AssetAMCStatus" NOT NULL DEFAULT 'DRAFT', "renewal_of_id" UUID,
 "created_by_id" UUID, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_service_visits" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "amc_id" UUID NOT NULL,
 "asset_id" UUID, "work_order_id" UUID, "inspection_id" UUID, "scheduled_at" TIMESTAMP(3),
 "completed_at" TIMESTAMP(3), "status" "AssetServiceVisitStatus" NOT NULL DEFAULT 'SCHEDULED',
 "notes" TEXT, "created_by_id" UUID, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("amc_id") REFERENCES "asset_amcs"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_calibrations" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "calibration_type" VARCHAR(60), "interval_days" INTEGER, "last_calibrated_at" TIMESTAMP(3),
 "next_due_at" TIMESTAMP(3), "provider" VARCHAR(160), "certificate_ref" VARCHAR(160),
 "measurement_tolerance" VARCHAR(60), "standard_ref" VARCHAR(160), "responsible_id" UUID,
 "status" "CalibrationStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
 "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "calibration_records" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "calibration_id" UUID, "performed_at" TIMESTAMP(3) NOT NULL, "provider" VARCHAR(160),
 "result" "CalibrationResult" NOT NULL, "certificate_key" VARCHAR(200), "measurement" VARCHAR(120),
 "tolerance" VARCHAR(60), "next_due_at" TIMESTAMP(3), "performed_by_id" UUID, "notes" TEXT,
 "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("calibration_id") REFERENCES "asset_calibrations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_insurances" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "provider" VARCHAR(160), "policy_ref" VARCHAR(120), "coverage_type" VARCHAR(60),
 "start_at" TIMESTAMP(3), "end_at" TIMESTAMP(3), "insured_value_inr" DECIMAL(14,2), "premium_inr" DECIMAL(14,2),
 "exclusions" TEXT, "document_ref" VARCHAR(160), "claim_ref" VARCHAR(120), "claim_status" VARCHAR(40),
 "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_depreciations" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "method" "DepreciationMethod" NOT NULL, "capitalized_cost_inr" DECIMAL(14,2) NOT NULL,
 "residual_value_inr" DECIMAL(14,2) NOT NULL DEFAULT 0, "useful_life_months" INTEGER NOT NULL,
 "start_at" TIMESTAMP(3) NOT NULL, "accumulated_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
 "book_value_inr" DECIMAL(14,2) NOT NULL, "rate_percent" DECIMAL(6,3),
 "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', "policy_version" VARCHAR(40),
 "approved_by_id" UUID, "created_by_id" UUID,
 "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_depreciation_entries" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "depreciation_id" UUID NOT NULL,
 "asset_id" UUID NOT NULL, "period" VARCHAR(20) NOT NULL, "opening_inr" DECIMAL(14,2) NOT NULL,
 "depreciation_inr" DECIMAL(14,2) NOT NULL, "accumulated_inr" DECIMAL(14,2) NOT NULL,
 "closing_inr" DECIMAL(14,2) NOT NULL, "method" "DepreciationMethod" NOT NULL,
 "calculation_note" TEXT, "created_by_id" UUID, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"), UNIQUE ("depreciation_id","period"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("depreciation_id") REFERENCES "asset_depreciations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_audits" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "audit_number" VARCHAR(40) NOT NULL,
 "name" VARCHAR(160) NOT NULL, "property_id" UUID, "department_id" UUID, "scope" VARCHAR(120),
 "method" VARCHAR(60), "auditor_ids" JSONB, "starts_at" TIMESTAMP(3), "ends_at" TIMESTAMP(3),
 "status" "AssetAuditStatus" NOT NULL DEFAULT 'DRAFT', "created_by_id" UUID, "approved_by_id" UUID,
 "approved_at" TIMESTAMP(3), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("id"), UNIQUE ("tenant_id","audit_number"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_audit_items" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "audit_id" UUID NOT NULL,
 "asset_id" UUID NOT NULL, "expected_location_json" JSONB, "expected_custodian_id" UUID,
 "result" "AssetAuditItemResult" NOT NULL DEFAULT 'PENDING', "findings" TEXT, "evidence_keys" JSONB,
 "verified_by_id" UUID, "verified_at" TIMESTAMP(3), "resolved_at" TIMESTAMP(3), "resolution" TEXT,
 "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"), UNIQUE ("audit_id","asset_id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("audit_id") REFERENCES "asset_audits"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_disposals" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "reason" "AssetDisposalReason" NOT NULL, "method" "AssetDisposalMethod", "status" "AssetDisposalStatus" NOT NULL DEFAULT 'DRAFT',
 "condition_at_request" "AssetCondition", "recommendation" TEXT, "inspection_ref" VARCHAR(160),
 "book_value_inr" DECIMAL(14,2), "estimated_value_inr" DECIMAL(14,2), "actual_value_inr" DECIMAL(14,2),
 "evidence_keys" JSONB, "finance_ref" VARCHAR(160), "requested_by_id" UUID, "approved_by_id" UUID,
 "approved_at" TIMESTAMP(3), "disposed_at" TIMESTAMP(3),
 "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "asset_replacement_proposals" (
 "id" UUID NOT NULL DEFAULT gen_random_uuid(), "tenant_id" UUID NOT NULL, "asset_id" UUID NOT NULL,
 "reason" TEXT, "proposed_date" TIMESTAMP(3), "condition" "AssetCondition",
 "maintenance_cost_ref" JSONB, "estimated_cost_inr" DECIMAL(14,2), "criticality" "AssetCriticality",
 "operational_impact" TEXT, "proposed_asset_id" UUID, "budget_ref" VARCHAR(120),
 "status" "ReplacementProposalStatus" NOT NULL DEFAULT 'PROPOSED', "decided_by_id" UUID,
 "decided_at" TIMESTAMP(3), "created_by_id" UUID, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("id"),
 FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "asset_categories_tenant_id_is_active_idx" ON "asset_categories"("tenant_id","is_active");
CREATE INDEX IF NOT EXISTS "asset_identifiers_tenant_id_asset_id_idx" ON "asset_identifiers"("tenant_id","asset_id");
CREATE INDEX IF NOT EXISTS "asset_ownerships_tenant_id_asset_id_idx" ON "asset_ownerships"("tenant_id","asset_id");
CREATE INDEX IF NOT EXISTS "asset_custodies_tenant_id_asset_id_status_idx" ON "asset_custodies"("tenant_id","asset_id","status");
CREATE INDEX IF NOT EXISTS "asset_movements_tenant_id_asset_id_status_idx" ON "asset_movements"("tenant_id","asset_id","status");
CREATE INDEX IF NOT EXISTS "asset_lifecycle_events_tenant_id_asset_id_created_at_idx" ON "asset_lifecycle_events"("tenant_id","asset_id","created_at");
CREATE INDEX IF NOT EXISTS "asset_warranties_tenant_id_asset_id_status_idx" ON "asset_warranties"("tenant_id","asset_id","status");
CREATE INDEX IF NOT EXISTS "asset_calibrations_tenant_id_asset_id_status_idx" ON "asset_calibrations"("tenant_id","asset_id","status");
CREATE INDEX IF NOT EXISTS "asset_audits_tenant_id_status_idx" ON "asset_audits"("tenant_id","status");
CREATE INDEX IF NOT EXISTS "asset_disposals_tenant_id_asset_id_status_idx" ON "asset_disposals"("tenant_id","asset_id","status");

-- Tenant isolation for every Phase 11 asset table
DO $$
DECLARE
  tbl text;
  asset_tables text[] := ARRAY[
    'asset_categories',
    'asset_identifiers',
    'asset_ownerships',
    'asset_custodies',
    'asset_movements',
    'asset_lifecycle_events',
    'asset_condition_assessments',
    'asset_warranties',
    'asset_warranty_claims',
    'asset_amcs',
    'asset_service_visits',
    'asset_calibrations',
    'calibration_records',
    'asset_insurances',
    'asset_depreciations',
    'asset_depreciation_entries',
    'asset_audits',
    'asset_audit_items',
    'asset_disposals',
    'asset_replacement_proposals'
  ];
BEGIN
  FOREACH tbl IN ARRAY asset_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'DROP POLICY IF EXISTS tenant_isolation_policy ON %I',
      tbl
    );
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
