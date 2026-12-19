-- AlterTable
ALTER TABLE "amenities" ADD COLUMN     "cleaning_buffer_mins" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "deposit_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "maintenance_reason" VARCHAR(200),
ADD COLUMN     "operating_hours" VARCHAR(80),
ADD COLUMN     "operational_status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "slot_duration_mins" INTEGER NOT NULL DEFAULT 60;

-- AlterTable
ALTER TABLE "amenity_bookings" ADD COLUMN     "approved_by_id" UUID,
ADD COLUMN     "checked_in_at" TIMESTAMP(3),
ADD COLUMN     "checked_out_at" TIMESTAMP(3),
ADD COLUMN     "deposit_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "deposit_status" VARCHAR(24) NOT NULL DEFAULT 'NOT_REQUIRED',
ADD COLUMN     "invoice_id" UUID,
ADD COLUMN     "payment_id" UUID;

-- AlterTable
ALTER TABLE "announcement_posts" ADD COLUMN     "expires_at" TIMESTAMP(3),
ADD COLUMN     "requires_ack" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "status" VARCHAR(24) NOT NULL DEFAULT 'PUBLISHED',
ADD COLUMN     "target_audience" VARCHAR(32) NOT NULL DEFAULT 'ALL';

-- AlterTable
ALTER TABLE "community_events" ADD COLUMN     "hold_minutes" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN     "refund_policy" VARCHAR(200),
ADD COLUMN     "waitlist_enabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "community_polls" ADD COLUMN     "category" VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
ADD COLUMN     "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "status" VARCHAR(24) NOT NULL DEFAULT 'OPEN';

-- AlterTable
ALTER TABLE "event_registrations" ADD COLUMN     "hold_expires_at" TIMESTAMP(3),
ADD COLUMN     "invoice_id" UUID,
ADD COLUMN     "payment_id" UUID,
ADD COLUMN     "waitlisted" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "community_profiles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "community_type" VARCHAR(40) NOT NULL DEFAULT 'RESIDENTIAL_SOCIETY',
    "description" TEXT,
    "timezone" VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
    "rules_text" TEXT,
    "emergency_phone" VARCHAR(32),
    "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "community_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_acknowledgements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "announcement_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "response_note" VARCHAR(200),
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_acknowledgements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_groups" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "visibility" VARCHAR(24) NOT NULL DEFAULT 'PUBLIC',
    "requires_approval" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_group_members" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" VARCHAR(24) NOT NULL DEFAULT 'MEMBER',
    "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_group_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_committee_members" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "position" VARCHAR(60) NOT NULL,
    "appointed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "community_committee_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_meetings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "meeting_type" VARCHAR(40) NOT NULL DEFAULT 'COMMITTEE',
    "agenda" TEXT,
    "venue" VARCHAR(160) NOT NULL,
    "scheduled_at" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED',
    "minutes_text" TEXT,
    "decisions_json" JSONB,
    "action_items_json" JSONB,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_lost_found" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "report_type" VARCHAR(16) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT NOT NULL,
    "location" VARCHAR(160) NOT NULL,
    "reported_by_id" UUID NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'OPEN',
    "claimed_by_id" UUID,
    "handed_over_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_lost_found_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_documents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "storage_key" VARCHAR(400) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "visibility" VARCHAR(24) NOT NULL DEFAULT 'ALL',
    "version_no" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMP(3),
    "uploaded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_alerts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "alert_type" VARCHAR(40) NOT NULL,
    "severity" VARCHAR(24) NOT NULL DEFAULT 'WARNING',
    "title" VARCHAR(160) NOT NULL,
    "message" TEXT NOT NULL,
    "instructions" TEXT,
    "issued_by_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "community_profiles_tenant_id_property_id_status_idx" ON "community_profiles"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "community_profiles_tenant_id_code_key" ON "community_profiles"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_acknowledgements_tenant_id_announcement_id_use_key" ON "announcement_acknowledgements"("tenant_id", "announcement_id", "user_id");

-- CreateIndex
CREATE INDEX "community_groups_tenant_id_property_id_is_active_idx" ON "community_groups"("tenant_id", "property_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "community_group_members_tenant_id_group_id_user_id_key" ON "community_group_members"("tenant_id", "group_id", "user_id");

-- CreateIndex
CREATE INDEX "community_committee_members_tenant_id_property_id_is_active_idx" ON "community_committee_members"("tenant_id", "property_id", "is_active");

-- CreateIndex
CREATE INDEX "community_meetings_tenant_id_property_id_scheduled_at_idx" ON "community_meetings"("tenant_id", "property_id", "scheduled_at");

-- CreateIndex
CREATE INDEX "community_lost_found_tenant_id_property_id_status_idx" ON "community_lost_found"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE INDEX "community_documents_tenant_id_property_id_category_idx" ON "community_documents"("tenant_id", "property_id", "category");

-- CreateIndex
CREATE INDEX "community_alerts_tenant_id_property_id_is_active_idx" ON "community_alerts"("tenant_id", "property_id", "is_active");

-- AddForeignKey
ALTER TABLE "community_profiles" ADD CONSTRAINT "community_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_acknowledgements" ADD CONSTRAINT "announcement_acknowledgements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_acknowledgements" ADD CONSTRAINT "announcement_acknowledgements_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcement_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_groups" ADD CONSTRAINT "community_groups_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_group_members" ADD CONSTRAINT "community_group_members_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "community_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_committee_members" ADD CONSTRAINT "community_committee_members_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_meetings" ADD CONSTRAINT "community_meetings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_lost_found" ADD CONSTRAINT "community_lost_found_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_documents" ADD CONSTRAINT "community_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_alerts" ADD CONSTRAINT "community_alerts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Enable & Force Row Level Security on all Phase 15 tenant-scoped tables
DO $$
DECLARE
  strict_tenant_tables TEXT[] := ARRAY[
    'community_profiles',
    'announcement_acknowledgements',
    'community_groups',
    'community_group_members',
    'community_committee_members',
    'community_meetings',
    'community_lost_found',
    'community_documents',
    'community_alerts'
  ];
  tbl TEXT;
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
