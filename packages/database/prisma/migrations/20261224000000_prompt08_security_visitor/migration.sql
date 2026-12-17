-- CreateEnum
CREATE TYPE "VisitorCategory" AS ENUM ('PERSONAL_GUEST', 'FAMILY_GUEST', 'BUSINESS_VISITOR', 'CORPORATE_GUEST', 'VENDOR', 'CONTRACTOR', 'SERVICE_TECHNICIAN', 'DELIVERY_PERSONNEL', 'COURIER', 'FOOD_DELIVERY', 'TRANSPORT_DRIVER', 'MAINTENANCE_VISITOR', 'EVENT_VISITOR', 'INTERVIEW_CANDIDATE', 'HOSPITAL_VISITOR', 'HOTEL_GUEST_VISITOR', 'OFFICIAL_VISITOR', 'OTHER');

-- CreateEnum
CREATE TYPE "VisitorStatus" AS ENUM ('DRAFT', 'INVITED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED', 'ARRIVED', 'CHECKED_IN', 'CHECKED_OUT', 'EXPIRED', 'DENIED_ENTRY', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "WalkInApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "DeliveryCategory" AS ENUM ('FOOD', 'COURIER', 'ECOMMERCE', 'GROCERY', 'DOCUMENTS', 'COMMERCIAL', 'OTHER');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('ARRIVED', 'NOTIFIED', 'APPROVED_HANDOVER', 'AT_RECEPTION', 'IN_HOLDING', 'HANDED_OVER', 'REFUSED', 'RETURNED', 'RECIPIENT_UNAVAILABLE');

-- CreateEnum
CREATE TYPE "HandoverMethod" AS ENUM ('OTP', 'RECIPIENT_CONFIRMATION', 'STAFF_CONFIRMATION', 'PHOTOGRAPH', 'SIGNATURE');

-- CreateEnum
CREATE TYPE "ServiceVisitType" AS ENUM ('PLUMBING', 'ELECTRICAL', 'HVAC', 'INTERNET', 'CLEANING', 'PEST_CONTROL', 'LIFT', 'GENERATOR', 'CONSTRUCTION', 'FACILITY_MAINTENANCE', 'OTHER');

-- CreateEnum
CREATE TYPE "ServiceVisitStatus" AS ENUM ('REQUESTED', 'APPROVED', 'SCHEDULED', 'WORKER_ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "VehicleCategory" AS ENUM ('RESIDENT', 'OWNER', 'TENANT', 'EMPLOYEE', 'VISITOR', 'DELIVERY', 'CONTRACTOR', 'SERVICE', 'EMERGENCY', 'COMMERCIAL_TRANSPORT');

-- CreateEnum
CREATE TYPE "VehicleAccessStatus" AS ENUM ('APPROVED', 'TEMPORARY_PASS', 'VISITOR_ENTRY', 'EXITED', 'DENIED');

-- CreateEnum
CREATE TYPE "GateType" AS ENUM ('MAIN', 'RESIDENT', 'VISITOR', 'STAFF', 'DELIVERY', 'SERVICE', 'VEHICLE', 'PEDESTRIAN', 'RESTRICTED', 'LOADING_DOCK', 'EMERGENCY_EXIT');

-- CreateEnum
CREATE TYPE "GateStatus" AS ENUM ('OPEN', 'CLOSED', 'RESTRICTED', 'MAINTENANCE', 'EMERGENCY_LOCKDOWN');

-- CreateEnum
CREATE TYPE "GuardShiftType" AS ENUM ('MORNING', 'EVENING', 'NIGHT', 'ROTATIONAL', 'WEEKEND', 'HOLIDAY', 'EMERGENCY', 'TEMPORARY_REPLACEMENT');

-- CreateEnum
CREATE TYPE "GuardShiftStatus" AS ENUM ('SCHEDULED', 'PUBLISHED', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'REPLACED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PatrolType" AS ENUM ('PERIMETER', 'INTERNAL', 'RESIDENTIAL_BLOCK', 'PARKING', 'OFFICE_FLOOR', 'INDUSTRIAL_PERIMETER', 'WAREHOUSE', 'FIRE_SAFETY', 'RESTRICTED_AREA', 'CUSTOM');

-- CreateEnum
CREATE TYPE "PatrolStatus" AS ENUM ('SCHEDULED', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'LATE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PatrolCheckpointStatus" AS ENUM ('PENDING', 'COMPLETED', 'MISSED', 'ISSUE_REPORTED');

-- CreateEnum
CREATE TYPE "AccessPolicyType" AS ENUM ('ROLE_BASED', 'TIME_BASED', 'CREDENTIAL_BASED', 'VISITOR_PASS', 'EMERGENCY_OVERRIDE');

-- CreateEnum
CREATE TYPE "AccessDecision" AS ENUM ('GRANTED', 'DENIED', 'REQUIRES_APPROVAL', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "IncidentCategory" AS ENUM ('UNAUTHORISED_ENTRY', 'TRESPASSING', 'THEFT_SUSPECTED', 'PROPERTY_DAMAGE', 'PHYSICAL_ALTERCATION', 'HARASSMENT', 'SECURITY_BREACH', 'LOST_PROPERTY', 'SUSPICIOUS_ACTIVITY', 'FIRE_SMOKE', 'MEDICAL_EVENT', 'VEHICLE_INCIDENT', 'ACCESS_CONTROL_FAILURE', 'GUARD_MISCONDUCT', 'CONTRACTOR_VIOLATION', 'WORKPLACE_SECURITY', 'SAFETY_INCIDENT', 'EMERGENCY', 'OTHER');

-- CreateEnum
CREATE TYPE "IncidentPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('REPORTED', 'ACKNOWLEDGED', 'TRIAGED', 'ASSIGNED', 'INVESTIGATION_IN_PROGRESS', 'ACTION_REQUIRED', 'ESCALATED', 'RESOLVED', 'CLOSED', 'REOPENED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EmergencyType" AS ENUM ('FIRE', 'MEDICAL', 'SECURITY_THREAT', 'UNAUTHORISED_ENTRY', 'SUSPICIOUS_ACTIVITY', 'EQUIPMENT_FAILURE', 'UTILITY_EMERGENCY', 'ACCIDENT', 'NATURAL_DISASTER', 'SAFETY_HAZARD', 'OTHER');

-- CreateEnum
CREATE TYPE "EmergencyStatus" AS ENUM ('TRIGGERED', 'ACKNOWLEDGED', 'RESPONDER_ASSIGNED', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'FALSE_ALARM');

-- CreateEnum
CREATE TYPE "EvidenceType" AS ENUM ('PHOTOGRAPH', 'DOCUMENT', 'AUDIO', 'VIDEO_REFERENCE', 'CCTV_EVENT', 'WITNESS_STATEMENT', 'GUARD_NOTES', 'SUPPORTING_FORM');

-- CreateEnum
CREATE TYPE "SecurityAuditEventType" AS ENUM ('VISITOR_APPROVAL', 'ENTRY_EXIT', 'SECURITY_EXCEPTION', 'GUARD_DEPLOYMENT', 'PATROL_OVERRIDE', 'ACCESS_CHANGE', 'INCIDENT_UPDATE', 'EVIDENCE_ACCESS', 'EMERGENCY_RESPONSE', 'INTEGRATION_CONFIG');

-- CreateTable
CREATE TABLE "visitor_passes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "unit_id" UUID,
    "invitation_id" UUID,
    "visitor_name" VARCHAR(120) NOT NULL,
    "visitor_phone" VARCHAR(24),
    "visitor_email" VARCHAR(255),
    "visitor_category" "VisitorCategory" NOT NULL,
    "purpose" VARCHAR(160) NOT NULL,
    "host_person_id" UUID,
    "host_user_id" UUID,
    "qr_token" VARCHAR(80) NOT NULL,
    "status" "VisitorStatus" NOT NULL DEFAULT 'DRAFT',
    "approval_status" "WalkInApprovalStatus",
    "approval_requested_at" TIMESTAMP(3),
    "approved_by" UUID,
    "approved_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3) NOT NULL,
    "max_entries" INTEGER NOT NULL DEFAULT 1,
    "entry_count" INTEGER NOT NULL DEFAULT 0,
    "entry_at" TIMESTAMP(3),
    "exit_at" TIMESTAMP(3),
    "checked_in_by" UUID,
    "checked_out_by" UUID,
    "gate_id" UUID,
    "vehicle_number" VARCHAR(24),
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "visitor_passes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "walk_in_visitors" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "unit_id" UUID,
    "visitor_name" VARCHAR(120) NOT NULL,
    "visitor_phone" VARCHAR(24) NOT NULL,
    "visitor_category" "VisitorCategory" NOT NULL,
    "purpose" VARCHAR(160) NOT NULL,
    "host_person_id" UUID,
    "host_user_id" UUID,
    "gate_id" UUID,
    "vehicle_number" VARCHAR(24),
    "approval_status" "WalkInApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "approval_requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_by" UUID,
    "approved_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "pass_id" UUID,
    "entry_at" TIMESTAMP(3),
    "exit_at" TIMESTAMP(3),
    "checked_in_by" UUID,
    "checked_out_by" UUID,
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "walk_in_visitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliveries" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "unit_id" UUID,
    "delivery_category" "DeliveryCategory" NOT NULL,
    "recipient_person_id" UUID,
    "recipient_user_id" UUID,
    "delivery_person_name" VARCHAR(120),
    "delivery_company" VARCHAR(120),
    "reference_number" VARCHAR(80),
    "gate_id" UUID,
    "vehicle_number" VARCHAR(24),
    "status" "DeliveryStatus" NOT NULL DEFAULT 'ARRIVED',
    "arrival_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notified_at" TIMESTAMP(3),
    "handover_method" "HandoverMethod",
    "handover_otp" VARCHAR(10),
    "handover_at" TIMESTAMP(3),
    "handed_over_by" UUID,
    "received_by_person_id" UUID,
    "refusal_reason" TEXT,
    "return_reason" TEXT,
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_visits" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "unit_id" UUID,
    "service_type" "ServiceVisitType" NOT NULL,
    "vendor_id" UUID,
    "vendor_name" VARCHAR(120),
    "work_order_id" UUID,
    "purpose" VARCHAR(160),
    "permitted_area" VARCHAR(160),
    "entry_window_start" TIMESTAMP(3),
    "entry_window_end" TIMESTAMP(3),
    "expected_duration_minutes" INTEGER,
    "approving_person_id" UUID,
    "document_keys" JSONB,
    "status" "ServiceVisitStatus" NOT NULL DEFAULT 'REQUESTED',
    "worker_names" TEXT[],
    "gate_id" UUID,
    "vehicle_number" VARCHAR(24),
    "check_in_at" TIMESTAMP(3),
    "check_out_at" TIMESTAMP(3),
    "checked_in_by" UUID,
    "checked_out_by" UUID,
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "service_visits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID,
    "unit_id" UUID,
    "registration_number" VARCHAR(24) NOT NULL,
    "vehicle_category" "VehicleCategory" NOT NULL,
    "make" VARCHAR(60),
    "model" VARCHAR(60),
    "colour" VARCHAR(30),
    "owner_person_id" UUID,
    "owner_organisation_id" UUID,
    "verification_status" TEXT NOT NULL DEFAULT 'UNVERIFIED',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "parking_space_id" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_access_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "vehicle_id" UUID,
    "gate_id" UUID,
    "driver_person_id" UUID,
    "access_status" "VehicleAccessStatus" NOT NULL,
    "entry_at" TIMESTAMP(3),
    "exit_at" TIMESTAMP(3),
    "delivery_id" UUID,
    "service_visit_id" UUID,
    "visitor_pass_id" UUID,
    "anpr_result" JSONB,
    "manual_override_by" UUID,
    "manual_override_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_access_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "site_id" UUID,
    "building_id" UUID,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "gate_type" "GateType" NOT NULL,
    "entry_enabled" BOOLEAN NOT NULL DEFAULT true,
    "exit_enabled" BOOLEAN NOT NULL DEFAULT true,
    "operating_hours_json" JSONB,
    "status" "GateStatus" NOT NULL DEFAULT 'OPEN',
    "access_control_device_id" UUID,
    "assigned_guard_ids" TEXT[],
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "gates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "security_stations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "location_label" VARCHAR(160),
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "assigned_gate_ids" TEXT[],
    "equipment_json" JSONB,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "security_stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guard_profiles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "employee_id" UUID,
    "security_role" VARCHAR(60) NOT NULL,
    "assigned_property_id" UUID,
    "assigned_site_id" UUID,
    "eligible_gate_ids" TEXT[],
    "supervisor_id" UUID,
    "employment_type" VARCHAR(30) NOT NULL DEFAULT 'EMPLOYEE',
    "training_certifications_json" JSONB,
    "deployment_status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    "shift_eligibility_json" JSONB,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "guard_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guard_shifts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "gate_id" UUID,
    "guard_id" UUID NOT NULL,
    "supervisor_id" UUID,
    "shift_type" "GuardShiftType" NOT NULL,
    "shift_date" DATE NOT NULL,
    "start_time" TIME NOT NULL,
    "end_time" TIME NOT NULL,
    "break_minutes" INTEGER NOT NULL DEFAULT 60,
    "status" "GuardShiftStatus" NOT NULL DEFAULT 'SCHEDULED',
    "published_at" TIMESTAMP(3),
    "published_by" UUID,
    "actual_start_at" TIMESTAMP(3),
    "actual_end_at" TIMESTAMP(3),
    "late_minutes" INTEGER,
    "early_departure_minutes" INTEGER,
    "replacement_guard_id" UUID,
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "guard_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shift_handovers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "gate_id" UUID,
    "outgoing_guard_id" UUID NOT NULL,
    "incoming_guard_id" UUID NOT NULL,
    "shift_id" UUID,
    "handover_time" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pending_visitors" JSONB,
    "pending_deliveries" JSONB,
    "ongoing_incidents" JSONB,
    "unresolved_issues" JSONB,
    "equipment_status" JSONB,
    "access_control_status" JSONB,
    "patrol_status" JSONB,
    "keys_assets_json" JSONB,
    "outgoing_notes" TEXT,
    "incoming_acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "incoming_acknowledged_at" TIMESTAMP(3),
    "incoming_notes" TEXT,
    "supervisor_reviewed" BOOLEAN NOT NULL DEFAULT false,
    "supervisor_id" UUID,
    "supervisor_reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shift_handovers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patrols" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "site_id" UUID,
    "name" VARCHAR(120) NOT NULL,
    "patrol_type" "PatrolType" NOT NULL,
    "assigned_team_ids" TEXT[],
    "supervisor_id" UUID,
    "frequency_minutes" INTEGER,
    "start_window_start" TIME,
    "start_window_end" TIME,
    "priority" INTEGER NOT NULL DEFAULT 1,
    "expected_duration_minutes" INTEGER,
    "instructions" TEXT,
    "status" "PatrolStatus" NOT NULL DEFAULT 'SCHEDULED',
    "scheduled_start_at" TIMESTAMP(3),
    "actual_start_at" TIMESTAMP(3),
    "actual_end_at" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "patrols_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patrol_route_checkpoints" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "patrol_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "location_label" VARCHAR(160),
    "building_id" UUID,
    "floor_id" UUID,
    "zone_id" UUID,
    "qr_token" VARCHAR(80) NOT NULL,
    "nfc_tag_id" VARCHAR(80),
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "geofence_radius_meters" INTEGER,
    "sequence_order" INTEGER NOT NULL DEFAULT 0,
    "required_info_json" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patrol_route_checkpoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patrol_executions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "patrol_id" UUID NOT NULL,
    "guard_id" UUID NOT NULL,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "status" "PatrolStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "notes" TEXT,
    "issue_reported" BOOLEAN NOT NULL DEFAULT false,
    "issue_details" JSONB,
    "supervisor_reviewed" BOOLEAN NOT NULL DEFAULT false,
    "supervisor_id" UUID,
    "supervisor_reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patrol_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patrol_checkpoint_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "execution_id" UUID NOT NULL,
    "checkpoint_id" UUID NOT NULL,
    "guard_id" UUID NOT NULL,
    "scanned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "PatrolCheckpointStatus" NOT NULL DEFAULT 'COMPLETED',
    "notes" TEXT,
    "evidence_media_id" UUID,
    "offline_captured" BOOLEAN NOT NULL DEFAULT false,
    "local_timestamp" TIMESTAMP(3),
    "server_received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "verification_notes" TEXT,
    "idempotency_key" VARCHAR(120),

    CONSTRAINT "patrol_checkpoint_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_devices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "gate_id" UUID,
    "name" VARCHAR(120) NOT NULL,
    "deviceType" VARCHAR(40) NOT NULL,
    "provider" VARCHAR(60),
    "device_identifier" VARCHAR(120) NOT NULL,
    "connection_config" JSONB,
    "credentials_encrypted" JSONB,
    "webhook_secret_hash" VARCHAR(128),
    "status" VARCHAR(30) NOT NULL DEFAULT 'DISCONNECTED',
    "last_heartbeat_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "verified_by" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "access_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_policies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "policy_type" "AccessPolicyType" NOT NULL,
    "scope_entity_type" VARCHAR(40) NOT NULL,
    "scope_entity_id" UUID,
    "allowed_roles" VARCHAR(60)[],
    "time_windows_json" JSONB,
    "credential_requirements_json" JSONB,
    "visitor_pass_required" BOOLEAN NOT NULL DEFAULT false,
    "emergency_override_enabled" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "access_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "gate_id" UUID,
    "device_id" UUID,
    "person_id" UUID,
    "visitor_pass_id" UUID,
    "vehicle_id" UUID,
    "decision" "AccessDecision" NOT NULL,
    "policy_id" UUID,
    "reason_code" VARCHAR(60),
    "raw_event_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "access_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restricted_areas" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "areaType" VARCHAR(40) NOT NULL,
    "building_id" UUID,
    "floor_id" UUID,
    "zone_id" UUID,
    "access_policy_id" UUID,
    "description" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "restricted_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "security_incidents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "site_id" UUID,
    "building_id" UUID,
    "floor_id" UUID,
    "unit_id" UUID,
    "incident_number" VARCHAR(40) NOT NULL,
    "incident_category" "IncidentCategory" NOT NULL,
    "description" TEXT NOT NULL,
    "priority" "IncidentPriority" NOT NULL DEFAULT 'MEDIUM',
    "reported_by_id" UUID NOT NULL,
    "affected_person_ids" TEXT[],
    "occurrence_time" TIMESTAMP(3),
    "assigned_responder_id" UUID,
    "supervisor_id" UUID,
    "status" "IncidentStatus" NOT NULL DEFAULT 'REPORTED',
    "investigation_notes" TEXT,
    "closure_notes" TEXT,
    "resolved_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "closed_by" UUID,
    "reopened_at" TIMESTAMP(3),
    "reopened_by" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "security_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_timeline" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "incident_id" UUID NOT NULL,
    "eventType" VARCHAR(60) NOT NULL,
    "description" TEXT NOT NULL,
    "actor_id" UUID NOT NULL,
    "actor_role" VARCHAR(60),
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incident_timeline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_evidence" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "incident_id" UUID NOT NULL,
    "evidence_type" "EvidenceType" NOT NULL,
    "media_attachment_id" UUID,
    "file_hash" VARCHAR(128),
    "description" TEXT,
    "uploaded_by_id" UUID NOT NULL,
    "classification" VARCHAR(30) NOT NULL DEFAULT 'STANDARD',
    "access_restrictions_json" JSONB,
    "retention_category" VARCHAR(40),
    "verification_status" TEXT NOT NULL DEFAULT 'UNVERIFIED',
    "verification_notes" TEXT,
    "amendment_history_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incident_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emergency_alerts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "site_id" UUID,
    "emergency_type" "EmergencyType" NOT NULL,
    "triggered_by_id" UUID NOT NULL,
    "location_label" VARCHAR(160),
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "message" TEXT NOT NULL,
    "priority" "IncidentPriority" NOT NULL DEFAULT 'HIGH',
    "status" "EmergencyStatus" NOT NULL DEFAULT 'TRIGGERED',
    "acknowledged_by_id" UUID,
    "acknowledged_at" TIMESTAMP(3),
    "assigned_responder_id" UUID,
    "assigned_at" TIMESTAMP(3),
    "escalation_level" INTEGER NOT NULL DEFAULT 0,
    "escalated_to_ids" TEXT[],
    "escalated_at" TIMESTAMP(3),
    "resolved_at" TIMESTAMP(3),
    "resolved_by_id" UUID,
    "false_alarm_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "emergency_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "security_audit_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID,
    "event_type" "SecurityAuditEventType" NOT NULL,
    "description" TEXT NOT NULL,
    "actor_id" UUID NOT NULL,
    "actor_role" VARCHAR(60),
    "target_entity_type" VARCHAR(60),
    "target_entity_id" UUID,
    "old_values_json" JSONB,
    "new_values_json" JSONB,
    "ip_address" VARCHAR(64),
    "userAgent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "security_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "property_security_policies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID,
    "visitor_policy_json" JSONB NOT NULL,
    "gate_policy_json" JSONB NOT NULL,
    "patrol_policy_json" JSONB NOT NULL,
    "incident_policy_json" JSONB NOT NULL,
    "emergency_policy_json" JSONB NOT NULL,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "property_security_policies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "visitor_passes_qr_token_key" ON "visitor_passes"("qr_token");

-- CreateIndex
CREATE INDEX "visitor_passes_tenant_id_property_id_status_idx" ON "visitor_passes"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE INDEX "visitor_passes_tenant_id_property_id_valid_from_idx" ON "visitor_passes"("tenant_id", "property_id", "valid_from");

-- CreateIndex
CREATE INDEX "visitor_passes_tenant_id_unit_id_idx" ON "visitor_passes"("tenant_id", "unit_id");

-- CreateIndex
CREATE INDEX "visitor_passes_tenant_id_host_user_id_idx" ON "visitor_passes"("tenant_id", "host_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "visitor_passes_tenant_id_qr_token_key" ON "visitor_passes"("tenant_id", "qr_token");

-- CreateIndex
CREATE INDEX "walk_in_visitors_tenant_id_property_id_approval_status_idx" ON "walk_in_visitors"("tenant_id", "property_id", "approval_status");

-- CreateIndex
CREATE INDEX "walk_in_visitors_tenant_id_property_id_created_at_idx" ON "walk_in_visitors"("tenant_id", "property_id", "created_at");

-- CreateIndex
CREATE INDEX "deliveries_tenant_id_property_id_status_idx" ON "deliveries"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE INDEX "deliveries_tenant_id_property_id_arrival_at_idx" ON "deliveries"("tenant_id", "property_id", "arrival_at");

-- CreateIndex
CREATE INDEX "deliveries_tenant_id_unit_id_status_idx" ON "deliveries"("tenant_id", "unit_id", "status");

-- CreateIndex
CREATE INDEX "deliveries_tenant_id_recipient_user_id_idx" ON "deliveries"("tenant_id", "recipient_user_id");

-- CreateIndex
CREATE INDEX "service_visits_tenant_id_property_id_status_idx" ON "service_visits"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE INDEX "service_visits_tenant_id_property_id_entry_window_start_idx" ON "service_visits"("tenant_id", "property_id", "entry_window_start");

-- CreateIndex
CREATE INDEX "service_visits_tenant_id_vendor_id_idx" ON "service_visits"("tenant_id", "vendor_id");

-- CreateIndex
CREATE INDEX "service_visits_tenant_id_work_order_id_idx" ON "service_visits"("tenant_id", "work_order_id");

-- CreateIndex
CREATE INDEX "vehicles_tenant_id_property_id_unit_id_idx" ON "vehicles"("tenant_id", "property_id", "unit_id");

-- CreateIndex
CREATE INDEX "vehicles_tenant_id_owner_person_id_idx" ON "vehicles"("tenant_id", "owner_person_id");

-- CreateIndex
CREATE INDEX "vehicles_tenant_id_verification_status_idx" ON "vehicles"("tenant_id", "verification_status");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_tenant_id_registration_number_key" ON "vehicles"("tenant_id", "registration_number");

-- CreateIndex
CREATE INDEX "vehicle_access_logs_tenant_id_property_id_entry_at_idx" ON "vehicle_access_logs"("tenant_id", "property_id", "entry_at");

-- CreateIndex
CREATE INDEX "vehicle_access_logs_tenant_id_vehicle_id_idx" ON "vehicle_access_logs"("tenant_id", "vehicle_id");

-- CreateIndex
CREATE INDEX "vehicle_access_logs_tenant_id_gate_id_idx" ON "vehicle_access_logs"("tenant_id", "gate_id");

-- CreateIndex
CREATE INDEX "gates_tenant_id_property_id_status_idx" ON "gates"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "gates_tenant_id_property_id_code_key" ON "gates"("tenant_id", "property_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "security_stations_tenant_id_property_id_code_key" ON "security_stations"("tenant_id", "property_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "guard_profiles_user_id_key" ON "guard_profiles"("user_id");

-- CreateIndex
CREATE INDEX "guard_profiles_tenant_id_assigned_property_id_idx" ON "guard_profiles"("tenant_id", "assigned_property_id");

-- CreateIndex
CREATE INDEX "guard_profiles_tenant_id_supervisor_id_idx" ON "guard_profiles"("tenant_id", "supervisor_id");

-- CreateIndex
CREATE UNIQUE INDEX "guard_profiles_tenant_id_user_id_key" ON "guard_profiles"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "guard_shifts_tenant_id_property_id_shift_date_idx" ON "guard_shifts"("tenant_id", "property_id", "shift_date");

-- CreateIndex
CREATE INDEX "guard_shifts_tenant_id_guard_id_shift_date_idx" ON "guard_shifts"("tenant_id", "guard_id", "shift_date");

-- CreateIndex
CREATE INDEX "guard_shifts_tenant_id_gate_id_shift_date_idx" ON "guard_shifts"("tenant_id", "gate_id", "shift_date");

-- CreateIndex
CREATE INDEX "guard_shifts_tenant_id_status_shift_date_idx" ON "guard_shifts"("tenant_id", "status", "shift_date");

-- CreateIndex
CREATE INDEX "shift_handovers_tenant_id_property_id_handover_time_idx" ON "shift_handovers"("tenant_id", "property_id", "handover_time");

-- CreateIndex
CREATE INDEX "shift_handovers_tenant_id_outgoing_guard_id_idx" ON "shift_handovers"("tenant_id", "outgoing_guard_id");

-- CreateIndex
CREATE INDEX "shift_handovers_tenant_id_incoming_guard_id_idx" ON "shift_handovers"("tenant_id", "incoming_guard_id");

-- CreateIndex
CREATE INDEX "patrols_tenant_id_property_id_status_idx" ON "patrols"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE INDEX "patrols_tenant_id_supervisor_id_idx" ON "patrols"("tenant_id", "supervisor_id");

-- CreateIndex
CREATE UNIQUE INDEX "patrol_route_checkpoints_qr_token_key" ON "patrol_route_checkpoints"("qr_token");

-- CreateIndex
CREATE INDEX "patrol_route_checkpoints_tenant_id_property_id_idx" ON "patrol_route_checkpoints"("tenant_id", "property_id");

-- CreateIndex
CREATE UNIQUE INDEX "patrol_route_checkpoints_tenant_id_patrol_id_code_key" ON "patrol_route_checkpoints"("tenant_id", "patrol_id", "code");

-- CreateIndex
CREATE INDEX "patrol_executions_tenant_id_property_id_started_at_idx" ON "patrol_executions"("tenant_id", "property_id", "started_at");

-- CreateIndex
CREATE INDEX "patrol_executions_tenant_id_guard_id_started_at_idx" ON "patrol_executions"("tenant_id", "guard_id", "started_at");

-- CreateIndex
CREATE INDEX "patrol_executions_tenant_id_patrol_id_started_at_idx" ON "patrol_executions"("tenant_id", "patrol_id", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "patrol_checkpoint_events_idempotency_key_key" ON "patrol_checkpoint_events"("idempotency_key");

-- CreateIndex
CREATE INDEX "patrol_checkpoint_events_tenant_id_execution_id_idx" ON "patrol_checkpoint_events"("tenant_id", "execution_id");

-- CreateIndex
CREATE INDEX "patrol_checkpoint_events_tenant_id_checkpoint_id_scanned_at_idx" ON "patrol_checkpoint_events"("tenant_id", "checkpoint_id", "scanned_at");

-- CreateIndex
CREATE INDEX "patrol_checkpoint_events_tenant_id_guard_id_scanned_at_idx" ON "patrol_checkpoint_events"("tenant_id", "guard_id", "scanned_at");

-- CreateIndex
CREATE INDEX "access_devices_tenant_id_property_id_gate_id_idx" ON "access_devices"("tenant_id", "property_id", "gate_id");

-- CreateIndex
CREATE INDEX "access_devices_tenant_id_status_idx" ON "access_devices"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "access_policies_tenant_id_property_id_is_active_idx" ON "access_policies"("tenant_id", "property_id", "is_active");

-- CreateIndex
CREATE INDEX "access_policies_tenant_id_scope_entity_type_scope_entity_id_idx" ON "access_policies"("tenant_id", "scope_entity_type", "scope_entity_id");

-- CreateIndex
CREATE INDEX "access_events_tenant_id_property_id_created_at_idx" ON "access_events"("tenant_id", "property_id", "created_at");

-- CreateIndex
CREATE INDEX "access_events_tenant_id_person_id_created_at_idx" ON "access_events"("tenant_id", "person_id", "created_at");

-- CreateIndex
CREATE INDEX "access_events_tenant_id_gate_id_created_at_idx" ON "access_events"("tenant_id", "gate_id", "created_at");

-- CreateIndex
CREATE INDEX "access_events_tenant_id_decision_created_at_idx" ON "access_events"("tenant_id", "decision", "created_at");

-- CreateIndex
CREATE INDEX "restricted_areas_tenant_id_property_id_idx" ON "restricted_areas"("tenant_id", "property_id");

-- CreateIndex
CREATE INDEX "restricted_areas_tenant_id_access_policy_id_idx" ON "restricted_areas"("tenant_id", "access_policy_id");

-- CreateIndex
CREATE UNIQUE INDEX "security_incidents_incident_number_key" ON "security_incidents"("incident_number");

-- CreateIndex
CREATE INDEX "security_incidents_tenant_id_property_id_status_idx" ON "security_incidents"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE INDEX "security_incidents_tenant_id_property_id_priority_created_a_idx" ON "security_incidents"("tenant_id", "property_id", "priority", "created_at");

-- CreateIndex
CREATE INDEX "security_incidents_tenant_id_assigned_responder_id_status_idx" ON "security_incidents"("tenant_id", "assigned_responder_id", "status");

-- CreateIndex
CREATE INDEX "security_incidents_tenant_id_reported_by_id_created_at_idx" ON "security_incidents"("tenant_id", "reported_by_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "security_incidents_tenant_id_incident_number_key" ON "security_incidents"("tenant_id", "incident_number");

-- CreateIndex
CREATE INDEX "incident_timeline_tenant_id_incident_id_created_at_idx" ON "incident_timeline"("tenant_id", "incident_id", "created_at");

-- CreateIndex
CREATE INDEX "incident_evidence_tenant_id_incident_id_idx" ON "incident_evidence"("tenant_id", "incident_id");

-- CreateIndex
CREATE INDEX "incident_evidence_tenant_id_uploaded_by_id_idx" ON "incident_evidence"("tenant_id", "uploaded_by_id");

-- CreateIndex
CREATE INDEX "emergency_alerts_tenant_id_property_id_status_idx" ON "emergency_alerts"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE INDEX "emergency_alerts_tenant_id_property_id_priority_created_at_idx" ON "emergency_alerts"("tenant_id", "property_id", "priority", "created_at");

-- CreateIndex
CREATE INDEX "emergency_alerts_tenant_id_triggered_by_id_created_at_idx" ON "emergency_alerts"("tenant_id", "triggered_by_id", "created_at");

-- CreateIndex
CREATE INDEX "emergency_alerts_tenant_id_assigned_responder_id_status_idx" ON "emergency_alerts"("tenant_id", "assigned_responder_id", "status");

-- CreateIndex
CREATE INDEX "security_audit_events_tenant_id_property_id_created_at_idx" ON "security_audit_events"("tenant_id", "property_id", "created_at");

-- CreateIndex
CREATE INDEX "security_audit_events_tenant_id_actor_id_created_at_idx" ON "security_audit_events"("tenant_id", "actor_id", "created_at");

-- CreateIndex
CREATE INDEX "security_audit_events_tenant_id_event_type_created_at_idx" ON "security_audit_events"("tenant_id", "event_type", "created_at");

-- CreateIndex
CREATE INDEX "property_security_policies_tenant_id_property_id_idx" ON "property_security_policies"("tenant_id", "property_id");

-- CreateIndex
CREATE UNIQUE INDEX "property_security_policies_tenant_id_property_id_key" ON "property_security_policies"("tenant_id", "property_id");

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_invitation_id_fkey" FOREIGN KEY ("invitation_id") REFERENCES "visitor_invitations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_host_person_id_fkey" FOREIGN KEY ("host_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_host_user_id_fkey" FOREIGN KEY ("host_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_checked_in_by_fkey" FOREIGN KEY ("checked_in_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_checked_out_by_fkey" FOREIGN KEY ("checked_out_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "visitor_passes" ADD CONSTRAINT "visitor_passes_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_host_person_id_fkey" FOREIGN KEY ("host_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_host_user_id_fkey" FOREIGN KEY ("host_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_checked_in_by_fkey" FOREIGN KEY ("checked_in_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_checked_out_by_fkey" FOREIGN KEY ("checked_out_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "walk_in_visitors" ADD CONSTRAINT "walk_in_visitors_pass_id_fkey" FOREIGN KEY ("pass_id") REFERENCES "visitor_passes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_recipient_person_id_fkey" FOREIGN KEY ("recipient_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_handed_over_by_fkey" FOREIGN KEY ("handed_over_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_received_by_person_id_fkey" FOREIGN KEY ("received_by_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_approving_person_id_fkey" FOREIGN KEY ("approving_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_checked_in_by_fkey" FOREIGN KEY ("checked_in_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_visits" ADD CONSTRAINT "service_visits_checked_out_by_fkey" FOREIGN KEY ("checked_out_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_owner_person_id_fkey" FOREIGN KEY ("owner_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_owner_organisation_id_fkey" FOREIGN KEY ("owner_organisation_id") REFERENCES "organisations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_parking_space_id_fkey" FOREIGN KEY ("parking_space_id") REFERENCES "parking_spaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_access_logs" ADD CONSTRAINT "vehicle_access_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_access_logs" ADD CONSTRAINT "vehicle_access_logs_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_access_logs" ADD CONSTRAINT "vehicle_access_logs_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_access_logs" ADD CONSTRAINT "vehicle_access_logs_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_access_logs" ADD CONSTRAINT "vehicle_access_logs_driver_person_id_fkey" FOREIGN KEY ("driver_person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_access_logs" ADD CONSTRAINT "vehicle_access_logs_delivery_id_fkey" FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_access_logs" ADD CONSTRAINT "vehicle_access_logs_service_visit_id_fkey" FOREIGN KEY ("service_visit_id") REFERENCES "service_visits"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_access_logs" ADD CONSTRAINT "vehicle_access_logs_visitor_pass_id_fkey" FOREIGN KEY ("visitor_pass_id") REFERENCES "visitor_passes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_access_logs" ADD CONSTRAINT "vehicle_access_logs_manual_override_by_fkey" FOREIGN KEY ("manual_override_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gates" ADD CONSTRAINT "gates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gates" ADD CONSTRAINT "gates_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gates" ADD CONSTRAINT "gates_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "property_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gates" ADD CONSTRAINT "gates_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gates" ADD CONSTRAINT "gates_access_control_device_id_fkey" FOREIGN KEY ("access_control_device_id") REFERENCES "access_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_stations" ADD CONSTRAINT "security_stations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_stations" ADD CONSTRAINT "security_stations_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_profiles" ADD CONSTRAINT "guard_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_profiles" ADD CONSTRAINT "guard_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_profiles" ADD CONSTRAINT "guard_profiles_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_profiles" ADD CONSTRAINT "guard_profiles_assigned_property_id_fkey" FOREIGN KEY ("assigned_property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_profiles" ADD CONSTRAINT "guard_profiles_assigned_site_id_fkey" FOREIGN KEY ("assigned_site_id") REFERENCES "property_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_profiles" ADD CONSTRAINT "guard_profiles_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_shifts" ADD CONSTRAINT "guard_shifts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_shifts" ADD CONSTRAINT "guard_shifts_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_shifts" ADD CONSTRAINT "guard_shifts_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_shifts" ADD CONSTRAINT "guard_shifts_guard_id_fkey" FOREIGN KEY ("guard_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_shifts" ADD CONSTRAINT "guard_shifts_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guard_shifts" ADD CONSTRAINT "guard_shifts_replacement_guard_id_fkey" FOREIGN KEY ("replacement_guard_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_outgoing_guard_id_fkey" FOREIGN KEY ("outgoing_guard_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_incoming_guard_id_fkey" FOREIGN KEY ("incoming_guard_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "guard_shifts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrols" ADD CONSTRAINT "patrols_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrols" ADD CONSTRAINT "patrols_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrols" ADD CONSTRAINT "patrols_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "property_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrols" ADD CONSTRAINT "patrols_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_route_checkpoints" ADD CONSTRAINT "patrol_route_checkpoints_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_route_checkpoints" ADD CONSTRAINT "patrol_route_checkpoints_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_route_checkpoints" ADD CONSTRAINT "patrol_route_checkpoints_patrol_id_fkey" FOREIGN KEY ("patrol_id") REFERENCES "patrols"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_route_checkpoints" ADD CONSTRAINT "patrol_route_checkpoints_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_route_checkpoints" ADD CONSTRAINT "patrol_route_checkpoints_floor_id_fkey" FOREIGN KEY ("floor_id") REFERENCES "floors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_route_checkpoints" ADD CONSTRAINT "patrol_route_checkpoints_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "property_structure_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_executions" ADD CONSTRAINT "patrol_executions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_executions" ADD CONSTRAINT "patrol_executions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_executions" ADD CONSTRAINT "patrol_executions_patrol_id_fkey" FOREIGN KEY ("patrol_id") REFERENCES "patrols"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_executions" ADD CONSTRAINT "patrol_executions_guard_id_fkey" FOREIGN KEY ("guard_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_executions" ADD CONSTRAINT "patrol_executions_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_checkpoint_events" ADD CONSTRAINT "patrol_checkpoint_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_checkpoint_events" ADD CONSTRAINT "patrol_checkpoint_events_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_checkpoint_events" ADD CONSTRAINT "patrol_checkpoint_events_execution_id_fkey" FOREIGN KEY ("execution_id") REFERENCES "patrol_executions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_checkpoint_events" ADD CONSTRAINT "patrol_checkpoint_events_checkpoint_id_fkey" FOREIGN KEY ("checkpoint_id") REFERENCES "patrol_route_checkpoints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_checkpoint_events" ADD CONSTRAINT "patrol_checkpoint_events_guard_id_fkey" FOREIGN KEY ("guard_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patrol_checkpoint_events" ADD CONSTRAINT "patrol_checkpoint_events_evidence_media_id_fkey" FOREIGN KEY ("evidence_media_id") REFERENCES "media_attachments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_devices" ADD CONSTRAINT "access_devices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_devices" ADD CONSTRAINT "access_devices_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_devices" ADD CONSTRAINT "access_devices_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_devices" ADD CONSTRAINT "access_devices_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_policies" ADD CONSTRAINT "access_policies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_policies" ADD CONSTRAINT "access_policies_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "access_devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_visitor_pass_id_fkey" FOREIGN KEY ("visitor_pass_id") REFERENCES "visitor_passes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_events" ADD CONSTRAINT "access_events_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "access_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restricted_areas" ADD CONSTRAINT "restricted_areas_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restricted_areas" ADD CONSTRAINT "restricted_areas_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restricted_areas" ADD CONSTRAINT "restricted_areas_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restricted_areas" ADD CONSTRAINT "restricted_areas_floor_id_fkey" FOREIGN KEY ("floor_id") REFERENCES "floors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restricted_areas" ADD CONSTRAINT "restricted_areas_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "property_structure_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "restricted_areas" ADD CONSTRAINT "restricted_areas_access_policy_id_fkey" FOREIGN KEY ("access_policy_id") REFERENCES "access_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "property_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_floor_id_fkey" FOREIGN KEY ("floor_id") REFERENCES "floors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_reported_by_id_fkey" FOREIGN KEY ("reported_by_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_assigned_responder_id_fkey" FOREIGN KEY ("assigned_responder_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_incidents" ADD CONSTRAINT "security_incidents_reopened_by_fkey" FOREIGN KEY ("reopened_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_timeline" ADD CONSTRAINT "incident_timeline_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_timeline" ADD CONSTRAINT "incident_timeline_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "security_incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_timeline" ADD CONSTRAINT "incident_timeline_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_evidence" ADD CONSTRAINT "incident_evidence_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_evidence" ADD CONSTRAINT "incident_evidence_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "security_incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_evidence" ADD CONSTRAINT "incident_evidence_media_attachment_id_fkey" FOREIGN KEY ("media_attachment_id") REFERENCES "media_attachments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_evidence" ADD CONSTRAINT "incident_evidence_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_alerts" ADD CONSTRAINT "emergency_alerts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_alerts" ADD CONSTRAINT "emergency_alerts_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_alerts" ADD CONSTRAINT "emergency_alerts_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "property_sites"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_alerts" ADD CONSTRAINT "emergency_alerts_triggered_by_id_fkey" FOREIGN KEY ("triggered_by_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_alerts" ADD CONSTRAINT "emergency_alerts_acknowledged_by_id_fkey" FOREIGN KEY ("acknowledged_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_alerts" ADD CONSTRAINT "emergency_alerts_assigned_responder_id_fkey" FOREIGN KEY ("assigned_responder_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_alerts" ADD CONSTRAINT "emergency_alerts_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_audit_events" ADD CONSTRAINT "security_audit_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_audit_events" ADD CONSTRAINT "security_audit_events_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "security_audit_events" ADD CONSTRAINT "security_audit_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_security_policies" ADD CONSTRAINT "property_security_policies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_security_policies" ADD CONSTRAINT "property_security_policies_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "family_relationships_person_id_related_person_id_relationship_t" RENAME TO "family_relationships_person_id_related_person_id_relationsh_key";

-- RenameIndex
ALTER INDEX "guardian_relationships_guardian_id_dependent_id_relationship_ty" RENAME TO "guardian_relationships_guardian_id_dependent_id_relationshi_key";

-- RenameIndex
ALTER INDEX "occupancies_tenant_id_unit_id_person_id_tenancy_id_is_primary_o" RENAME TO "occupancies_tenant_id_unit_id_person_id_tenancy_id_is_prima_key";

-- RenameIndex
ALTER INDEX "owner_representatives_ownership_id_person_id_representative_sco" RENAME TO "owner_representatives_ownership_id_person_id_representative_key";

-- RenameIndex
ALTER INDEX "person_identity_references_person_id_document_type_document_num" RENAME TO "person_identity_references_person_id_document_type_document_key";


-- ==========================================
-- PROMPT 07 & PROMPT 08: RLS + FORCE RLS + CROSS-TENANT INTEGRITY TRIGGERS
-- ==========================================

-- 1. Enable + Force RLS on all tenant_id tables from Prompt 07 (12) + Prompt 08 (25)
DO $$
DECLARE
  tbl text;
  tenant_tables text[] := ARRAY[
    'people',
    'households',
    'household_members',
    'family_relationships',
    'guardian_relationships',
    'tenancies',
    'tenancy_parties',
    'ownerships',
    'owner_representatives',
    'occupancies',
    'move_requests',
    'occupancy_audit_events',
    'visitor_passes',
    'walk_in_visitors',
    'deliveries',
    'service_visits',
    'vehicles',
    'vehicle_access_logs',
    'gates',
    'security_stations',
    'guard_profiles',
    'guard_shifts',
    'shift_handovers',
    'patrols',
    'patrol_route_checkpoints',
    'patrol_executions',
    'patrol_checkpoint_events',
    'access_devices',
    'access_policies',
    'access_events',
    'restricted_areas',
    'security_incidents',
    'incident_timeline',
    'incident_evidence',
    'emergency_alerts',
    'security_audit_events',
    'property_security_policies'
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

-- 2. Enable + Force RLS on Prompt 07 person child tables (scoped via parent people.tenant_id)
DO $$
DECLARE
  tbl text;
  person_child_tables text[] := ARRAY[
    'person_contacts',
    'person_identity_references'
  ];
BEGIN
  FOREACH tbl IN ARRAY person_child_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY person_tenant_isolation_policy ON %I USING (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR EXISTS (
          SELECT 1 FROM "people" p
          WHERE p."id" = "person_id"
            AND p."tenant_id"::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
        )
      ) WITH CHECK (
        current_setting(''app.rls_bypass'', true) = ''true''
        OR EXISTS (
          SELECT 1 FROM "people" p
          WHERE p."id" = "person_id"
            AND p."tenant_id"::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')
        )
      )',
      tbl
    );
  END LOOP;
END $$;

ALTER TABLE "person_user_accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "person_user_accounts" FORCE ROW LEVEL SECURITY;
CREATE POLICY person_user_link_isolation_policy ON "person_user_accounts"
  USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR user_id::text = NULLIF(current_setting('app.current_user_id', true), '')
    OR EXISTS (
      SELECT 1 FROM "people" p
      WHERE p."id" = "person_id"
        AND p."tenant_id"::text = NULLIF(current_setting('app.current_tenant_id', true), '')
    )
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'true'
    OR EXISTS (
      SELECT 1 FROM "people" p
      WHERE p."id" = "person_id"
        AND p."tenant_id"::text = NULLIF(current_setting('app.current_tenant_id', true), '')
    )
  );

-- 3. Cross-tenant FK integrity triggers on Security Operations tables (SECURITY INVOKER, pinned search_path)
CREATE OR REPLACE FUNCTION "f360_check_visitor_security_tenant"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "properties" p WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on % (tenant_id=%)', TG_TABLE_NAME, NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."unit_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "units" u WHERE u."id" = NEW."unit_id" AND u."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant unit reference blocked on % (tenant_id=%)', TG_TABLE_NAME, NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."gate_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "gates" g WHERE g."id" = NEW."gate_id" AND g."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant gate reference blocked on % (tenant_id=%)', TG_TABLE_NAME, NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_visitor_pass_tenant"
  BEFORE INSERT OR UPDATE ON "visitor_passes"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_visitor_security_tenant"();

CREATE TRIGGER "trg_f360_walk_in_visitor_tenant"
  BEFORE INSERT OR UPDATE ON "walk_in_visitors"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_visitor_security_tenant"();

CREATE TRIGGER "trg_f360_delivery_tenant"
  BEFORE INSERT OR UPDATE ON "deliveries"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_visitor_security_tenant"();

CREATE OR REPLACE FUNCTION "f360_check_service_visit_tenant"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "properties" p WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on service_visits (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."vendor_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "vendors" v WHERE v."id" = NEW."vendor_id" AND v."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant vendor reference blocked on service_visits (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."work_order_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "work_orders" w WHERE w."id" = NEW."work_order_id" AND w."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant work_order reference blocked on service_visits (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."gate_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "gates" g WHERE g."id" = NEW."gate_id" AND g."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant gate reference blocked on service_visits (tenant_id=%)', NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_service_visit_tenant"
  BEFORE INSERT OR UPDATE ON "service_visits"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_service_visit_tenant"();

CREATE OR REPLACE FUNCTION "f360_check_incident_and_emergency_tenant"() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "properties" p WHERE p."id" = NEW."property_id" AND p."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant property reference blocked on % (tenant_id=%)', TG_TABLE_NAME, NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  IF NEW."site_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "property_sites" s WHERE s."id" = NEW."site_id" AND s."tenant_id" = NEW."tenant_id"
  ) THEN
    RAISE EXCEPTION 'Cross-tenant site reference blocked on % (tenant_id=%)', TG_TABLE_NAME, NEW."tenant_id" USING ERRCODE = '23503';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "trg_f360_security_incident_tenant"
  BEFORE INSERT OR UPDATE ON "security_incidents"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_incident_and_emergency_tenant"();

CREATE TRIGGER "trg_f360_emergency_alert_tenant"
  BEFORE INSERT OR UPDATE ON "emergency_alerts"
  FOR EACH ROW EXECUTE FUNCTION "f360_check_incident_and_emergency_tenant"();
