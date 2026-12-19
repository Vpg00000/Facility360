-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PmFrequency" ADD VALUE 'CUSTOM_INTERVAL';
ALTER TYPE "PmFrequency" ADD VALUE 'SPECIFIC_WEEKDAYS';
ALTER TYPE "PmFrequency" ADD VALUE 'SPECIFIC_DAYS_OF_MONTH';
ALTER TYPE "PmFrequency" ADD VALUE 'SPECIFIC_DATES';
ALTER TYPE "PmFrequency" ADD VALUE 'METER_BASED';
ALTER TYPE "PmFrequency" ADD VALUE 'CONDITION_BASED';

-- AlterEnum
BEGIN;
CREATE TYPE "WorkOrderStatus_new" AS ENUM ('DRAFT', 'SUBMITTED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PLANNED', 'READY_FOR_DISPATCH', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'ON_HOLD', 'WAITING_FOR_PARTS', 'WAITING_FOR_VENDOR', 'WAITING_FOR_ACCESS', 'WAITING_FOR_APPROVAL', 'COMPLETION_SUBMITTED', 'PENDING_VERIFICATION', 'VERIFICATION_REJECTED', 'VERIFIED', 'COMPLETED', 'CLOSED', 'CANCELLED');
ALTER TABLE "public"."work_orders" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "work_orders" ALTER COLUMN "status" TYPE "WorkOrderStatus_new" USING ("status"::text::"WorkOrderStatus_new");
ALTER TYPE "WorkOrderStatus" RENAME TO "WorkOrderStatus_old";
ALTER TYPE "WorkOrderStatus_new" RENAME TO "WorkOrderStatus";
DROP TYPE "public"."WorkOrderStatus_old";
ALTER TABLE "work_orders" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
COMMIT;

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "WorkOrderType" ADD VALUE 'REACTIVE';
ALTER TYPE "WorkOrderType" ADD VALUE 'PREDICTIVE';
ALTER TYPE "WorkOrderType" ADD VALUE 'SHUTDOWN';

-- DropIndex
DROP INDEX "inspection_templates_tenant_id_code_key";

-- DropIndex
DROP INDEX "maintenance_job_plans_tenant_id_code_key";

-- DropIndex
DROP INDEX "sla_policies_tenant_id_code_key";

-- DropIndex
DROP INDEX "ticket_relations_source_ticket_id_target_ticket_id_relation_typ";

-- AlterTable
ALTER TABLE "asset_amcs" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_audit_items" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_audits" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_calibrations" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_categories" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_condition_assessments" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_custodies" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_depreciation_entries" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_depreciations" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_disposals" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_identifiers" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_insurances" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_lifecycle_events" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_movements" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_ownerships" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_replacement_proposals" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_service_visits" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_warranties" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "asset_warranty_claims" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "assets" ALTER COLUMN "cost_center" SET DATA TYPE VARCHAR(60);

-- AlterTable
ALTER TABLE "calibration_records" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "csat_surveys" DROP COLUMN "rating_scale",
ADD COLUMN     "ratingScale" "CSATRatingScale" NOT NULL DEFAULT 'SCALE_1_TO_5';

-- AlterTable
ALTER TABLE "knowledge_articles" DROP COLUMN "applicable_domains",
ADD COLUMN     "applicableDomains" "TicketDomain"[] DEFAULT ARRAY['TENANT_HELPDESK']::"TicketDomain"[],
ALTER COLUMN "tags" SET DATA TYPE TEXT[];

-- AlterTable
ALTER TABLE "knowledge_categories" DROP COLUMN "applicable_domains",
ADD COLUMN     "applicableDomains" "TicketDomain"[] DEFAULT ARRAY['TENANT_HELPDESK']::"TicketDomain"[];

-- AlterTable
ALTER TABLE "service_catalogue_items" ALTER COLUMN "applicable_property_types" SET DATA TYPE TEXT[],
ALTER COLUMN "applicable_locations" SET DATA TYPE TEXT[],
ALTER COLUMN "required_documents" SET DATA TYPE TEXT[];

-- AlterTable
ALTER TABLE "sla_escalations" ALTER COLUMN "target_role" SET NOT NULL;

-- AlterTable
ALTER TABLE "sla_policies" ALTER COLUMN "code" DROP DEFAULT,
ALTER COLUMN "applicable_categories" DROP DEFAULT,
ALTER COLUMN "applicable_categories" SET DATA TYPE TEXT[],
ALTER COLUMN "applicable_priorities" DROP DEFAULT,
ALTER COLUMN "applicable_property_types" DROP DEFAULT,
ALTER COLUMN "applicable_property_types" SET DATA TYPE TEXT[],
ALTER COLUMN "updated_at" DROP DEFAULT;

