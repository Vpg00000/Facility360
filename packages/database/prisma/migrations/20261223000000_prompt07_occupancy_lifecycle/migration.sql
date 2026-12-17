-- CreateEnum
CREATE TYPE "PersonStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED', 'MERGED');
CREATE TYPE "HouseholdStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'DISSOLVED', 'TRANSFERRED');
CREATE TYPE "TenancyStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'PENDING_DOCUMENTS', 'APPROVED', 'SCHEDULED', 'ACTIVE', 'RENEWAL_PENDING', 'NOTICE_GIVEN', 'TERMINATION_PENDING', 'EXPIRED', 'TERMINATED', 'CANCELLED');
CREATE TYPE "TenancyType" AS ENUM ('RESIDENTIAL', 'COMMERCIAL', 'CORPORATE', 'STUDENT_ACCOMMODATION', 'STAFF_ACCOMMODATION', 'SERVICED_ACCOMMODATION', 'TEMPORARY_RENTAL', 'OTHER');
CREATE TYPE "OwnershipType" AS ENUM ('SOLE', 'JOINT_TENANTS', 'TENANTS_IN_COMMON', 'COMPANY', 'TRUST', 'OTHER');
CREATE TYPE "MoveRequestStatus" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
CREATE TYPE "MoveRequestType" AS ENUM ('MOVE_IN', 'MOVE_OUT', 'TRANSFER');
CREATE TYPE "OccupancyCategory" AS ENUM ('OWNER_OCCUPANT', 'TENANT_OCCUPANT', 'FAMILY_MEMBER', 'CO_TENANT', 'DEPENDENT', 'COMPANY_EMPLOYEE', 'STAFF_ACCOMMODATION', 'STUDENT', 'GUEST_EXTENDED_STAY', 'TEMPORARY_OCCUPANT', 'OTHER');
CREATE TYPE "OccupancyStatusDetail" AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'SCHEDULED', 'ACTIVE', 'TEMPORARILY_ABSENT', 'MOVE_OUT_PENDING', 'ENDED', 'CANCELLED');
CREATE TYPE "RepresentativeScope" AS ENUM ('FULL_MANAGEMENT', 'FINANCIAL_ONLY', 'MAINTENANCE_ONLY', 'VISITOR_MANAGEMENT', 'LIMITED');

