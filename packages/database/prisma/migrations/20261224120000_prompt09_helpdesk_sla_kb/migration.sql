-- CreateEnum
CREATE TYPE "TicketDomain" AS ENUM ('TENANT_HELPDESK', 'PLATFORM_SUPPORT');
CREATE TYPE "TicketType" AS ENUM ('COMPLAINT', 'SERVICE_REQUEST', 'SUPPORT_TICKET', 'INCIDENT', 'QUESTION', 'WORK_ORDER_REQUEST');
CREATE TYPE "TicketPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT', 'CRITICAL');
CREATE TYPE "TicketSeverity" AS ENUM ('MINOR', 'MODERATE', 'MAJOR', 'CRITICAL');
CREATE TYPE "TicketImpact" AS ENUM ('UNIT', 'FLOOR', 'BUILDING', 'PROPERTY', 'PORTFOLIO');
CREATE TYPE "TicketUrgency" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'IMMEDIATE');
CREATE TYPE "TicketStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'OPEN', 'TRIAGED', 'PENDING_APPROVAL', 'APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_REQUESTER', 'WAITING_FOR_VENDOR', 'WAITING_FOR_PARTS', 'WAITING_FOR_EXTERNAL_TEAM', 'ON_HOLD', 'RESOLVED', 'PENDING_CONFIRMATION', 'CLOSED', 'REOPENED', 'CANCELLED', 'REJECTED');
CREATE TYPE "TicketChannel" AS ENUM ('WEB_PORTAL', 'MOBILE_APP', 'EMAIL', 'WHATSAPP', 'API', 'QR_CODE', 'ADMIN_CREATED', 'WALK_IN');
CREATE TYPE "SLAType" AS ENUM ('FIRST_RESPONSE', 'RESOLUTION', 'ACKNOWLEDGEMENT', 'ASSIGNMENT');
CREATE TYPE "SLAStatus" AS ENUM ('ON_TRACK', 'AT_RISK', 'BREACHED', 'PAUSED');
CREATE TYPE "EscalationLevel" AS ENUM ('LEVEL_1', 'LEVEL_2', 'LEVEL_3', 'LEVEL_4', 'LEVEL_5');
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');
CREATE TYPE "KnowledgeArticleStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "KnowledgeVisibility" AS ENUM ('PUBLIC', 'AUTHENTICATED', 'TENANT_SPECIFIC', 'ORGANISATION_SPECIFIC', 'PROPERTY_SPECIFIC', 'WORKFORCE_ONLY', 'PLATFORM_SUPPORT_ONLY', 'RESTRICTED_INTERNAL');
CREATE TYPE "CSATRatingScale" AS ENUM ('SCALE_1_TO_5', 'SCALE_1_TO_10', 'SCALE_1_TO_3', 'NET_PROMOTER_SCORE');
CREATE TYPE "AutomationTrigger" AS ENUM ('TICKET_CREATED', 'TICKET_UPDATED', 'CATEGORY_CHANGED', 'PRIORITY_CHANGED', 'ASSIGNMENT_CHANGED', 'SLA_APPROACHING', 'SLA_BREACHED', 'STATUS_CHANGED', 'APPROVAL_COMPLETED', 'WORK_ORDER_COMPLETED', 'REQUESTER_REPLIED', 'TICKET_RESOLVED');
CREATE TYPE "AutomationAction" AS ENUM ('ASSIGN_TO_TEAM', 'ASSIGN_TO_AGENT', 'CHANGE_PRIORITY', 'CHANGE_CATEGORY', 'SEND_NOTIFICATION', 'ESCALATE', 'CREATE_WORK_ORDER', 'REQUEST_APPROVAL', 'ADD_INTERNAL_NOTE', 'CHANGE_STATUS');
CREATE TYPE "SupportTeamType" AS ENUM ('TECHNICAL', 'HOUSEKEEPING', 'SECURITY', 'IT_SUPPORT', 'FINANCE', 'HR', 'RESIDENT_SERVICES', 'FACILITY_OPERATIONS', 'PLATFORM_TECHNICAL', 'PLATFORM_BILLING', 'CUSTOMER_ONBOARDING');
CREATE TYPE "FeedbackType" AS ENUM ('OVERALL_SATISFACTION', 'RESPONSE_QUALITY', 'RESOLUTION_QUALITY', 'COMMUNICATION', 'TIMELINESS');

