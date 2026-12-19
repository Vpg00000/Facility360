-- CreateEnum (idempotent guards for missing schema enums)
DO $$ BEGIN CREATE TYPE "ChecklistItemType" AS ENUM ('YES_NO', 'PASS_FAIL', 'NUMERIC_READING', 'TEXT_INPUT', 'SELECTION', 'DATE', 'PHOTO_EVIDENCE', 'DOCUMENT_ATTACHMENT', 'MEASUREMENT', 'OBSERVATION', 'REQUIRED_ACKNOWLEDGEMENT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "MaintenanceImpact" AS ENUM ('UNIT', 'FLOOR', 'BUILDING', 'PROPERTY', 'PORTFOLIO'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "MaintenancePriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT', 'CRITICAL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "MaintenanceSeverity" AS ENUM ('MINOR', 'MODERATE', 'MAJOR', 'CRITICAL'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "MaintenanceUrgency" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'IMMEDIATE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "MaintenanceVerificationStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'REWORK_REQUIRED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "PaymentStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'PAID', 'REFUNDED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- CreateEnum (idempotent guard for MaintenanceCategory)
DO $$ BEGIN
  CREATE TYPE "MaintenanceCategory" AS ENUM (
    'PLUMBING', 'ELECTRICAL', 'HVAC', 'CIVIL', 'MECHANICAL', 'FIRE_SAFETY',
    'LIFT_ELEVATOR', 'GENERATOR', 'PUMP', 'UTILITY', 'BUILDING_AUTOMATION',
    'FIRE_SYSTEM', 'ACCESS_CONTROL', 'KITCHEN_EQUIPMENT', 'MEDICAL_EQUIPMENT',
    'PRODUCTION_EQUIPMENT', 'MATERIAL_HANDLING', 'CONVEYOR', 'DOOR_GATE',
    'ROOFING', 'PAINTING', 'WATERPROOFING', 'PEST_CONTROL', 'LANDSCAPING',
    'CLEANING', 'WASTE_MANAGEMENT', 'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- CreateEnum
CREATE TYPE "InspectionResult" AS ENUM ('PASS', 'PASS_WITH_OBSERVATION', 'FAIL', 'NOT_APPLICABLE', 'PENDING');

-- CreateEnum
CREATE TYPE "MeterType" AS ENUM ('RUNNING_HOURS', 'OPERATING_CYCLES', 'KILOMETRES', 'PRODUCTION_UNITS', 'CONSUMPTION_READING', 'OTHER');

-- CreateEnum
CREATE TYPE "MeterReadingSource" AS ENUM ('MANUAL', 'SMART_METER_IOT', 'SCADA', 'BMS', 'AUTOMATED_SENSOR');

-- CreateEnum
CREATE TYPE "MaterialRequestStatus" AS ENUM ('REQUESTED', 'APPROVED', 'RESERVED', 'ISSUED', 'PARTIALLY_ISSUED', 'RETURNED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SafetyPermitType" AS ENUM ('ELECTRICAL', 'WORK_AT_HEIGHT', 'CONFINED_SPACE', 'HOT_WORK', 'HEAVY_EQUIPMENT', 'RESTRICTED_AREA', 'HAZARDOUS_MATERIAL', 'LOCKOUT_TAGOUT', 'EXCAVATION', 'OTHER');

-- CreateEnum
CREATE TYPE "SafetyPermitStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'ACTIVE', 'EXPIRED', 'CLOSED', 'REJECTED');

-- CreateEnum
CREATE TYPE "FailureCategory" AS ENUM ('MECHANICAL', 'ELECTRICAL', 'INSTRUMENTATION', 'CIVIL_STRUCTURAL', 'PROCESS', 'HUMAN_ERROR', 'ENVIRONMENTAL', 'DESIGN_DEFECT', 'MAINTENANCE_ERROR', 'OPERATIONAL_ERROR', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "FailureAnalysisStatus" AS ENUM ('NOT_ASSESSED', 'UNDER_REVIEW', 'CONFIRMED', 'INCONCLUSIVE');

-- CreateEnum
CREATE TYPE "DowntimeCategory" AS ENUM ('PLANNED', 'UNPLANNED', 'PARTIAL', 'TOTAL');

-- CreateEnum
CREATE TYPE "MaintenanceTeamType" AS ENUM ('ELECTRICAL', 'PLUMBING', 'HVAC', 'CIVIL', 'MECHANICAL', 'LIFT', 'UTILITY', 'MULTI_SKILLED', 'VENDOR', 'FIRE_SAFETY', 'BUILDING_AUTOMATION', 'GENERAL');

-- CreateEnum
CREATE TYPE "TechnicianSkillLevel" AS ENUM ('APPRENTICE', 'TECHNICIAN', 'SENIOR_TECHNICIAN', 'SPECIALIST', 'ENGINEER');

-- CreateEnum
CREATE TYPE "DispatchStatus" AS ENUM ('PENDING', 'ASSIGNED', 'ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'ON_SITE', 'COMPLETED', 'REASSIGNED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WorkPermitStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'ACTIVE', 'EXPIRED', 'CLOSED', 'REJECTED');

-- CreateTable
CREATE TABLE "maintenance_plans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "site_id" UUID,
    "building_id" UUID,
    "asset_id" UUID,
    "asset_category" VARCHAR(40),
    "name" VARCHAR(160) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "category" "MaintenanceCategory" NOT NULL,
    "job_plan_id" UUID,
    "checklist_template_id" UUID,
    "assigned_team_id" UUID,
    "responsible_supervisor_id" UUID,
    "priority" "MaintenancePriority" NOT NULL DEFAULT 'NORMAL',
    "frequency" "PmFrequency" NOT NULL,
    "custom_interval_days" INTEGER,
    "specific_weekdays" INTEGER[],
    "specific_days_of_month" INTEGER[],
    "specific_dates" TIMESTAMP(3)[],
    "meter_based_config_json" JSONB,
    "condition_based_config_json" JSONB,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "estimated_duration_minutes" INTEGER,
    "maintenance_window_start" TEXT,
    "maintenance_window_end" TEXT,
    "applicable_sla_policy_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "previous_version_id" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "maintenance_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_occurrences" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "asset_id" UUID,
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "due_at" TIMESTAMP(3) NOT NULL,
    "window_start_at" TIMESTAMP(3),
    "window_end_at" TIMESTAMP(3),
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "generated_work_order_id" UUID,
    "generation_attempted_at" TIMESTAMP(3),
    "generation_error" TEXT,
    "plan_version" INTEGER NOT NULL,
    "plan_snapshot_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_job_plans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "category" "MaintenanceCategory" NOT NULL,
    "applicable_asset_types" TEXT[],
    "expected_duration_minutes" INTEGER NOT NULL,
    "required_skills" TEXT[],
    "task_sequence_json" JSONB NOT NULL,
    "checklist_template_json" JSONB,
    "material_requirements_json" JSONB,
    "safety_requirements_json" JSONB,
    "required_tools_json" JSONB,
    "required_approval" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "previous_version_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "maintenance_job_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_checklist_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "category" "MaintenanceCategory" NOT NULL,
    "items_json" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "previous_version_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "maintenance_checklist_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_order_checklists" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "template_id" UUID,
    "template_version" INTEGER,
    "items_json" JSONB NOT NULL,
    "completed_items_count" INTEGER NOT NULL DEFAULT 0,
    "total_items_count" INTEGER NOT NULL DEFAULT 0,
    "all_required_completed" BOOLEAN NOT NULL DEFAULT false,
    "submitted_by_id" UUID,
    "submitted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_order_checklists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_inspections" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "asset_id" UUID,
    "work_order_id" UUID,
    "template_id" UUID,
    "inspector_id" UUID NOT NULL,
    "inspectionType" VARCHAR(60) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED',
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "overall_result" "InspectionResult",
    "findings_json" JSONB,
    "corrective_work_order_id" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "maintenance_inspections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inspection_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "category" "MaintenanceCategory" NOT NULL,
    "items_json" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "previous_version_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "inspection_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_meters" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "asset_id" UUID,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "meterType" "MeterType" NOT NULL,
    "unit_of_measurement" VARCHAR(20) NOT NULL,
    "current_reading" DECIMAL(18,4),
    "previous_reading" DECIMAL(18,4),
    "last_reading_at" TIMESTAMP(3),
    "last_reading_source" "MeterReadingSource",
    "threshold_warning" DECIMAL(18,4),
    "threshold_critical" DECIMAL(18,4),
    "last_service_reading" DECIMAL(18,4),
    "next_service_threshold" DECIMAL(18,4),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "maintenance_meters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_plan_meter_configs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "meter_id" UUID NOT NULL,
    "interval_value" DECIMAL(18,4) NOT NULL,
    "threshold_warning" DECIMAL(18,4),
    "threshold_critical" DECIMAL(18,4),
    "last_service_reading" DECIMAL(18,4),
    "next_service_threshold" DECIMAL(18,4),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_plan_meter_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meter_readings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "meter_id" UUID NOT NULL,
    "reading_value" DECIMAL(18,4) NOT NULL,
    "reading_at" TIMESTAMP(3) NOT NULL,
    "source" "MeterReadingSource" NOT NULL DEFAULT 'MANUAL',
    "submitted_by_id" UUID,
    "verified_by_id" UUID,
    "verified_at" TIMESTAMP(3),
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meter_readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_order_materials" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "item_id" UUID,
    "item_name" VARCHAR(160) NOT NULL,
    "item_code" VARCHAR(60),
    "category" VARCHAR(40) NOT NULL,
    "quantity_required" DECIMAL(12,4) NOT NULL,
    "quantity_approved" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "quantity_issued" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "quantity_consumed" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "quantity_returned" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "unit_of_measurement" VARCHAR(20) NOT NULL,
    "unit_cost_inr" DECIMAL(12,2),
    "total_cost_inr" DECIMAL(12,2),
    "store_id" UUID,
    "status" "MaterialRequestStatus" NOT NULL DEFAULT 'REQUESTED',
    "requested_by_id" UUID,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "issued_by_id" UUID,
    "issued_at" TIMESTAMP(3),
    "received_by_id" UUID,
    "received_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_order_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_order_labour" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "technician_id" UUID NOT NULL,
    "role" VARCHAR(40) NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3),
    "duration_minutes" INTEGER,
    "regular_hours" DECIMAL(6,2),
    "overtime_hours" DECIMAL(6,2),
    "labour_category" VARCHAR(40),
    "cost_rate_inr_per_hour" DECIMAL(12,2),
    "total_cost_inr" DECIMAL(12,2),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_order_labour_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "safety_permits" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "permitType" "SafetyPermitType" NOT NULL,
    "permit_number" VARCHAR(40) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "required_qualifications" TEXT[],
    "safety_checklist_json" JSONB,
    "ppe_requirements_json" JSONB,
    "isolation_requirements" TEXT,
    "lockout_tagout_ref" VARCHAR(80),
    "status" "WorkPermitStatus" NOT NULL DEFAULT 'DRAFT',
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "valid_from" TIMESTAMP(3),
    "valid_to" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "closed_by_id" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "safety_permits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_teams" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "type" "MaintenanceTeamType" NOT NULL,
    "description" TEXT,
    "supervisor_id" UUID,
    "members_json" JSONB,
    "shift_schedule_json" JSONB,
    "skill_tags" TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "maintenance_teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_order_dispatches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "team_id" UUID,
    "technician_id" UUID NOT NULL,
    "assigned_by_id" UUID NOT NULL,
    "status" "DispatchStatus" NOT NULL DEFAULT 'PENDING',
    "assigned_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "declined_at" TIMESTAMP(3),
    "decline_reason" TEXT,
    "started_at" TIMESTAMP(3),
    "arrived_on_site_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "reassigned_from_id" UUID,
    "reassigned_at" TIMESTAMP(3),
    "reassigned_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_order_dispatches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "technician_profiles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "employee_id" UUID,
    "tradeDiscipline" VARCHAR(60) NOT NULL,
    "skillLevel" "TechnicianSkillLevel" NOT NULL DEFAULT 'TECHNICIAN',
    "skill_tags" TEXT[],
    "certifications_json" JSONB,
    "assigned_team_id" UUID,
    "assigned_properties_json" JSONB,
    "shift_availability_json" JSONB,
    "max_concurrent_work_orders" INTEGER NOT NULL DEFAULT 5,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "technician_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_breakdowns" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "detected_at" TIMESTAMP(3) NOT NULL,
    "detected_by_id" UUID,
    "reported_by_id" UUID,
    "category" "FailureCategory" NOT NULL,
    "symptoms" TEXT NOT NULL,
    "operational_impact" TEXT,
    "downtime_start_at" TIMESTAMP(3) NOT NULL,
    "downtime_end_at" TIMESTAMP(3),
    "affected_service" TEXT,
    "resolution_work_order_id" UUID,
    "resolution_reference" VARCHAR(80),
    "total_downtime_minutes" INTEGER,
    "is_recurring" BOOLEAN NOT NULL DEFAULT false,
    "recurrence_window_days" INTEGER,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "maintenance_breakdowns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "failure_analyses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "breakdown_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "category" "FailureCategory" NOT NULL,
    "failure_code" VARCHAR(40),
    "symptom" TEXT NOT NULL,
    "identified_cause" TEXT,
    "contributing_factors_json" JSONB,
    "corrective_action" TEXT,
    "preventive_action" TEXT,
    "follow_up_required" BOOLEAN NOT NULL DEFAULT false,
    "follow_up_date" TIMESTAMP(3),
    "status" "FailureAnalysisStatus" NOT NULL DEFAULT 'NOT_ASSESSED',
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMP(3),
    "analysis_date" TIMESTAMP(3) NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "failure_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "downtime_records" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "breakdown_id" UUID,
    "category" "DowntimeCategory" NOT NULL,
    "start_at" TIMESTAMP(3) NOT NULL,
    "end_at" TIMESTAMP(3),
    "duration_minutes" INTEGER,
    "affected_units" INTEGER,
    "affected_spaces" INTEGER,
    "service_disruption" TEXT,
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "downtime_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_cost_references" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "labour_cost_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "material_cost_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "vendor_cost_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_cost_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "budget_reference" VARCHAR(80),
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_cost_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_verifications" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "verifier_id" UUID NOT NULL,
    "status" "MaintenanceVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "checklist_completed" BOOLEAN NOT NULL DEFAULT false,
    "measurements_verified" BOOLEAN NOT NULL DEFAULT false,
    "evidence_reviewed" BOOLEAN NOT NULL DEFAULT false,
    "safety_compliance" BOOLEAN NOT NULL DEFAULT false,
    "rejected_reason" TEXT,
    "rework_required" BOOLEAN NOT NULL DEFAULT false,
    "rework_details" TEXT,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_plans_previous_version_id_key" ON "maintenance_plans"("previous_version_id");

-- CreateIndex
CREATE INDEX "maintenance_plans_tenant_id_property_id_is_active_idx" ON "maintenance_plans"("tenant_id", "property_id", "is_active");

-- CreateIndex
CREATE INDEX "maintenance_plans_tenant_id_asset_id_is_active_idx" ON "maintenance_plans"("tenant_id", "asset_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_plans_tenant_id_code_key" ON "maintenance_plans"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_occurrences_generated_work_order_id_key" ON "maintenance_occurrences"("generated_work_order_id");

-- CreateIndex
CREATE INDEX "maintenance_occurrences_tenant_id_property_id_status_due_at_idx" ON "maintenance_occurrences"("tenant_id", "property_id", "status", "due_at");

-- CreateIndex
CREATE INDEX "maintenance_occurrences_tenant_id_asset_id_status_idx" ON "maintenance_occurrences"("tenant_id", "asset_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_occurrences_plan_id_scheduled_at_key" ON "maintenance_occurrences"("plan_id", "scheduled_at");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_job_plans_previous_version_id_key" ON "maintenance_job_plans"("previous_version_id");

-- CreateIndex
CREATE INDEX "maintenance_job_plans_tenant_id_category_is_active_idx" ON "maintenance_job_plans"("tenant_id", "category", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_job_plans_tenant_id_code_key" ON "maintenance_job_plans"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_checklist_templates_previous_version_id_key" ON "maintenance_checklist_templates"("previous_version_id");

-- CreateIndex
CREATE INDEX "maintenance_checklist_templates_tenant_id_category_is_activ_idx" ON "maintenance_checklist_templates"("tenant_id", "category", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_checklist_templates_tenant_id_code_key" ON "maintenance_checklist_templates"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "work_order_checklists_tenant_id_work_order_id_idx" ON "work_order_checklists"("tenant_id", "work_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_order_checklists_work_order_id_key" ON "work_order_checklists"("work_order_id");

-- CreateIndex
CREATE INDEX "maintenance_inspections_tenant_id_property_id_status_idx" ON "maintenance_inspections"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE INDEX "maintenance_inspections_tenant_id_asset_id_status_idx" ON "maintenance_inspections"("tenant_id", "asset_id", "status");

-- CreateIndex
CREATE INDEX "maintenance_inspections_tenant_id_work_order_id_idx" ON "maintenance_inspections"("tenant_id", "work_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "inspection_templates_previous_version_id_key" ON "inspection_templates"("previous_version_id");

-- CreateIndex
CREATE INDEX "inspection_templates_tenant_id_category_is_active_idx" ON "inspection_templates"("tenant_id", "category", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "inspection_templates_tenant_id_code_key" ON "inspection_templates"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "maintenance_meters_tenant_id_property_id_is_active_idx" ON "maintenance_meters"("tenant_id", "property_id", "is_active");

-- CreateIndex
CREATE INDEX "maintenance_meters_tenant_id_asset_id_is_active_idx" ON "maintenance_meters"("tenant_id", "asset_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_meters_tenant_id_code_key" ON "maintenance_meters"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "maintenance_plan_meter_configs_tenant_id_plan_id_idx" ON "maintenance_plan_meter_configs"("tenant_id", "plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_plan_meter_configs_plan_id_meter_id_key" ON "maintenance_plan_meter_configs"("plan_id", "meter_id");

-- CreateIndex
CREATE INDEX "meter_readings_tenant_id_meter_id_reading_at_idx" ON "meter_readings"("tenant_id", "meter_id", "reading_at");

-- CreateIndex
CREATE INDEX "meter_readings_tenant_id_is_verified_idx" ON "meter_readings"("tenant_id", "is_verified");

-- CreateIndex
CREATE INDEX "work_order_materials_tenant_id_work_order_id_idx" ON "work_order_materials"("tenant_id", "work_order_id");

-- CreateIndex
CREATE INDEX "work_order_materials_tenant_id_item_id_idx" ON "work_order_materials"("tenant_id", "item_id");

-- CreateIndex
CREATE INDEX "work_order_materials_tenant_id_status_idx" ON "work_order_materials"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "work_order_labour_tenant_id_work_order_id_idx" ON "work_order_labour"("tenant_id", "work_order_id");

-- CreateIndex
CREATE INDEX "work_order_labour_tenant_id_technician_id_idx" ON "work_order_labour"("tenant_id", "technician_id");

-- CreateIndex
CREATE INDEX "safety_permits_tenant_id_property_id_status_idx" ON "safety_permits"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "safety_permits_tenant_id_permit_number_key" ON "safety_permits"("tenant_id", "permit_number");

-- CreateIndex
CREATE INDEX "maintenance_teams_tenant_id_type_is_active_idx" ON "maintenance_teams"("tenant_id", "type", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_teams_tenant_id_code_key" ON "maintenance_teams"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "work_order_dispatches_tenant_id_work_order_id_idx" ON "work_order_dispatches"("tenant_id", "work_order_id");

-- CreateIndex
CREATE INDEX "work_order_dispatches_tenant_id_technician_id_status_idx" ON "work_order_dispatches"("tenant_id", "technician_id", "status");

-- CreateIndex
CREATE INDEX "work_order_dispatches_tenant_id_team_id_status_idx" ON "work_order_dispatches"("tenant_id", "team_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "technician_profiles_user_id_key" ON "technician_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "technician_profiles_employee_id_key" ON "technician_profiles"("employee_id");

-- CreateIndex
CREATE INDEX "technician_profiles_tenant_id_assigned_team_id_is_active_idx" ON "technician_profiles"("tenant_id", "assigned_team_id", "is_active");

-- CreateIndex
CREATE INDEX "technician_profiles_tenant_id_is_active_idx" ON "technician_profiles"("tenant_id", "is_active");

-- CreateIndex
CREATE INDEX "maintenance_breakdowns_tenant_id_property_id_detected_at_idx" ON "maintenance_breakdowns"("tenant_id", "property_id", "detected_at");

-- CreateIndex
CREATE INDEX "maintenance_breakdowns_tenant_id_asset_id_detected_at_idx" ON "maintenance_breakdowns"("tenant_id", "asset_id", "detected_at");

-- CreateIndex
CREATE INDEX "maintenance_breakdowns_tenant_id_is_recurring_idx" ON "maintenance_breakdowns"("tenant_id", "is_recurring");

-- CreateIndex
CREATE INDEX "failure_analyses_tenant_id_asset_id_status_idx" ON "failure_analyses"("tenant_id", "asset_id", "status");

-- CreateIndex
CREATE INDEX "failure_analyses_tenant_id_category_status_idx" ON "failure_analyses"("tenant_id", "category", "status");

-- CreateIndex
CREATE UNIQUE INDEX "failure_analyses_breakdown_id_key" ON "failure_analyses"("breakdown_id");

-- CreateIndex
CREATE INDEX "downtime_records_tenant_id_property_id_start_at_idx" ON "downtime_records"("tenant_id", "property_id", "start_at");

-- CreateIndex
CREATE INDEX "downtime_records_tenant_id_asset_id_start_at_idx" ON "downtime_records"("tenant_id", "asset_id", "start_at");

-- CreateIndex
CREATE INDEX "maintenance_cost_references_tenant_id_work_order_id_idx" ON "maintenance_cost_references"("tenant_id", "work_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_cost_references_work_order_id_key" ON "maintenance_cost_references"("work_order_id");

-- CreateIndex
CREATE INDEX "maintenance_verifications_tenant_id_work_order_id_status_idx" ON "maintenance_verifications"("tenant_id", "work_order_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_verifications_work_order_id_key" ON "maintenance_verifications"("work_order_id");

-- Ensure Prompt 10 linkage columns exist on work_orders before adding FKs
ALTER TABLE "work_orders"
    ADD COLUMN IF NOT EXISTS "plan_id" UUID,
    ADD COLUMN IF NOT EXISTS "occurrence_id" UUID,
    ADD COLUMN IF NOT EXISTS "inspection_id" UUID,
    ADD COLUMN IF NOT EXISTS "breakdown_id" UUID,
    ADD COLUMN IF NOT EXISTS "team_id" UUID,
    ADD COLUMN IF NOT EXISTS "safety_permit_id" UUID;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "maintenance_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_occurrence_id_fkey" FOREIGN KEY ("occurrence_id") REFERENCES "maintenance_occurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_inspection_id_fkey" FOREIGN KEY ("inspection_id") REFERENCES "maintenance_inspections"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_breakdown_id_fkey" FOREIGN KEY ("breakdown_id") REFERENCES "maintenance_breakdowns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "maintenance_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_safety_permit_id_fkey" FOREIGN KEY ("safety_permit_id") REFERENCES "safety_permits"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "property_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_job_plan_id_fkey" FOREIGN KEY ("job_plan_id") REFERENCES "maintenance_job_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_checklist_template_id_fkey" FOREIGN KEY ("checklist_template_id") REFERENCES "maintenance_checklist_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_assigned_team_id_fkey" FOREIGN KEY ("assigned_team_id") REFERENCES "maintenance_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_responsible_supervisor_id_fkey" FOREIGN KEY ("responsible_supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_applicable_sla_policy_id_fkey" FOREIGN KEY ("applicable_sla_policy_id") REFERENCES "sla_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plans" ADD CONSTRAINT "maintenance_plans_previous_version_id_fkey" FOREIGN KEY ("previous_version_id") REFERENCES "maintenance_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_occurrences" ADD CONSTRAINT "maintenance_occurrences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_occurrences" ADD CONSTRAINT "maintenance_occurrences_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "maintenance_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_occurrences" ADD CONSTRAINT "maintenance_occurrences_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_occurrences" ADD CONSTRAINT "maintenance_occurrences_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_occurrences" ADD CONSTRAINT "maintenance_occurrences_generated_work_order_id_fkey" FOREIGN KEY ("generated_work_order_id") REFERENCES "work_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_job_plans" ADD CONSTRAINT "maintenance_job_plans_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_job_plans" ADD CONSTRAINT "maintenance_job_plans_previous_version_id_fkey" FOREIGN KEY ("previous_version_id") REFERENCES "maintenance_job_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_checklist_templates" ADD CONSTRAINT "maintenance_checklist_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_checklist_templates" ADD CONSTRAINT "maintenance_checklist_templates_previous_version_id_fkey" FOREIGN KEY ("previous_version_id") REFERENCES "maintenance_checklist_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_checklists" ADD CONSTRAINT "work_order_checklists_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_checklists" ADD CONSTRAINT "work_order_checklists_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_checklists" ADD CONSTRAINT "work_order_checklists_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "maintenance_checklist_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_checklists" ADD CONSTRAINT "work_order_checklists_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_inspections" ADD CONSTRAINT "maintenance_inspections_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_inspections" ADD CONSTRAINT "maintenance_inspections_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_inspections" ADD CONSTRAINT "maintenance_inspections_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_inspections" ADD CONSTRAINT "maintenance_inspections_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_inspections" ADD CONSTRAINT "maintenance_inspections_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "inspection_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_inspections" ADD CONSTRAINT "maintenance_inspections_inspector_id_fkey" FOREIGN KEY ("inspector_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_inspections" ADD CONSTRAINT "maintenance_inspections_corrective_work_order_id_fkey" FOREIGN KEY ("corrective_work_order_id") REFERENCES "work_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inspection_templates" ADD CONSTRAINT "inspection_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inspection_templates" ADD CONSTRAINT "inspection_templates_previous_version_id_fkey" FOREIGN KEY ("previous_version_id") REFERENCES "inspection_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_meters" ADD CONSTRAINT "maintenance_meters_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_meters" ADD CONSTRAINT "maintenance_meters_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_meters" ADD CONSTRAINT "maintenance_meters_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plan_meter_configs" ADD CONSTRAINT "maintenance_plan_meter_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plan_meter_configs" ADD CONSTRAINT "maintenance_plan_meter_configs_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "maintenance_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plan_meter_configs" ADD CONSTRAINT "maintenance_plan_meter_configs_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "maintenance_meters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_meter_id_fkey" FOREIGN KEY ("meter_id") REFERENCES "maintenance_meters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_materials" ADD CONSTRAINT "work_order_materials_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_materials" ADD CONSTRAINT "work_order_materials_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_materials" ADD CONSTRAINT "work_order_materials_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_materials" ADD CONSTRAINT "work_order_materials_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "inventory_stores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_materials" ADD CONSTRAINT "work_order_materials_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_materials" ADD CONSTRAINT "work_order_materials_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_materials" ADD CONSTRAINT "work_order_materials_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_materials" ADD CONSTRAINT "work_order_materials_received_by_id_fkey" FOREIGN KEY ("received_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_labour" ADD CONSTRAINT "work_order_labour_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_labour" ADD CONSTRAINT "work_order_labour_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_labour" ADD CONSTRAINT "work_order_labour_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_permits" ADD CONSTRAINT "safety_permits_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_permits" ADD CONSTRAINT "safety_permits_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_permits" ADD CONSTRAINT "safety_permits_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_permits" ADD CONSTRAINT "safety_permits_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_permits" ADD CONSTRAINT "safety_permits_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_teams" ADD CONSTRAINT "maintenance_teams_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_teams" ADD CONSTRAINT "maintenance_teams_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_dispatches" ADD CONSTRAINT "work_order_dispatches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_dispatches" ADD CONSTRAINT "work_order_dispatches_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_dispatches" ADD CONSTRAINT "work_order_dispatches_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "maintenance_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_dispatches" ADD CONSTRAINT "work_order_dispatches_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_dispatches" ADD CONSTRAINT "work_order_dispatches_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician_profiles" ADD CONSTRAINT "technician_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician_profiles" ADD CONSTRAINT "technician_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician_profiles" ADD CONSTRAINT "technician_profiles_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician_profiles" ADD CONSTRAINT "technician_profiles_assigned_team_id_fkey" FOREIGN KEY ("assigned_team_id") REFERENCES "maintenance_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_breakdowns" ADD CONSTRAINT "maintenance_breakdowns_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_breakdowns" ADD CONSTRAINT "maintenance_breakdowns_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_breakdowns" ADD CONSTRAINT "maintenance_breakdowns_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_breakdowns" ADD CONSTRAINT "maintenance_breakdowns_detected_by_id_fkey" FOREIGN KEY ("detected_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_breakdowns" ADD CONSTRAINT "maintenance_breakdowns_reported_by_id_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_breakdowns" ADD CONSTRAINT "maintenance_breakdowns_resolution_work_order_id_fkey" FOREIGN KEY ("resolution_work_order_id") REFERENCES "work_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "failure_analyses" ADD CONSTRAINT "failure_analyses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "failure_analyses" ADD CONSTRAINT "failure_analyses_breakdown_id_fkey" FOREIGN KEY ("breakdown_id") REFERENCES "maintenance_breakdowns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "failure_analyses" ADD CONSTRAINT "failure_analyses_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "failure_analyses" ADD CONSTRAINT "failure_analyses_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "downtime_records" ADD CONSTRAINT "downtime_records_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "downtime_records" ADD CONSTRAINT "downtime_records_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "downtime_records" ADD CONSTRAINT "downtime_records_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "downtime_records" ADD CONSTRAINT "downtime_records_breakdown_id_fkey" FOREIGN KEY ("breakdown_id") REFERENCES "maintenance_breakdowns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_cost_references" ADD CONSTRAINT "maintenance_cost_references_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_cost_references" ADD CONSTRAINT "maintenance_cost_references_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_cost_references" ADD CONSTRAINT "maintenance_cost_references_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_verifications" ADD CONSTRAINT "maintenance_verifications_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_verifications" ADD CONSTRAINT "maintenance_verifications_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_verifications" ADD CONSTRAINT "maintenance_verifications_verifier_id_fkey" FOREIGN KEY ("verifier_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- =========================================================================
-- Prompt 10 (and Prompt 09 backfill): RLS coverage for CMMS & helpdesk tables
-- =========================================================================
DO $$
DECLARE
  tbl text;
  tenant_tables text[] := ARRAY[
    'automation_executions','automation_rules','csat_responses','csat_surveys',
    'downtime_records','failure_analyses','inspection_templates','knowledge_articles',
    'knowledge_categories','knowledge_feedback','maintenance_breakdowns',
    'maintenance_checklist_templates','maintenance_cost_references','maintenance_inspections',
    'maintenance_job_plans','maintenance_meters','maintenance_occurrences',
    'maintenance_plan_meter_configs','maintenance_plans','maintenance_teams',
    'maintenance_verifications','meter_readings','safety_permits','service_catalogue_items',
    'sla_calendars','sla_escalation_executions','sla_escalations','sla_tracking',
    'support_team_members','support_teams','technician_profiles','ticket_approvals',
    'ticket_assignments','ticket_attachments','ticket_categories','ticket_escalations',
    'ticket_internal_notes','ticket_messages','ticket_priority_history','ticket_relations',
    'ticket_status_history','ticket_subcategories','tickets','work_order_checklists',
    'work_order_dispatches','work_order_labour','work_order_materials'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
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

-- users: intentionally left without RLS — it has no tenant_id column and is
-- joined cross-tenant for assignee/directory lookups; isolation is enforced
-- at the application layer. (_TicketAgentMessages join table likewise.)

-- user_profiles: keyed by user_id; directory data readable in tenant context
ALTER TABLE "user_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_profiles" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS profile_context_policy ON "user_profiles";
CREATE POLICY profile_context_policy ON "user_profiles"
  USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NOT NULL
    OR user_id::text = NULLIF(current_setting('app.current_user_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'true'
    OR NULLIF(current_setting('app.current_tenant_id', true), '') IS NOT NULL
    OR user_id::text = NULLIF(current_setting('app.current_user_id', true), '')
  );