-- CreateTable
CREATE TABLE "people" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "preferred_name" VARCHAR(120),
    "date_of_birth" TIMESTAMP(3),
    "gender" VARCHAR(20),
    "profile_photo_key" VARCHAR(300),
    "status" "PersonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "people_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "person_contacts" (
    "id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "contact_type" VARCHAR(30) NOT NULL,
    "value" VARCHAR(255) NOT NULL,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMP(3),
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "preference_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "person_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "person_identity_references" (
    "id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "document_type" VARCHAR(50) NOT NULL,
    "document_number" VARCHAR(80) NOT NULL,
    "issuing_authority" VARCHAR(120),
    "expiry_date" TIMESTAMP(3),
    "media_attachment_id" UUID,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMP(3),
    "verified_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "person_identity_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "person_user_accounts" (
    "id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "linked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "linked_by" UUID NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "person_user_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "households" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "display_label" VARCHAR(120),
    "status" "HouseholdStatus" NOT NULL DEFAULT 'ACTIVE',
    "primary_contact_id" UUID,
    "emergency_contact_id" UUID,
    "settings_json" JSONB,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "households_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "household_members" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "household_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "relationship" VARCHAR(50) NOT NULL,
    "member_type" VARCHAR(30) NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
    "start_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "end_date" TIMESTAMP(3),
    "is_primary_contact" BOOLEAN NOT NULL DEFAULT false,
    "is_emergency_contact" BOOLEAN NOT NULL DEFAULT false,
    "is_guardian" BOOLEAN NOT NULL DEFAULT false,
    "can_invite_visitors" BOOLEAN NOT NULL DEFAULT false,
    "can_book_amenities" BOOLEAN NOT NULL DEFAULT false,
    "can_view_dues" BOOLEAN NOT NULL DEFAULT false,
    "can_pay_maintenance" BOOLEAN NOT NULL DEFAULT false,
    "delegated_permissions" JSONB,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "household_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_relationships" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "related_person_id" UUID NOT NULL,
    "relationship_type" VARCHAR(50) NOT NULL,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMP(3),
    "verified_by" UUID,
    "valid_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_to" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "family_relationships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "guardian_relationships" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "guardian_id" UUID NOT NULL,
    "dependent_id" UUID NOT NULL,
    "relationship_type" VARCHAR(50) NOT NULL,
    "authority_scope" JSONB,
    "valid_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_to" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "approved_by" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guardian_relationships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenancies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "tenancy_type" "TenancyType" NOT NULL,
    "status" "TenancyStatus" NOT NULL DEFAULT 'DRAFT',
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "notice_date" TIMESTAMP(3),
    "approved_occupant_count" INTEGER,
    "rent_amount" DECIMAL(12,2),
    "rent_frequency" VARCHAR(20),
    "deposit_amount" DECIMAL(12,2),
    "deposit_reference" VARCHAR(80),
    "agreement_reference" VARCHAR(120),
    "document_keys" JSONB,
    "responsible_manager_id" UUID,
    "approved_by" UUID,
    "approved_at" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "tenancies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenancy_parties" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "tenancy_id" UUID NOT NULL,
    "person_id" UUID,
    "organisation_id" UUID,
    "party_role" VARCHAR(30) NOT NULL,
    "is_primary_contact" BOOLEAN NOT NULL DEFAULT false,
    "emergency_contact_id" UUID,
    "share_percentage" DECIMAL(5,2),
    "liability_limit" DECIMAL(12,2),
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenancy_parties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ownerships" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID,
    "unit_id" UUID,
    "person_id" UUID,
    "organisation_id" UUID,
    "ownership_type" "OwnershipType" NOT NULL,
    "share_percentage" DECIMAL(5,2) NOT NULL DEFAULT 100.0,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "document_keys" JSONB,
    "legal_entity_name" VARCHAR(200),
    "registration_number" VARCHAR(80),
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ownerships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "owner_representatives" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ownership_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "representative_scope" "RepresentativeScope" NOT NULL,
    "scope_details" JSONB,
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_to" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "approved_by" UUID,
    "approved_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "owner_representatives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "occupancies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "space_id" UUID,
    "person_id" UUID NOT NULL,
    "tenancy_id" UUID,
    "ownership_id" UUID,
    "occupancy_category" "OccupancyCategory" NOT NULL,
    "status" "OccupancyStatusDetail" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "is_primary_occupant" BOOLEAN NOT NULL DEFAULT false,
    "move_in_date" TIMESTAMP(3),
    "move_out_date" TIMESTAMP(3),
    "approved_by" UUID,
    "approved_at" TIMESTAMP(3),
    "approval_reference" VARCHAR(80),
    "delegated_permissions" JSONB,
    "household_id" UUID,
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "occupancies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "move_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "occupancy_id" UUID,
    "person_id" UUID NOT NULL,
    "request_type" "MoveRequestType" NOT NULL,
    "status" "MoveRequestStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "requested_move_date" TIMESTAMP(3) NOT NULL,
    "approved_move_date" TIMESTAMP(3),
    "reason" TEXT,
    "handover_checklist" JSONB,
    "inspection_required" BOOLEAN NOT NULL DEFAULT false,
    "inspection_completed" BOOLEAN NOT NULL DEFAULT false,
    "inspection_notes" TEXT,
    "approved_by" UUID,
    "approved_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "completed_at" TIMESTAMP(3),
    "completed_by" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "move_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "occupancy_audit_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "event_type" VARCHAR(50) NOT NULL,
    "event_description" TEXT NOT NULL,
    "old_values" JSONB,
    "new_values" JSONB,
    "actor_id" UUID NOT NULL,
    "actor_role" VARCHAR(60),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "occupancy_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "people_tenant_id_status_idx" ON "people"("tenant_id", "status");
CREATE INDEX "people_tenant_id_full_name_idx" ON "people"("tenant_id", "full_name");

-- CreateIndex
CREATE UNIQUE INDEX "person_contacts_person_id_contact_type_value_key" ON "person_contacts"("person_id", "contact_type", "value");
CREATE INDEX "person_contacts_person_id_contact_type_idx" ON "person_contacts"("person_id", "contact_type");

-- CreateIndex
CREATE UNIQUE INDEX "person_identity_references_person_id_document_type_document_number_key" ON "person_identity_references"("person_id", "document_type", "document_number");
CREATE INDEX "person_identity_references_person_id_is_verified_idx" ON "person_identity_references"("person_id", "is_verified");

-- CreateIndex
CREATE UNIQUE INDEX "person_user_accounts_person_id_key" ON "person_user_accounts"("person_id");
CREATE UNIQUE INDEX "person_user_accounts_user_id_key" ON "person_user_accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "households_tenant_id_unit_id_name_key" ON "households"("tenant_id", "unit_id", "name");
CREATE INDEX "households_tenant_id_property_id_status_idx" ON "households"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "household_members_household_id_person_id_key" ON "household_members"("household_id", "person_id");
CREATE INDEX "household_members_tenant_id_household_id_status_idx" ON "household_members"("tenant_id", "household_id", "status");
CREATE INDEX "household_members_tenant_id_person_id_status_idx" ON "household_members"("tenant_id", "person_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "family_relationships_person_id_related_person_id_relationship_type_key" ON "family_relationships"("person_id", "related_person_id", "relationship_type");
CREATE INDEX "family_relationships_tenant_id_person_id_idx" ON "family_relationships"("tenant_id", "person_id");
CREATE INDEX "family_relationships_tenant_id_related_person_id_idx" ON "family_relationships"("tenant_id", "related_person_id");

-- CreateIndex
CREATE UNIQUE INDEX "guardian_relationships_guardian_id_dependent_id_relationship_type_key" ON "guardian_relationships"("guardian_id", "dependent_id", "relationship_type");
CREATE INDEX "guardian_relationships_tenant_id_guardian_id_is_active_idx" ON "guardian_relationships"("tenant_id", "guardian_id", "is_active");
CREATE INDEX "guardian_relationships_tenant_id_dependent_id_is_active_idx" ON "guardian_relationships"("tenant_id", "dependent_id", "is_active");

-- CreateIndex
CREATE INDEX "tenancies_tenant_id_property_id_status_idx" ON "tenancies"("tenant_id", "property_id", "status");
CREATE INDEX "tenancies_tenant_id_unit_id_status_idx" ON "tenancies"("tenant_id", "unit_id", "status");
CREATE INDEX "tenancies_tenant_id_start_date_end_date_idx" ON "tenancies"("tenant_id", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "tenancy_parties_tenant_id_tenancy_id_idx" ON "tenancy_parties"("tenant_id", "tenancy_id");
CREATE INDEX "tenancy_parties_tenant_id_person_id_idx" ON "tenancy_parties"("tenant_id", "person_id");

-- CreateIndex
CREATE INDEX "ownerships_tenant_id_property_id_unit_id_is_current_idx" ON "ownerships"("tenant_id", "property_id", "unit_id", "is_current");
CREATE INDEX "ownerships_tenant_id_person_id_is_current_idx" ON "ownerships"("tenant_id", "person_id", "is_current");
CREATE INDEX "ownerships_tenant_id_organisation_id_is_current_idx" ON "ownerships"("tenant_id", "organisation_id", "is_current");

-- CreateIndex
CREATE UNIQUE INDEX "owner_representatives_ownership_id_person_id_representative_scope_key" ON "owner_representatives"("ownership_id", "person_id", "representative_scope");
CREATE INDEX "owner_representatives_tenant_id_ownership_id_is_active_idx" ON "owner_representatives"("tenant_id", "ownership_id", "is_active");
CREATE INDEX "owner_representatives_tenant_id_person_id_is_active_idx" ON "owner_representatives"("tenant_id", "person_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "occupancies_tenant_id_unit_id_person_id_tenancy_id_is_primary_occupant_key" ON "occupancies"("tenant_id", "unit_id", "person_id", "tenancy_id", "is_primary_occupant");
CREATE INDEX "occupancies_tenant_id_property_id_status_idx" ON "occupancies"("tenant_id", "property_id", "status");
CREATE INDEX "occupancies_tenant_id_unit_id_status_idx" ON "occupancies"("tenant_id", "unit_id", "status");
CREATE INDEX "occupancies_tenant_id_person_id_status_idx" ON "occupancies"("tenant_id", "person_id", "status");
CREATE INDEX "occupancies_tenant_id_tenancy_id_status_idx" ON "occupancies"("tenant_id", "tenancy_id", "status");

-- CreateIndex
CREATE INDEX "move_requests_tenant_id_property_id_status_idx" ON "move_requests"("tenant_id", "property_id", "status");
CREATE INDEX "move_requests_tenant_id_unit_id_status_idx" ON "move_requests"("tenant_id", "unit_id", "status");
CREATE INDEX "move_requests_tenant_id_person_id_status_idx" ON "move_requests"("tenant_id", "person_id", "status");

-- CreateIndex
CREATE INDEX "occupancy_audit_events_tenant_id_property_id_created_at_idx" ON "occupancy_audit_events"("tenant_id", "property_id", "created_at");
CREATE INDEX "occupancy_audit_events_tenant_id_person_id_created_at_idx" ON "occupancy_audit_events"("tenant_id", "person_id", "created_at");
CREATE INDEX "occupancy_audit_events_tenant_id_event_type_created_at_idx" ON "occupancy_audit_events"("tenant_id", "event_type", "created_at");

-- AddForeignKey
ALTER TABLE "people" ADD CONSTRAINT "people_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_contacts" ADD CONSTRAINT "person_contacts_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_identity_references" ADD CONSTRAINT "person_identity_references_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_user_accounts" ADD CONSTRAINT "person_user_accounts_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "person_user_accounts" ADD CONSTRAINT "person_user_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "households" ADD CONSTRAINT "households_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "households" ADD CONSTRAINT "households_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "households" ADD CONSTRAINT "households_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "households" ADD CONSTRAINT "households_primary_contact_id_fkey" FOREIGN KEY ("primary_contact_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "households" ADD CONSTRAINT "households_emergency_contact_id_fkey" FOREIGN KEY ("emergency_contact_id") REFERENCES "people"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "household_members" ADD CONSTRAINT "household_members_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "family_relationships" ADD CONSTRAINT "family_relationships_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "family_relationships" ADD CONSTRAINT "family_relationships_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "family_relationships" ADD CONSTRAINT "family_relationships_related_person_id_fkey" FOREIGN KEY ("related_person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "guardian_relationships" ADD CONSTRAINT "guardian_relationships_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "guardian_relationships" ADD CONSTRAINT "guardian_relationships_guardian_id_fkey" FOREIGN KEY ("guardian_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "guardian_relationships" ADD CONSTRAINT "guardian_relationships_dependent_id_fkey" FOREIGN KEY ("dependent_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenancies" ADD CONSTRAINT "tenancies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tenancies" ADD CONSTRAINT "tenancies_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tenancies" ADD CONSTRAINT "tenancies_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenancy_parties" ADD CONSTRAINT "tenancy_parties_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tenancy_parties" ADD CONSTRAINT "tenancy_parties_tenancy_id_fkey" FOREIGN KEY ("tenancy_id") REFERENCES "tenancies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tenancy_parties" ADD CONSTRAINT "tenancy_parties_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tenancy_parties" ADD CONSTRAINT "tenancy_parties_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ownerships" ADD CONSTRAINT "ownerships_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ownerships" ADD CONSTRAINT "ownerships_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ownerships" ADD CONSTRAINT "ownerships_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ownerships" ADD CONSTRAINT "ownerships_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ownerships" ADD CONSTRAINT "ownerships_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "owner_representatives" ADD CONSTRAINT "owner_representatives_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "owner_representatives" ADD CONSTRAINT "owner_representatives_ownership_id_fkey" FOREIGN KEY ("ownership_id") REFERENCES "ownerships"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "owner_representatives" ADD CONSTRAINT "owner_representatives_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "property_spaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_tenancy_id_fkey" FOREIGN KEY ("tenancy_id") REFERENCES "tenancies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_ownership_id_fkey" FOREIGN KEY ("ownership_id") REFERENCES "ownerships"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "occupancies" ADD CONSTRAINT "occupancies_household_id_fkey" FOREIGN KEY ("household_id") REFERENCES "households"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "move_requests" ADD CONSTRAINT "move_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "move_requests" ADD CONSTRAINT "move_requests_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "move_requests" ADD CONSTRAINT "move_requests_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "move_requests" ADD CONSTRAINT "move_requests_occupancy_id_fkey" FOREIGN KEY ("occupancy_id") REFERENCES "occupancies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "move_requests" ADD CONSTRAINT "move_requests_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "occupancy_audit_events" ADD CONSTRAINT "occupancy_audit_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "occupancy_audit_events" ADD CONSTRAINT "occupancy_audit_events_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "occupancy_audit_events" ADD CONSTRAINT "occupancy_audit_events_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "occupancy_audit_events" ADD CONSTRAINT "occupancy_audit_events_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: Create Person records for existing Users with PropertyOccupancy
DO $$
DECLARE
    occ RECORD;
    new_person_id UUID;
    user_profile RECORD;
BEGIN
    FOR occ IN SELECT * FROM "property_occupancies" WHERE "is_active" = true LOOP
        -- Get user profile
        SELECT "full_name" INTO user_profile FROM "user_profiles" WHERE "user_id" = occ."user_id" LIMIT 1;
        
        -- Check if person already linked to this user
        SELECT "person_id" INTO new_person_id FROM "person_user_accounts" WHERE "user_id" = occ."user_id" LIMIT 1;
        
        IF new_person_id IS NULL THEN
            -- Create new person
            new_person_id := gen_random_uuid();
            INSERT INTO "people" ("id", "tenant_id", "full_name", "status", "created_at", "updated_at")
            VALUES (new_person_id, occ."tenant_id", COALESCE(user_profile."full_name", 'Unknown'), 'ACTIVE'::"PersonStatus", NOW(), NOW());
            
            -- Link to user account
            INSERT INTO "person_user_accounts" ("id", "person_id", "user_id", "linked_by", "is_primary")
            VALUES (gen_random_uuid(), new_person_id, occ."user_id", occ."user_id", true);
        END IF;
        
        -- Create primary contact if email exists
        IF (SELECT "email" FROM "users" WHERE "id" = occ."user_id") IS NOT NULL THEN
            INSERT INTO "person_contacts" ("id", "person_id", "contact_type", "value", "is_verified", "is_primary", "preference_order", "created_at", "updated_at")
            SELECT gen_random_uuid(), new_person_id, 'PRIMARY_EMAIL', "email", "email_verified", true, 0, NOW(), NOW()
            FROM "users" WHERE "id" = occ."user_id" AND "email" IS NOT NULL
            ON CONFLICT DO NOTHING;
        END IF;
        
        -- Create primary contact if phone exists
        IF (SELECT "phone" FROM "users" WHERE "id" = occ."user_id") IS NOT NULL THEN
            INSERT INTO "person_contacts" ("id", "person_id", "contact_type", "value", "is_verified", "is_primary", "preference_order", "created_at", "updated_at")
            SELECT gen_random_uuid(), new_person_id, 'PRIMARY_PHONE', "phone", "phone_verified", false, 1, NOW(), NOW()
            FROM "users" WHERE "id" = occ."user_id" AND "phone" IS NOT NULL
            ON CONFLICT DO NOTHING;
        END IF;
        
        -- Create occupancy record
        INSERT INTO "occupancies" (
            "id", "tenant_id", "property_id", "unit_id", "person_id", 
            "occupancy_category", "status", "is_primary_occupant", 
            "move_in_date", "created_by", "created_at", "updated_at"
        ) VALUES (
            gen_random_uuid(), occ."tenant_id", occ."property_id", occ."unit_id", new_person_id,
            CASE occ."occupancy_role"
                WHEN 'OWNER' THEN 'OWNER_OCCUPANT'
                WHEN 'TENANT' THEN 'TENANT_OCCUPANT'
                WHEN 'RESIDENT' THEN 'TENANT_OCCUPANT'
                WHEN 'FAMILY_MEMBER' THEN 'FAMILY_MEMBER'
                WHEN 'OFFICE_EMPLOYEE' THEN 'COMPANY_EMPLOYEE'
                ELSE 'OTHER'
            END::"OccupancyCategory",
            'ACTIVE'::"OccupancyStatusDetail",
            true,
            occ."move_in_date",
            occ."user_id",
            NOW(), NOW()
        ) ON CONFLICT DO NOTHING;
        
        -- Create household if doesn't exist
        IF NOT EXISTS (SELECT 1 FROM "households" WHERE "tenant_id" = occ."tenant_id" AND "unit_id" = occ."unit_id") THEN
            INSERT INTO "households" ("id", "tenant_id", "property_id", "unit_id", "name", "status", "primary_contact_id", "created_by", "created_at", "updated_at")
            VALUES (gen_random_uuid(), occ."tenant_id", occ."property_id", occ."unit_id", 'Household ' || occ."unit_id", 'ACTIVE'::"HouseholdStatus", new_person_id, occ."user_id", NOW(), NOW());
        END IF;
        
        -- Add person to household
        INSERT INTO "household_members" ("id", "tenant_id", "household_id", "person_id", "relationship", "member_type", "status", "is_primary_contact", "is_emergency_contact", "is_guardian", "created_by", "created_at", "updated_at")
        SELECT gen_random_uuid(), h."tenant_id", h."id", new_person_id, 'PRIMARY', 'PRIMARY', 'ACTIVE', true, false, false, occ."user_id", NOW(), NOW()
        FROM "households" h WHERE h."tenant_id" = occ."tenant_id" AND h."unit_id" = occ."unit_id"
        ON CONFLICT DO NOTHING;
        
    END LOOP;
END $$;