-- CreateTable
CREATE TABLE "ticket_categories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "parent_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "domain" "TicketDomain" NOT NULL DEFAULT 'TENANT_HELPDESK',
    "applicable_types" "TicketType"[] NOT NULL DEFAULT ARRAY['SERVICE_REQUEST']::"TicketType"[],
    "default_priority" "TicketPriority" NOT NULL DEFAULT 'NORMAL',
    "default_sla_policy_id" UUID,
    "required_fields" JSONB,
    "approval_required" BOOLEAN NOT NULL DEFAULT false,
    "applicable_property_types" VARCHAR(40)[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_subcategories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "default_priority" "TicketPriority",
    "default_sla_policy_id" UUID,
    "required_fields" JSONB,
    "approval_required" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_subcategories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_catalogue_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "subcategory_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "request_form_json" JSONB,
    "applicable_property_types" VARCHAR(40)[],
    "applicable_locations" VARCHAR(160)[],
    "required_info" JSONB,
    "required_documents" VARCHAR(80)[],
    "eligibility_rules" JSONB,
    "default_priority" "TicketPriority" NOT NULL DEFAULT 'NORMAL',
    "default_sla_policy_id" UUID,
    "assignment_team_id" UUID,
    "approval_required" BOOLEAN NOT NULL DEFAULT false,
    "estimated_window_minutes" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "service_catalogue_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_teams" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "type" "SupportTeamType" NOT NULL,
    "description" TEXT,
    "queue_name" VARCHAR(80),
    "assignment_mode" VARCHAR(40) NOT NULL DEFAULT 'ROUND_ROBIN',
    "availability_json" JSONB,
    "escalation_policy_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "support_teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_team_members" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" VARCHAR(40) NOT NULL DEFAULT 'AGENT',
    "skill_tags" VARCHAR(60)[],
    "max_concurrent_tickets" INTEGER NOT NULL DEFAULT 20,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "domain" "TicketDomain" NOT NULL DEFAULT 'TENANT_HELPDESK',
    "property_id" UUID,
    "site_id" UUID,
    "building_id" UUID,
    "floor_id" UUID,
    "unit_id" UUID,
    "department_id" UUID,
    "business_unit_id" UUID,
    "category_id" UUID,
    "subcategory_id" UUID,
    "catalogue_item_id" UUID,
    "ticket_number" VARCHAR(40) NOT NULL,
    "type" "TicketType" NOT NULL DEFAULT 'SERVICE_REQUEST',
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "priority" "TicketPriority" NOT NULL DEFAULT 'NORMAL',
    "severity" "TicketSeverity" NOT NULL DEFAULT 'MINOR',
    "impact" "TicketImpact" NOT NULL DEFAULT 'UNIT',
    "urgency" "TicketUrgency" NOT NULL DEFAULT 'NORMAL',
    "status" "TicketStatus" NOT NULL DEFAULT 'DRAFT',
    "channel" "TicketChannel" NOT NULL DEFAULT 'WEB_PORTAL',
    "source_reference" VARCHAR(120),
    "custom_fields_json" JSONB,
    "tags" VARCHAR(60)[],
    "requester_person_id" UUID,
    "requester_user_id" UUID,
    "requester_type" VARCHAR(40),
    "created_on_behalf_of_user_id" UUID,
    "assigned_team_id" UUID,
    "assigned_agent_id" UUID,
    "assigned_supervisor_id" UUID,
    "queue_id" UUID,
    "assignment_reason" TEXT,
    "sla_policy_id" UUID,
    "first_response_target" TIMESTAMP(3),
    "resolution_target" TIMESTAMP(3),
    "acknowledgement_target" TIMESTAMP(3),
    "assignment_target" TIMESTAMP(3),
    "sla_status" "SLAStatus",
    "sla_paused_at" TIMESTAMP(3),
    "sla_pause_reason" TEXT,
    "first_response_at" TIMESTAMP(3),
    "acknowledged_at" TIMESTAMP(3),
    "assigned_at" TIMESTAMP(3),
    "resolved_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "resolution_category" VARCHAR(80),
    "resolution_summary" TEXT,
    "resolution_code" VARCHAR(40),
    "resolved_by_id" UUID,
    "closure_reason" TEXT,
    "customer_confirmed_at" TIMESTAMP(3),
    "parent_ticket_id" UUID,
    "duplicate_of_id" UUID,
    "work_order_id" UUID,
    "asset_id" UUID,
    "vendor_id" UUID,
    "contract_id" UUID,
    "approval_status" "ApprovalStatus",
    "approval_requested_at" TIMESTAMP(3),
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "approval_expiry_at" TIMESTAMP(3),
    "csat_rating" INTEGER,
    "csat_feedback" TEXT,
    "csat_submitted_at" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_messages" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "is_system_message" BOOLEAN NOT NULL DEFAULT false,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_internal_notes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "visibility" VARCHAR(40) NOT NULL DEFAULT 'TEAM',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_internal_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_attachments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID,
    "message_id" UUID,
    "internal_note_id" UUID,
    "file_name" VARCHAR(255) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "storage_key" VARCHAR(500) NOT NULL,
    "file_hash" VARCHAR(128),
    "uploaded_by_id" UUID NOT NULL,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ticket_status_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "from_status" "TicketStatus",
    "to_status" "TicketStatus" NOT NULL,
    "changed_by_id" UUID NOT NULL,
    "reason" TEXT,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ticket_priority_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "from_priority" "TicketPriority",
    "to_priority" "TicketPriority" NOT NULL,
    "changed_by_id" UUID NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_priority_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_approvals" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "approver_id" UUID NOT NULL,
    "approval_type" VARCHAR(60) NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "estimated_cost_inr" DECIMAL(12,2),
    "approval_limit_inr" DECIMAL(12,2),
    "reason" TEXT,
    "rejection_reason" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ticket_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_relations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "source_ticket_id" UUID NOT NULL,
    "target_ticket_id" UUID NOT NULL,
    "relation_type" VARCHAR(60) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_relations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_assignments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "assigned_team_id" UUID,
    "assigned_agent_id" UUID,
    "assigned_by_id" UUID NOT NULL,
    "assignment_mode" VARCHAR(40) NOT NULL,
    "reason" TEXT,
    "previous_agent_id" UUID,
    "previous_team_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable (idempotent extension of Phase 3 sla_policies)
CREATE TABLE IF NOT EXISTS "sla_policies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "domain" "TicketDomain" NOT NULL DEFAULT 'TENANT_HELPDESK',
    "applicable_categories" VARCHAR(80)[],
    "applicable_priorities" "TicketPriority"[],
    "applicable_property_types" VARCHAR(40)[],
    "calendar_id" UUID,
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Kolkata',
    "first_response_target_minutes" INTEGER,
    "resolution_target_minutes" INTEGER,
    "acknowledgement_target_minutes" INTEGER,
    "assignment_target_minutes" INTEGER,
    "pause_rules_json" JSONB,
    "escalation_rules_json" JSONB,
    "warning_thresholds_json" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "previous_version_id" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "sla_policies_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "sla_policies"
    ADD COLUMN IF NOT EXISTS "code" VARCHAR(40) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS "description" TEXT,
    ADD COLUMN IF NOT EXISTS "domain" "TicketDomain" NOT NULL DEFAULT 'TENANT_HELPDESK',
    ADD COLUMN IF NOT EXISTS "applicable_categories" VARCHAR(80)[] DEFAULT ARRAY[]::VARCHAR(80)[],
    ADD COLUMN IF NOT EXISTS "applicable_priorities" "TicketPriority"[] DEFAULT ARRAY[]::"TicketPriority"[],
    ADD COLUMN IF NOT EXISTS "applicable_property_types" VARCHAR(40)[] DEFAULT ARRAY[]::VARCHAR(40)[],
    ADD COLUMN IF NOT EXISTS "calendar_id" UUID,
    ADD COLUMN IF NOT EXISTS "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Kolkata',
    ADD COLUMN IF NOT EXISTS "first_response_target_minutes" INTEGER,
    ADD COLUMN IF NOT EXISTS "resolution_target_minutes" INTEGER,
    ADD COLUMN IF NOT EXISTS "acknowledgement_target_minutes" INTEGER,
    ADD COLUMN IF NOT EXISTS "assignment_target_minutes" INTEGER,
    ADD COLUMN IF NOT EXISTS "pause_rules_json" JSONB,
    ADD COLUMN IF NOT EXISTS "escalation_rules_json" JSONB,
    ADD COLUMN IF NOT EXISTS "warning_thresholds_json" JSONB,
    ADD COLUMN IF NOT EXISTS "is_active" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS "previous_version_id" UUID,
    ADD COLUMN IF NOT EXISTS "created_by" UUID,
    ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3),
    DROP COLUMN IF EXISTS "response_minutes",
    DROP COLUMN IF EXISTS "resolution_minutes",
    DROP COLUMN IF EXISTS "escalation_role_code";

