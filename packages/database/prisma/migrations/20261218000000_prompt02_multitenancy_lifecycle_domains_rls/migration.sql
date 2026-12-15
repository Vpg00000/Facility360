-- CreateEnum
CREATE TYPE "KycDocumentType" AS ENUM ('CERTIFICATE_OF_INCORPORATION', 'PARTNERSHIP_LLP_DEED', 'GST_CERTIFICATE', 'PAN_CARD', 'SOCIETY_REGISTRATION', 'AUTHORISATION_LETTER', 'REGISTERED_ADDRESS_PROOF', 'OTHER');

-- CreateEnum
CREATE TYPE "KycDocumentStatus" AS ENUM ('PENDING_REVIEW', 'ACTION_REQUIRED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TenantDomainType" AS ENUM ('PLATFORM', 'TENANT_SUBDOMAIN', 'CUSTOM_DOMAIN');

-- CreateEnum
CREATE TYPE "DomainVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'ACTIVE', 'FAILED', 'BLOCKED', 'DISABLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MediaCategory" ADD VALUE 'ORG_KYC_DOCUMENT';
ALTER TYPE "MediaCategory" ADD VALUE 'ORG_BRANDING';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OrgStatus" ADD VALUE 'DRAFT';
ALTER TYPE "OrgStatus" ADD VALUE 'PENDING_VERIFICATION';
ALTER TYPE "OrgStatus" ADD VALUE 'UNDER_REVIEW';
ALTER TYPE "OrgStatus" ADD VALUE 'ACTION_REQUIRED';
ALTER TYPE "OrgStatus" ADD VALUE 'APPROVED';
ALTER TYPE "OrgStatus" ADD VALUE 'REJECTED';
ALTER TYPE "OrgStatus" ADD VALUE 'EXPIRED';
ALTER TYPE "OrgStatus" ADD VALUE 'CLOSURE_REQUESTED';
ALTER TYPE "OrgStatus" ADD VALUE 'CLOSED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OrgType" ADD VALUE 'PROPERTY_MANAGEMENT';
ALTER TYPE "OrgType" ADD VALUE 'CONDO_ASSOCIATION';
ALTER TYPE "OrgType" ADD VALUE 'LANDLORD';
ALTER TYPE "OrgType" ADD VALUE 'OFFICE_CAMPUS';
ALTER TYPE "OrgType" ADD VALUE 'HEALTHCARE';
ALTER TYPE "OrgType" ADD VALUE 'EDUCATION';
ALTER TYPE "OrgType" ADD VALUE 'INDUSTRIAL_MANUFACTURING';
ALTER TYPE "OrgType" ADD VALUE 'WAREHOUSE_LOGISTICS';
ALTER TYPE "OrgType" ADD VALUE 'RETAIL_MALL';
ALTER TYPE "OrgType" ADD VALUE 'GOVERNMENT_PUBLIC';
ALTER TYPE "OrgType" ADD VALUE 'OTHER';

-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "branch_id" UUID,
ADD COLUMN     "business_unit_id" UUID,
ADD COLUMN     "org_department_id" UUID;

-- AlterTable
ALTER TABLE "organisation_invitations" ADD COLUMN     "business_unit_id" UUID,
ADD COLUMN     "department_id" UUID,
ADD COLUMN     "last_sent_at" TIMESTAMP(3),
ADD COLUMN     "resend_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "revoked_at" TIMESTAMP(3),
ADD COLUMN     "scope_type" "ScopeType",
ADD COLUMN     "unit_id" UUID;

-- AlterTable
ALTER TABLE "organisations" ADD COLUMN     "business_type" VARCHAR(80),
ADD COLUMN     "closed_at" TIMESTAMP(3),
ADD COLUMN     "closure_reason" TEXT,
ADD COLUMN     "closure_requested_at" TIMESTAMP(3),
ADD COLUMN     "closure_requested_by" UUID,
ADD COLUMN     "contact_person_name" VARCHAR(120),
ADD COLUMN     "date_format" VARCHAR(32) NOT NULL DEFAULT 'DD/MM/YYYY',
ADD COLUMN     "description" TEXT,
ADD COLUMN     "display_name" VARCHAR(160),
ADD COLUMN     "expected_property_count" INTEGER,
ADD COLUMN     "expected_user_count" INTEGER,
ADD COLUMN     "kyc_status" VARCHAR(32) NOT NULL DEFAULT 'NOT_SUBMITTED',
ADD COLUMN     "number_format" VARCHAR(32) NOT NULL DEFAULT 'en-IN',
ADD COLUMN     "official_email" VARCHAR(255),
ADD COLUMN     "official_phone" VARCHAR(30),
ADD COLUMN     "operational_address_json" JSONB,
ADD COLUMN     "operational_scale" VARCHAR(60),
ADD COLUMN     "registered_address_json" JSONB,
ADD COLUMN     "registration_number" VARCHAR(80),
ADD COLUMN     "retention_until" TIMESTAMP(3),
ADD COLUMN     "time_format" VARCHAR(16) NOT NULL DEFAULT '24h',
ADD COLUMN     "verified_at" TIMESTAMP(3),
ADD COLUMN     "verified_by" UUID,
ADD COLUMN     "website" VARCHAR(255);

-- AlterTable
ALTER TABLE "properties" ADD COLUMN     "branch_id" UUID,
ADD COLUMN     "business_unit_id" UUID;

-- AlterTable
ALTER TABLE "property_portfolios" ADD COLUMN     "code" VARCHAR(40),
ADD COLUMN     "description" VARCHAR(300),
ADD COLUMN     "region" VARCHAR(80);

-- AlterTable
ALTER TABLE "user_sessions" ADD COLUMN     "active_tenant_id" UUID;

-- CreateTable
CREATE TABLE "business_units" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "head_user_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "business_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organisation_branches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "business_unit_id" UUID,
    "name" VARCHAR(150) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "address_line1" VARCHAR(200),
    "city" VARCHAR(80),
    "state" VARCHAR(80),
    "country" VARCHAR(80) NOT NULL DEFAULT 'India',
    "postal_code" VARCHAR(16),
    "is_headquarters" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "organisation_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organisation_departments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "business_unit_id" UUID,
    "branch_id" UUID,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "head_user_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "organisation_departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_domains" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "domain" VARCHAR(253) NOT NULL,
    "domain_type" "TenantDomainType" NOT NULL,
    "verification_status" "DomainVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "verification_token_hash" VARCHAR(64),
    "dns_record_name" VARCHAR(255),
    "dns_record_hint" VARCHAR(120),
    "verification_expires_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "last_checked_at" TIMESTAMP(3),
    "last_error" VARCHAR(500),
    "ssl_status" VARCHAR(32) NOT NULL DEFAULT 'NOT_PROVISIONED',
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "activated_at" TIMESTAMP(3),
    "deactivated_at" TIMESTAMP(3),
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_domains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organisation_kyc_documents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "doc_type" "KycDocumentType" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "media_attachment_id" UUID,
    "object_key" VARCHAR(255),
    "file_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "status" "KycDocumentStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMP(3),
    "review_notes" TEXT,
    "rejection_reason" TEXT,
    "uploaded_by" UUID,
    "expires_at" TIMESTAMP(3),
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organisation_kyc_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organisation_lifecycle_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "from_status" "OrgStatus",
    "to_status" "OrgStatus" NOT NULL,
    "actor_id" UUID,
    "reason" TEXT,
    "reference_code" VARCHAR(80),
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organisation_lifecycle_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organisation_registration_drafts" (
    "id" UUID NOT NULL,
    "draft_token_hash" VARCHAR(64) NOT NULL,
    "organisation_name" VARCHAR(160),
    "slug" VARCHAR(80),
    "org_type" "OrgType",
    "owner_email" VARCHAR(255),
    "payload_json" JSONB NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "email_verification_hash" VARCHAR(64),
    "verification_expires_at" TIMESTAMP(3),
    "submitted_org_id" UUID,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organisation_registration_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "business_units_tenant_id_is_active_idx" ON "business_units"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "business_units_tenant_id_code_key" ON "business_units"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "organisation_branches_tenant_id_business_unit_id_idx" ON "organisation_branches"("tenant_id", "business_unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "organisation_branches_tenant_id_code_key" ON "organisation_branches"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "organisation_departments_tenant_id_business_unit_id_idx" ON "organisation_departments"("tenant_id", "business_unit_id");

-- CreateIndex
CREATE UNIQUE INDEX "organisation_departments_tenant_id_code_key" ON "organisation_departments"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_domains_domain_key" ON "tenant_domains"("domain");

-- CreateIndex
CREATE INDEX "tenant_domains_tenant_id_verification_status_idx" ON "tenant_domains"("tenant_id", "verification_status");

-- CreateIndex
CREATE INDEX "organisation_kyc_documents_tenant_id_status_idx" ON "organisation_kyc_documents"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "organisation_lifecycle_events_tenant_id_created_at_idx" ON "organisation_lifecycle_events"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "organisation_registration_drafts_draft_token_hash_key" ON "organisation_registration_drafts"("draft_token_hash");

-- CreateIndex
CREATE INDEX "organisation_registration_drafts_owner_email_idx" ON "organisation_registration_drafts"("owner_email");

-- CreateIndex
CREATE INDEX "properties_tenant_id_business_unit_id_idx" ON "properties"("tenant_id", "business_unit_id");

-- AddForeignKey
ALTER TABLE "business_units" ADD CONSTRAINT "business_units_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organisation_branches" ADD CONSTRAINT "organisation_branches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organisation_branches" ADD CONSTRAINT "organisation_branches_business_unit_id_fkey" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organisation_departments" ADD CONSTRAINT "organisation_departments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organisation_departments" ADD CONSTRAINT "organisation_departments_business_unit_id_fkey" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organisation_departments" ADD CONSTRAINT "organisation_departments_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "organisation_branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_domains" ADD CONSTRAINT "tenant_domains_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organisation_kyc_documents" ADD CONSTRAINT "organisation_kyc_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organisation_lifecycle_events" ADD CONSTRAINT "organisation_lifecycle_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_business_unit_id_fkey" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "properties" ADD CONSTRAINT "properties_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "organisation_branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_business_unit_id_fkey" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "organisation_branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_org_department_id_fkey" FOREIGN KEY ("org_department_id") REFERENCES "organisation_departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ============================================================================
-- Backfill tenant_id on access_scopes from parent user_role_assignments
-- ============================================================================
UPDATE "access_scopes" s
SET "tenant_id" = ura."tenant_id"
FROM "user_role_assignments" ura
WHERE s."assignment_id" = ura."id"
  AND s."tenant_id" IS NULL
  AND ura."tenant_id" IS NOT NULL;

-- ============================================================================
-- PostgreSQL Row-Level Security (RLS) for new & missing tenant tables
-- ============================================================================
DO $$
DECLARE
  tbl text;
  strict_tenant_tables text[] := ARRAY[
    'access_scopes',
    'notification_broadcasts',
    'notification_category_preferences',
    'business_units',
    'organisation_branches',
    'organisation_departments',
    'organisation_kyc_documents',
    'organisation_lifecycle_events',
    'audit_logs',
    'payment_webhook_events'
  ];
BEGIN
  FOREACH tbl IN ARRAY strict_tenant_tables LOOP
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

-- tenant_domains: supports nullable tenant_id only for global PLATFORM domains
ALTER TABLE "tenant_domains" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_domains" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_domains_policy ON "tenant_domains"
  USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR (tenant_id IS NULL AND domain_type = 'PLATFORM')
    OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'true'
    OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
  );