-- AlterTable
ALTER TABLE "support_team_members" ALTER COLUMN "skill_tags" SET DATA TYPE TEXT[];

-- AlterTable
ALTER TABLE "support_teams" ALTER COLUMN "queue_name" SET NOT NULL,
ALTER COLUMN "assignment_mode" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "ticket_approvals" DROP COLUMN "approval_type",
ADD COLUMN     "approvalType" VARCHAR(60) NOT NULL;

-- AlterTable
ALTER TABLE "ticket_categories" DROP COLUMN "applicable_types",
DROP COLUMN "default_priority",
ADD COLUMN     "applicableTypes" "TicketType"[],
ADD COLUMN     "defaultPriority" "TicketPriority" NOT NULL DEFAULT 'NORMAL',
ALTER COLUMN "applicable_property_types" SET DATA TYPE TEXT[];

-- AlterTable
ALTER TABLE "ticket_relations" DROP COLUMN "relation_type",
ADD COLUMN     "relationType" VARCHAR(60) NOT NULL;

-- AlterTable
ALTER TABLE "tickets" DROP COLUMN "csat_feedback",
DROP COLUMN "csat_rating",
ADD COLUMN     "csatFeedback" TEXT,
ADD COLUMN     "csatRating" INTEGER,
ALTER COLUMN "severity" DROP NOT NULL,
ALTER COLUMN "impact" DROP NOT NULL,
ALTER COLUMN "urgency" DROP NOT NULL,
ALTER COLUMN "tags" SET DATA TYPE TEXT[];

-- AlterTable
ALTER TABLE "work_orders" DROP COLUMN "completed_at",
DROP COLUMN "started_at",
ADD COLUMN     "actual_end_at" TIMESTAMP(3),
ADD COLUMN     "actual_start_at" TIMESTAMP(3),
ADD COLUMN     "building_id" UUID,
ADD COLUMN     "category" "MaintenanceCategory",
ADD COLUMN     "corrective_action" TEXT,
ADD COLUMN     "cost_ref_id" UUID,
ADD COLUMN     "downtime_minutes" INTEGER,
ADD COLUMN     "floor_id" UUID,
ADD COLUMN     "impact" "MaintenanceImpact",
ADD COLUMN     "planned_end_at" TIMESTAMP(3),
ADD COLUMN     "planned_start_at" TIMESTAMP(3),
ADD COLUMN     "preventive_action" TEXT,
ADD COLUMN     "root_cause" TEXT,
ADD COLUMN     "safety_permit_required" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "severity" "MaintenanceSeverity",
ADD COLUMN     "site_id" UUID,
ADD COLUMN     "subcategory" VARCHAR(60),
ADD COLUMN     "unit_id" UUID,
ADD COLUMN     "urgency" "MaintenanceUrgency",
ADD COLUMN     "vendor_cost_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "verification_id" UUID,
ADD COLUMN     "verification_status" "MaintenanceVerificationStatus",
DROP COLUMN "priority",
ADD COLUMN     "priority" "MaintenancePriority" NOT NULL DEFAULT 'NORMAL',
ALTER COLUMN "status" SET DEFAULT 'DRAFT';
























-- CreateTable
CREATE TABLE "_TicketAgentMessages" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_TicketAgentMessages_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_TicketAgentMessages_B_index" ON "_TicketAgentMessages"("B");

-- CreateIndex
CREATE INDEX "asset_amcs_tenant_id_status_end_at_idx" ON "asset_amcs"("tenant_id", "status", "end_at");

-- CreateIndex
CREATE INDEX "asset_audit_items_tenant_id_audit_id_result_idx" ON "asset_audit_items"("tenant_id", "audit_id", "result");

-- CreateIndex
CREATE INDEX "asset_calibrations_tenant_id_next_due_at_idx" ON "asset_calibrations"("tenant_id", "next_due_at");

-- CreateIndex
CREATE INDEX "asset_condition_assessments_tenant_id_asset_id_assessed_at_idx" ON "asset_condition_assessments"("tenant_id", "asset_id", "assessed_at");

-- CreateIndex
CREATE INDEX "asset_custodies_tenant_id_custodian_id_idx" ON "asset_custodies"("tenant_id", "custodian_id");

-- CreateIndex
CREATE INDEX "asset_depreciation_entries_tenant_id_asset_id_idx" ON "asset_depreciation_entries"("tenant_id", "asset_id");

-- CreateIndex
CREATE INDEX "asset_depreciations_tenant_id_asset_id_status_idx" ON "asset_depreciations"("tenant_id", "asset_id", "status");

-- CreateIndex
CREATE INDEX "asset_disposals_tenant_id_status_idx" ON "asset_disposals"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "asset_insurances_tenant_id_asset_id_status_idx" ON "asset_insurances"("tenant_id", "asset_id", "status");