-- CreateTable
CREATE TABLE "sla_calendars" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Kolkata',
    "working_days_json" JSONB NOT NULL,
    "holidays_json" JSONB NOT NULL,
    "exceptions_json" JSONB,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "sla_calendars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "sla_tracking" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "sla_policy_id" UUID NOT NULL,
    "first_response_target" TIMESTAMP(3),
    "resolution_target" TIMESTAMP(3),
    "acknowledgement_target" TIMESTAMP(3),
    "assignment_target" TIMESTAMP(3),
    "first_response_at" TIMESTAMP(3),
    "acknowledged_at" TIMESTAMP(3),
    "assigned_at" TIMESTAMP(3),
    "resolved_at" TIMESTAMP(3),
    "status" "SLAStatus" NOT NULL DEFAULT 'ON_TRACK',
    "paused_at" TIMESTAMP(3),
    "pause_reason" TEXT,
    "total_paused_minutes" INTEGER NOT NULL DEFAULT 0,
    "breach_at" TIMESTAMP(3),
    "first_response_breach" BOOLEAN NOT NULL DEFAULT false,
    "resolution_breach" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sla_tracking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_escalations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "sla_policy_id" UUID NOT NULL,
    "level" "EscalationLevel" NOT NULL,
    "trigger_condition" TEXT NOT NULL,
    "target_role" VARCHAR(60),
    "target_team_id" UUID,
    "target_user_id" UUID,
    "notification_template" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sla_escalations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_escalation_executions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "escalation_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "triggered_at" TIMESTAMP(3) NOT NULL,
    "acknowledged_at" TIMESTAMP(3),
    "acknowledged_by_id" UUID,
    "reassigned_at" TIMESTAMP(3),
    "reassigned_to_team_id" UUID,
    "reassigned_to_user_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "status" VARCHAR(40) NOT NULL DEFAULT 'TRIGGERED',
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sla_escalation_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_escalations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "level" "EscalationLevel" NOT NULL,
    "triggered_by" VARCHAR(60) NOT NULL,
    "triggered_at" TIMESTAMP(3) NOT NULL,
    "acknowledged_at" TIMESTAMP(3),
    "acknowledged_by_id" UUID,
    "reassigned_at" TIMESTAMP(3),
    "reassigned_to_team_id" UUID,
    "reassigned_to_user_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "status" VARCHAR(40) NOT NULL DEFAULT 'TRIGGERED',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ticket_escalations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_categories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "parent_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "visibility" "KnowledgeVisibility" NOT NULL DEFAULT 'AUTHENTICATED',
    "applicable_domains" "TicketDomain"[] NOT NULL DEFAULT ARRAY['TENANT_HELPDESK']::"TicketDomain"[],
    "icon" VARCHAR(60),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "knowledge_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_articles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "slug" VARCHAR(200) NOT NULL,
    "summary" TEXT,
    "body" TEXT NOT NULL,
    "tags" VARCHAR(60)[],
    "language" VARCHAR(10) NOT NULL DEFAULT 'en',
    "status" "KnowledgeArticleStatus" NOT NULL DEFAULT 'DRAFT',
    "visibility" "KnowledgeVisibility" NOT NULL DEFAULT 'AUTHENTICATED',
    "applicable_domains" "TicketDomain"[] NOT NULL DEFAULT ARRAY['TENANT_HELPDESK']::"TicketDomain"[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "published_at" TIMESTAMP(3),
    "review_date" TIMESTAMP(3),
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "helpful_count" INTEGER NOT NULL DEFAULT 0,
    "not_helpful_count" INTEGER NOT NULL DEFAULT 0,
    "author_id" UUID NOT NULL,
    "reviewer_id" UUID,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "knowledge_articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "knowledge_feedback" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "is_helpful" BOOLEAN NOT NULL,
    "feedback_text" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "csat_surveys" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "rating_scale" "CSATRatingScale" NOT NULL DEFAULT 'SCALE_1_TO_5',
    "questions_json" JSONB NOT NULL,
    "trigger_conditions_json" JSONB NOT NULL,
    "reminder_policy_json" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "csat_surveys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "csat_responses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "survey_id" UUID,
    "ticket_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "overall_rating" INTEGER NOT NULL,
    "response_quality" INTEGER,
    "resolution_quality" INTEGER,
    "communication" INTEGER,
    "timeliness" INTEGER,
    "comments" TEXT,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "csat_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_rules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "trigger" "AutomationTrigger" NOT NULL,
    "conditions_json" JSONB NOT NULL,
    "actions_json" JSONB NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "execution_count" INTEGER NOT NULL DEFAULT 0,
    "last_executed_at" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "automation_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_executions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "error_message" TEXT,
    "metadata_json" JSONB,
    "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_category" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "parent_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "domain" "TicketDomain" NOT NULL DEFAULT 'TENANT_HELPDESK',
    "applicable_types" "TicketType"[] NOT NULL DEFAULT ARRAY['SERVICE_REQUEST']::"TicketType"[],
    "default_priority" "TicketPriority" NOT NULL DEFAULT 'NORMAL',
    "default_sla_policy_id" UUID,
    "required_fields" JSONB,
    "approval_required" BOOLEAN NOT NULL DEFAULT false,
    "applicable_property_types" VARCHAR(40)[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_subcategory" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "default_priority" "TicketPriority",
    "default_sla_policy_id" UUID,
    "required_fields" JSONB,
    "approval_required" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_subcategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_catalogue_item" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "subcategory_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "request_form_json" JSONB,
    "applicable_property_types" VARCHAR(40)[],
    "applicable_locations" VARCHAR(160)[],
    "required_info" JSONB,
    "required_documents" VARCHAR(80)[],
    "eligibility_rules" JSONB,
    "default_priority" "TicketPriority" NOT NULL DEFAULT 'NORMAL',
    "default_sla_policy_id" UUID,
    "assignment_team_id" UUID,
    "approval_required" BOOLEAN NOT NULL DEFAULT false,
    "estimated_window_minutes" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "service_catalogue_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_team" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "type" "SupportTeamType" NOT NULL,
    "description" TEXT,
    "queue_name" VARCHAR(80),
    "assignment_mode" VARCHAR(40) NOT NULL DEFAULT 'ROUND_ROBIN',
    "availability_json" JSONB,
    "escalation_policy_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "support_team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_team_member" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" VARCHAR(40) NOT NULL DEFAULT 'AGENT',
    "skill_tags" VARCHAR(60)[],
    "max_concurrent_tickets" INTEGER NOT NULL DEFAULT 20,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_team_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "domain" "TicketDomain" NOT NULL DEFAULT 'TENANT_HELPDESK',
    "property_id" UUID,
    "site_id" UUID,
    "building_id" UUID,
    "floor_id" UUID,
    "unit_id" UUID,
    "department_id" UUID,
    "business_unit_id" UUID,
    "category_id" UUID,
    "subcategory_id" UUID,
    "catalogue_item_id" UUID,
    "ticket_number" VARCHAR(40) NOT NULL,
    "type" "TicketType" NOT NULL DEFAULT 'SERVICE_REQUEST',
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "priority" "TicketPriority" NOT NULL DEFAULT 'NORMAL',
    "severity" "TicketSeverity" NOT NULL DEFAULT 'MINOR',
    "impact" "TicketImpact" NOT NULL DEFAULT 'UNIT',
    "urgency" "TicketUrgency" NOT NULL DEFAULT 'NORMAL',
    "status" "TicketStatus" NOT NULL DEFAULT 'DRAFT',
    "channel" "TicketChannel" NOT NULL DEFAULT 'WEB_PORTAL',
    "source_reference" VARCHAR(120),
    "custom_fields_json" JSONB,
    "tags" VARCHAR(60)[],
    "requester_person_id" UUID,
    "requester_user_id" UUID,
    "requester_type" VARCHAR(40),
    "created_on_behalf_of_user_id" UUID,
    "assigned_team_id" UUID,
    "assigned_agent_id" UUID,
    "assigned_supervisor_id" UUID,
    "queue_id" UUID,
    "assignment_reason" TEXT,
    "sla_policy_id" UUID,
    "first_response_target" TIMESTAMP(3),
    "resolution_target" TIMESTAMP(3),
    "acknowledgement_target" TIMESTAMP(3),
    "assignment_target" TIMESTAMP(3),
    "sla_status" "SLAStatus",
    "sla_paused_at" TIMESTAMP(3),
    "sla_pause_reason" TEXT,
    "first_response_at" TIMESTAMP(3),
    "acknowledged_at" TIMESTAMP(3),
    "assigned_at" TIMESTAMP(3),
    "resolved_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "resolution_category" VARCHAR(80),
    "resolution_summary" TEXT,
    "resolution_code" VARCHAR(40),
    "resolved_by_id" UUID,
    "closure_reason" TEXT,
    "customer_confirmed_at" TIMESTAMP(3),
    "parent_ticket_id" UUID,
    "duplicate_of_id" UUID,
    "work_order_id" UUID,
    "asset_id" UUID,
    "vendor_id" UUID,
    "contract_id" UUID,
    "approval_status" "ApprovalStatus",
    "approval_requested_at" TIMESTAMP(3),
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "approval_expiry_at" TIMESTAMP(3),
    "csat_rating" INTEGER,
    "csat_feedback" TEXT,
    "csat_submitted_at" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_message" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "is_system_message" BOOLEAN NOT NULL DEFAULT false,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_internal_note" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "visibility" VARCHAR(40) NOT NULL DEFAULT 'TEAM',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_internal_note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_attachment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID,
    "message_id" UUID,
    "internal_note_id" UUID,
    "file_name" VARCHAR(255) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "storage_key" VARCHAR(500) NOT NULL,
    "file_hash" VARCHAR(128),
    "uploaded_by_id" UUID NOT NULL,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ticket_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ticket_status_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "from_status" "TicketStatus",
    "to_status" "TicketStatus" NOT NULL,
    "changed_by_id" UUID NOT NULL,
    "reason" TEXT,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ticket_priority_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "from_priority" "TicketPriority",
    "to_priority" "TicketPriority" NOT NULL,
    "changed_by_id" UUID NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_priority_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_approval" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "approver_id" UUID NOT NULL,
    "approval_type" VARCHAR(60) NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "estimated_cost_inr" DECIMAL(12,2),
    "approval_limit_inr" DECIMAL(12,2),
    "reason" TEXT,
    "rejection_reason" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ticket_approval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_relation" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "source_ticket_id" UUID NOT NULL,
    "target_ticket_id" UUID NOT NULL,
    "relation_type" VARCHAR(60) NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_relation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_assignment" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "assigned_team_id" UUID,
    "assigned_agent_id" UUID,
    "assigned_by_id" UUID NOT NULL,
    "assignment_mode" VARCHAR(40) NOT NULL,
    "reason" TEXT,
    "previous_agent_id" UUID,
    "previous_team_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_assignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_policy" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "domain" "TicketDomain" NOT NULL DEFAULT 'TENANT_HELPDESK',
    "applicable_categories" VARCHAR(80)[],
    "applicable_priorities" "TicketPriority"[],
    "applicable_property_types" VARCHAR(40)[],
    "calendar_id" UUID,
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Kolkata',
    "first_response_target_minutes" INTEGER,
    "resolution_target_minutes" INTEGER,
    "acknowledgement_target_minutes" INTEGER,
    "assignment_target_minutes" INTEGER,
    "pause_rules_json" JSONB,
    "escalation_rules_json" JSONB,
    "warning_thresholds_json" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "previous_version_id" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "sla_policy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_calendar" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Kolkata',
    "working_days_json" JSONB NOT NULL,
    "holidays_json" JSONB NOT NULL,
    "exceptions_json" JSONB,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "sla_calendar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "sla_tracking" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "sla_policy_id" UUID NOT NULL,
    "first_response_target" TIMESTAMP(3),
    "resolution_target" TIMESTAMP(3),
    "acknowledgement_target" TIMESTAMP(3),
    "assignment_target" TIMESTAMP(3),
    "first_response_at" TIMESTAMP(3),
    "acknowledged_at" TIMESTAMP(3),
    "assigned_at" TIMESTAMP(3),
    "resolved_at" TIMESTAMP(3),
    "status" "SLAStatus" NOT NULL DEFAULT 'ON_TRACK',
    "paused_at" TIMESTAMP(3),
    "pause_reason" TEXT,
    "total_paused_minutes" INTEGER NOT NULL DEFAULT 0,
    "breach_at" TIMESTAMP(3),
    "first_response_breach" BOOLEAN NOT NULL DEFAULT false,
    "resolution_breach" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sla_tracking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_escalation" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "sla_policy_id" UUID NOT NULL,
    "level" "EscalationLevel" NOT NULL,
    "trigger_condition" TEXT NOT NULL,
    "target_role" VARCHAR(60),
    "target_team_id" UUID,
    "target_user_id" UUID,
    "notification_template" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sla_escalation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_escalation_execution" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "escalation_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "triggered_at" TIMESTAMP(3) NOT NULL,
    "acknowledged_at" TIMESTAMP(3),
    "acknowledged_by_id" UUID,
    "reassigned_at" TIMESTAMP(3),
    "reassigned_to_team_id" UUID,
    "reassigned_to_user_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "status" VARCHAR(40) NOT NULL DEFAULT 'TRIGGERED',
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sla_escalation_execution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_escalation" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "level" "EscalationLevel" NOT NULL,
    "triggered_by" VARCHAR(60) NOT NULL,
    "triggered_at" TIMESTAMP(3) NOT NULL,
    "acknowledged_at" TIMESTAMP(3),
    "acknowledged_by_id" UUID,
    "reassigned_at" TIMESTAMP(3),
    "reassigned_to_team_id" UUID,
    "reassigned_to_user_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "status" VARCHAR(40) NOT NULL DEFAULT 'TRIGGERED',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ticket_escalation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_category" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "parent_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "visibility" "KnowledgeVisibility" NOT NULL DEFAULT 'AUTHENTICATED',
    "applicable_domains" "TicketDomain"[] NOT NULL DEFAULT ARRAY['TENANT_HELPDESK']::"TicketDomain"[],
    "icon" VARCHAR(60),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "knowledge_category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_article" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "slug" VARCHAR(200) NOT NULL,
    "summary" TEXT,
    "body" TEXT NOT NULL,
    "tags" VARCHAR(60)[],
    "language" VARCHAR(10) NOT NULL DEFAULT 'en',
    "status" "KnowledgeArticleStatus" NOT NULL DEFAULT 'DRAFT',
    "visibility" "KnowledgeVisibility" NOT NULL DEFAULT 'AUTHENTICATED',
    "applicable_domains" "TicketDomain"[] NOT NULL DEFAULT ARRAY['TENANT_HELPDESK']::"TicketDomain"[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "published_at" TIMESTAMP(3),
    "review_date" TIMESTAMP(3),
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "helpful_count" INTEGER NOT NULL DEFAULT 0,
    "not_helpful_count" INTEGER NOT NULL DEFAULT 0,
    "author_id" UUID NOT NULL,
    "reviewer_id" UUID,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "knowledge_article_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "knowledge_feedback" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "is_helpful" BOOLEAN NOT NULL,
    "feedback_text" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "csat_survey" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "rating_scale" "CSATRatingScale" NOT NULL DEFAULT 'SCALE_1_TO_5',
    "questions_json" JSONB NOT NULL,
    "trigger_conditions_json" JSONB NOT NULL,
    "reminder_policy_json" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "csat_survey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "csat_response" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "survey_id" UUID,
    "ticket_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "overall_rating" INTEGER NOT NULL,
    "response_quality" INTEGER,
    "resolution_quality" INTEGER,
    "communication" INTEGER,
    "timeliness" INTEGER,
    "comments" TEXT,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "csat_response_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_rule" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "trigger" "AutomationTrigger" NOT NULL,
    "conditions_json" JSONB NOT NULL,
    "actions_json" JSONB NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "execution_count" INTEGER NOT NULL DEFAULT 0,
    "last_executed_at" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "automation_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_execution" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "error_message" TEXT,
    "metadata_json" JSONB,
    "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_execution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ticket_categories_tenant_id_code_key" ON "ticket_categories"("tenant_id", "code");
CREATE INDEX "ticket_categories_tenant_id_domain_is_active_idx" ON "ticket_categories"("tenant_id", "domain", "is_active");
CREATE INDEX "ticket_categories_tenant_id_parent_id_idx" ON "ticket_categories"("tenant_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_subcategories_tenant_id_category_id_code_key" ON "ticket_subcategories"("tenant_id", "category_id", "code");
CREATE INDEX "ticket_subcategories_tenant_id_category_id_is_active_idx" ON "ticket_subcategories"("tenant_id", "category_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "service_catalogue_items_tenant_id_code_key" ON "service_catalogue_items"("tenant_id", "code");
CREATE INDEX "service_catalogue_items_tenant_id_category_id_is_active_idx" ON "service_catalogue_items"("tenant_id", "category_id", "is_active");
CREATE INDEX "service_catalogue_items_tenant_id_assignment_team_id_idx" ON "service_catalogue_items"("tenant_id", "assignment_team_id");

-- CreateIndex
CREATE UNIQUE INDEX "support_teams_tenant_id_code_key" ON "support_teams"("tenant_id", "code");
CREATE INDEX "support_teams_tenant_id_type_is_active_idx" ON "support_teams"("tenant_id", "type", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "support_team_members_team_id_user_id_key" ON "support_team_members"("team_id", "user_id");
CREATE INDEX "support_team_members_tenant_id_user_id_is_active_idx" ON "support_team_members"("tenant_id", "user_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_tenant_id_ticket_number_key" ON "tickets"("tenant_id", "ticket_number");
CREATE INDEX "tickets_tenant_id_property_id_status_idx" ON "tickets"("tenant_id", "property_id", "status");
CREATE INDEX "tickets_tenant_id_domain_status_idx" ON "tickets"("tenant_id", "domain", "status");
CREATE INDEX "tickets_tenant_id_assigned_agent_id_status_idx" ON "tickets"("tenant_id", "assigned_agent_id", "status");
CREATE INDEX "tickets_tenant_id_assigned_team_id_status_idx" ON "tickets"("tenant_id", "assigned_team_id", "status");
CREATE INDEX "tickets_tenant_id_requester_user_id_idx" ON "tickets"("tenant_id", "requester_user_id");
CREATE INDEX "tickets_tenant_id_created_at_idx" ON "tickets"("tenant_id", "created_at");
CREATE INDEX "tickets_tenant_id_sla_policy_id_status_idx" ON "tickets"("tenant_id", "sla_policy_id", "status");

-- CreateIndex
CREATE INDEX "ticket_messages_tenant_id_ticket_id_created_at_idx" ON "ticket_messages"("tenant_id", "ticket_id", "created_at");
CREATE INDEX "ticket_messages_tenant_id_author_id_idx" ON "ticket_messages"("tenant_id", "author_id");

-- CreateIndex
CREATE INDEX "ticket_internal_notes_tenant_id_ticket_id_created_at_idx" ON "ticket_internal_notes"("tenant_id", "ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "ticket_attachments_tenant_id_ticket_id_idx" ON "ticket_attachments"("tenant_id", "ticket_id");
CREATE INDEX "ticket_attachments_tenant_id_message_id_idx" ON "ticket_attachments"("tenant_id", "message_id");

-- CreateIndex
CREATE INDEX "ticket_status_history_tenant_id_ticket_id_created_at_idx" ON "ticket_status_history"("tenant_id", "ticket_id", "created_at");
CREATE INDEX "ticket_priority_history_tenant_id_ticket_id_created_at_idx" ON "ticket_priority_history"("tenant_id", "ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "ticket_approvals_tenant_id_ticket_id_status_idx" ON "ticket_approvals"("tenant_id", "ticket_id", "status");
CREATE UNIQUE INDEX "ticket_relations_source_ticket_id_target_ticket_id_relation_type_key" ON "ticket_relations"("source_ticket_id", "target_ticket_id", "relation_type");
CREATE INDEX "ticket_relations_tenant_id_source_ticket_id_idx" ON "ticket_relations"("tenant_id", "source_ticket_id");
CREATE INDEX "ticket_relations_tenant_id_target_ticket_id_idx" ON "ticket_relations"("tenant_id", "target_ticket_id");

-- CreateIndex
CREATE INDEX "ticket_assignments_tenant_id_ticket_id_created_at_idx" ON "ticket_assignments"("tenant_id", "ticket_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "sla_policies_tenant_id_code_key" ON "sla_policies"("tenant_id", "code");
CREATE INDEX "sla_policies_tenant_id_domain_is_active_idx" ON "sla_policies"("tenant_id", "domain", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "sla_calendars_tenant_id_name_is_default_key" ON "sla_calendars"("tenant_id", "name", "is_default");

-- CreateIndex
CREATE UNIQUE INDEX "sla_tracking_ticket_id_key" ON "sla_tracking"("ticket_id");
CREATE INDEX "sla_tracking_tenant_id_status_resolution_target_idx" ON "sla_tracking"("tenant_id", "status", "resolution_target");

-- CreateIndex
CREATE UNIQUE INDEX "sla_escalations_sla_policy_id_level_key" ON "sla_escalations"("sla_policy_id", "level");
CREATE INDEX "sla_escalations_tenant_id_sla_policy_id_level_idx" ON "sla_escalations"("tenant_id", "sla_policy_id", "level");

-- CreateIndex
CREATE INDEX "sla_escalation_executions_tenant_id_escalation_id_triggered_at_idx" ON "sla_escalation_executions"("tenant_id", "escalation_id", "triggered_at");
CREATE INDEX "sla_escalation_executions_tenant_id_ticket_id_idx" ON "sla_escalation_executions"("tenant_id", "ticket_id");

-- CreateIndex
CREATE INDEX "ticket_escalations_tenant_id_ticket_id_triggered_at_idx" ON "ticket_escalations"("tenant_id", "ticket_id", "triggered_at");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_categories_tenant_id_code_key" ON "knowledge_categories"("tenant_id", "code");
CREATE INDEX "knowledge_categories_tenant_id_parent_id_is_active_idx" ON "knowledge_categories"("tenant_id", "parent_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_articles_tenant_id_slug_key" ON "knowledge_articles"("tenant_id", "slug");
CREATE INDEX "knowledge_articles_tenant_id_category_id_status_visibility_idx" ON "knowledge_articles"("tenant_id", "category_id", "status", "visibility");
CREATE INDEX "knowledge_articles_tenant_id_status_visibility_idx" ON "knowledge_articles"("tenant_id", "status", "visibility");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_feedback_article_id_user_id_key" ON "knowledge_feedback"("article_id", "user_id");
CREATE INDEX "knowledge_feedback_tenant_id_article_id_idx" ON "knowledge_feedback"("tenant_id", "article_id");

-- CreateIndex
CREATE UNIQUE INDEX "csat_responses_ticket_id_key" ON "csat_responses"("ticket_id");
CREATE INDEX "csat_responses_tenant_id_survey_id_submitted_at_idx" ON "csat_responses"("tenant_id", "survey_id", "submitted_at");

-- CreateIndex
CREATE INDEX "automation_rules_tenant_id_trigger_is_active_idx" ON "automation_rules"("tenant_id", "trigger", "is_active");
CREATE INDEX "automation_executions_tenant_id_rule_id_executed_at_idx" ON "automation_executions"("tenant_id", "rule_id", "executed_at");
CREATE INDEX "automation_executions_tenant_id_ticket_id_idx" ON "automation_executions"("tenant_id", "ticket_id");

-- AddForeignKey
ALTER TABLE "ticket_categories" ADD CONSTRAINT "ticket_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_categories" ADD CONSTRAINT "ticket_categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "ticket_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ticket_categories" ADD CONSTRAINT "ticket_categories_default_sla_policy_id_fkey" FOREIGN KEY ("default_sla_policy_id") REFERENCES "sla_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_subcategories" ADD CONSTRAINT "ticket_subcategories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_subcategories" ADD CONSTRAINT "ticket_subcategories_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "ticket_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_subcategories" ADD CONSTRAINT "ticket_subcategories_default_sla_policy_id_fkey" FOREIGN KEY ("default_sla_policy_id") REFERENCES "sla_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_catalogue_items" ADD CONSTRAINT "service_catalogue_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "service_catalogue_items" ADD CONSTRAINT "service_catalogue_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "ticket_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "service_catalogue_items" ADD CONSTRAINT "service_catalogue_items_subcategory_id_fkey" FOREIGN KEY ("subcategory_id") REFERENCES "ticket_subcategories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "service_catalogue_items" ADD CONSTRAINT "service_catalogue_items_default_sla_policy_id_fkey" FOREIGN KEY ("default_sla_policy_id") REFERENCES "sla_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "service_catalogue_items" ADD CONSTRAINT "service_catalogue_items_assignment_team_id_fkey" FOREIGN KEY ("assignment_team_id") REFERENCES "support_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_teams" ADD CONSTRAINT "support_teams_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_teams" ADD CONSTRAINT "support_teams_escalation_policy_id_fkey" FOREIGN KEY ("escalation_policy_id") REFERENCES "sla_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_team_members" ADD CONSTRAINT "support_team_members_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_team_members" ADD CONSTRAINT "support_team_members_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "support_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "support_team_members" ADD CONSTRAINT "support_team_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "property_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_floor_id_fkey" FOREIGN KEY ("floor_id") REFERENCES "floors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "organisation_departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_business_unit_id_fkey" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "ticket_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_subcategory_id_fkey" FOREIGN KEY ("subcategory_id") REFERENCES "ticket_subcategories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_catalogue_item_id_fkey" FOREIGN KEY ("catalogue_item_id") REFERENCES "service_catalogue_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_requester_person_id_fkey" FOREIGN KEY ("requester_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_created_on_behalf_of_user_id_fkey" FOREIGN KEY ("created_on_behalf_of_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assigned_team_id_fkey" FOREIGN KEY ("assigned_team_id") REFERENCES "support_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assigned_supervisor_id_fkey" FOREIGN KEY ("assigned_supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_sla_policy_id_fkey" FOREIGN KEY ("sla_policy_id") REFERENCES "sla_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_parent_ticket_id_fkey" FOREIGN KEY ("parent_ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_duplicate_of_id_fkey" FOREIGN KEY ("duplicate_of_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_internal_notes" ADD CONSTRAINT "ticket_internal_notes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_internal_notes" ADD CONSTRAINT "ticket_internal_notes_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_internal_notes" ADD CONSTRAINT "ticket_internal_notes_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "ticket_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_internal_note_id_fkey" FOREIGN KEY ("internal_note_id") REFERENCES "ticket_internal_notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_status_history" ADD CONSTRAINT "ticket_status_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_status_history" ADD CONSTRAINT "ticket_status_history_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_status_history" ADD CONSTRAINT "ticket_status_history_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_priority_history" ADD CONSTRAINT "ticket_priority_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_priority_history" ADD CONSTRAINT "ticket_priority_history_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_priority_history" ADD CONSTRAINT "ticket_priority_history_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_approvals" ADD CONSTRAINT "ticket_approvals_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_approvals" ADD CONSTRAINT "ticket_approvals_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_approvals" ADD CONSTRAINT "ticket_approvals_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_approvals" ADD CONSTRAINT "ticket_approvals_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_relations" ADD CONSTRAINT "ticket_relations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_relations" ADD CONSTRAINT "ticket_relations_source_ticket_id_fkey" FOREIGN KEY ("source_ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_relations" ADD CONSTRAINT "ticket_relations_target_ticket_id_fkey" FOREIGN KEY ("target_ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_relations" ADD CONSTRAINT "ticket_relations_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_assignments" ADD CONSTRAINT "ticket_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_assignments" ADD CONSTRAINT "ticket_assignments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_assignments" ADD CONSTRAINT "ticket_assignments_assigned_team_id_fkey" FOREIGN KEY ("assigned_team_id") REFERENCES "support_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ticket_assignments" ADD CONSTRAINT "ticket_assignments_assigned_agent_id_fkey" FOREIGN KEY ("assigned_agent_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ticket_assignments" ADD CONSTRAINT "ticket_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sla_policies_tenant_id_fkey') THEN
    ALTER TABLE "sla_policies" ADD CONSTRAINT "sla_policies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
ALTER TABLE "sla_policies" ADD CONSTRAINT "sla_policies_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "sla_calendars"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "sla_policies" ADD CONSTRAINT "sla_policies_previous_version_id_fkey" FOREIGN KEY ("previous_version_id") REFERENCES "sla_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_calendars" ADD CONSTRAINT "sla_calendars_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_tracking" ADD CONSTRAINT "sla_tracking_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sla_tracking" ADD CONSTRAINT "sla_tracking_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sla_tracking" ADD CONSTRAINT "sla_tracking_sla_policy_id_fkey" FOREIGN KEY ("sla_policy_id") REFERENCES "sla_policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_escalations" ADD CONSTRAINT "sla_escalations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sla_escalations" ADD CONSTRAINT "sla_escalations_sla_policy_id_fkey" FOREIGN KEY ("sla_policy_id") REFERENCES "sla_policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sla_escalations" ADD CONSTRAINT "sla_escalations_target_team_id_fkey" FOREIGN KEY ("target_team_id") REFERENCES "support_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_escalation_executions" ADD CONSTRAINT "sla_escalation_executions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sla_escalation_executions" ADD CONSTRAINT "sla_escalation_executions_escalation_id_fkey" FOREIGN KEY ("escalation_id") REFERENCES "sla_escalations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sla_escalation_executions" ADD CONSTRAINT "sla_escalation_executions_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sla_escalation_executions" ADD CONSTRAINT "sla_escalation_executions_acknowledged_by_id_fkey" FOREIGN KEY ("acknowledged_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_escalations" ADD CONSTRAINT "ticket_escalations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_escalations" ADD CONSTRAINT "ticket_escalations_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_escalations" ADD CONSTRAINT "ticket_escalations_acknowledged_by_id_fkey" FOREIGN KEY ("acknowledged_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_categories" ADD CONSTRAINT "knowledge_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "knowledge_categories" ADD CONSTRAINT "knowledge_categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "knowledge_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "knowledge_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "knowledge_articles" ADD CONSTRAINT "knowledge_articles_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_feedback" ADD CONSTRAINT "knowledge_feedback_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "knowledge_feedback" ADD CONSTRAINT "knowledge_feedback_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "knowledge_articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "knowledge_feedback" ADD CONSTRAINT "knowledge_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "csat_surveys" ADD CONSTRAINT "csat_surveys_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "csat_responses" ADD CONSTRAINT "csat_responses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "csat_responses" ADD CONSTRAINT "csat_responses_survey_id_fkey" FOREIGN KEY ("survey_id") REFERENCES "csat_surveys"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "csat_responses" ADD CONSTRAINT "csat_responses_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "csat_responses" ADD CONSTRAINT "csat_responses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_rules" ADD CONSTRAINT "automation_rules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "automation_executions" ADD CONSTRAINT "automation_executions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "automation_executions" ADD CONSTRAINT "automation_executions_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "automation_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "automation_executions" ADD CONSTRAINT "automation_executions_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;