-- CreateIndex
CREATE INDEX "asset_movements_tenant_id_status_idx" ON "asset_movements"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "asset_replacement_proposals_tenant_id_asset_id_status_idx" ON "asset_replacement_proposals"("tenant_id", "asset_id", "status");

-- CreateIndex
CREATE INDEX "asset_service_visits_tenant_id_amc_id_status_idx" ON "asset_service_visits"("tenant_id", "amc_id", "status");

-- CreateIndex
CREATE INDEX "asset_warranties_tenant_id_end_at_idx" ON "asset_warranties"("tenant_id", "end_at");

-- CreateIndex
CREATE INDEX "asset_warranty_claims_tenant_id_asset_id_status_idx" ON "asset_warranty_claims"("tenant_id", "asset_id", "status");

-- CreateIndex
CREATE INDEX "calibration_records_tenant_id_asset_id_performed_at_idx" ON "calibration_records"("tenant_id", "asset_id", "performed_at");

-- CreateIndex
CREATE INDEX "csat_surveys_tenant_id_is_active_idx" ON "csat_surveys"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "inspection_templates_tenant_id_code_version_key" ON "inspection_templates"("tenant_id", "code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_job_plans_tenant_id_code_version_key" ON "maintenance_job_plans"("tenant_id", "code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "sla_policies_previous_version_id_key" ON "sla_policies"("previous_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_relations_source_ticket_id_target_ticket_id_relation_key" ON "ticket_relations"("source_ticket_id", "target_ticket_id", "relationType");

-- CreateIndex
CREATE UNIQUE INDEX "work_orders_safety_permit_id_key" ON "work_orders"("safety_permit_id");

-- CreateIndex
CREATE INDEX "work_orders_tenant_id_asset_id_status_idx" ON "work_orders"("tenant_id", "asset_id", "status");

-- CreateIndex
CREATE INDEX "work_orders_tenant_id_assigned_to_id_status_idx" ON "work_orders"("tenant_id", "assigned_to_id", "status");

-- CreateIndex
CREATE INDEX "work_orders_tenant_id_team_id_status_idx" ON "work_orders"("tenant_id", "team_id", "status");

-- CreateIndex
CREATE INDEX "work_orders_tenant_id_type_status_idx" ON "work_orders"("tenant_id", "type", "status");

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assigned_agent_id_fkey" FOREIGN KEY ("assigned_agent_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "property_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_floor_id_fkey" FOREIGN KEY ("floor_id") REFERENCES "floors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TicketAgentMessages" ADD CONSTRAINT "_TicketAgentMessages_A_fkey" FOREIGN KEY ("A") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_TicketAgentMessages" ADD CONSTRAINT "_TicketAgentMessages_B_fkey" FOREIGN KEY ("B") REFERENCES "ticket_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "sla_escalation_executions_tenant_id_escalation_id_triggered_at_" RENAME TO "sla_escalation_executions_tenant_id_escalation_id_triggered_idx";


-- Remove unused legacy singular tables absent from schema.prisma
DROP TABLE IF EXISTS "automation_execution" CASCADE;
DROP TABLE IF EXISTS "automation_rule" CASCADE;
DROP TABLE IF EXISTS "csat_response" CASCADE;
DROP TABLE IF EXISTS "csat_survey" CASCADE;
DROP TABLE IF EXISTS "knowledge_article" CASCADE;
DROP TABLE IF EXISTS "knowledge_category" CASCADE;
DROP TABLE IF EXISTS "service_catalogue_item" CASCADE;
DROP TABLE IF EXISTS "sla_calendar" CASCADE;
DROP TABLE IF EXISTS "sla_escalation" CASCADE;
DROP TABLE IF EXISTS "sla_escalation_execution" CASCADE;
DROP TABLE IF EXISTS "sla_policy" CASCADE;
DROP TABLE IF EXISTS "support_team" CASCADE;
DROP TABLE IF EXISTS "support_team_member" CASCADE;
DROP TABLE IF EXISTS "ticket" CASCADE;
DROP TABLE IF EXISTS "ticket_approval" CASCADE;
DROP TABLE IF EXISTS "ticket_assignment" CASCADE;
DROP TABLE IF EXISTS "ticket_attachment" CASCADE;
DROP TABLE IF EXISTS "ticket_category" CASCADE;
DROP TABLE IF EXISTS "ticket_escalation" CASCADE;
DROP TABLE IF EXISTS "ticket_internal_note" CASCADE;
DROP TABLE IF EXISTS "ticket_message" CASCADE;
DROP TABLE IF EXISTS "ticket_relation" CASCADE;
DROP TABLE IF EXISTS "ticket_subcategory" CASCADE;
