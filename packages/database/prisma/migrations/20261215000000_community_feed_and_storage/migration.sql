-- =============================================================================
-- FACILITY360 — Community Feed, Moderation, Storage & Birthday Engine
-- Migration: 20261215000000_community_feed_and_storage
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------

CREATE TYPE "FeedPostType" AS ENUM (
  'TEXT', 'PHOTO', 'VIDEO', 'EVENT_SHARE',
  'BIRTHDAY', 'ANNIVERSARY', 'SYSTEM_NOTICE', 'ACHIEVEMENT', 'POLL_SHARE'
);

CREATE TYPE "FeedPostVisibility" AS ENUM (
  'PROPERTY', 'BUILDING', 'FLOOR', 'PRIVATE'
);

CREATE TYPE "FeedPostStatus" AS ENUM (
  'PENDING_APPROVAL', 'PUBLISHED', 'REJECTED', 'HIDDEN', 'REMOVED'
);

CREATE TYPE "FeedReactionType" AS ENUM (
  'LIKE', 'HEART', 'CLAP', 'CELEBRATE', 'SUPPORT'
);

CREATE TYPE "FeedReportReason" AS ENUM (
  'SPAM', 'OFFENSIVE', 'MISINFORMATION', 'PRIVACY_VIOLATION', 'INAPPROPRIATE_MEDIA', 'OTHER'
);

CREATE TYPE "FeedReportStatus" AS ENUM (
  'PENDING', 'REVIEWED', 'ACTION_TAKEN', 'DISMISSED'
);

CREATE TYPE "ModerationPolicy" AS ENUM (
  'PRE_APPROVAL', 'POST_AND_REPORT'
);

CREATE TYPE "MediaCategory" AS ENUM (
  'FEED_IMAGE', 'FEED_VIDEO', 'FEED_THUMBNAIL',
  'COMPLAINT_ATTACHMENT', 'WORK_ORDER_EVIDENCE',
  'DOCUMENT', 'PROFILE_AVATAR', 'EMPLOYEE_DOCUMENT', 'VENDOR_DOCUMENT'
);

CREATE TYPE "StorageAlertLevel" AS ENUM ('WARN_75', 'WARN_90', 'CRITICAL_100');

-- ---------------------------------------------------------------------------
-- 2. Property moderation settings (one row per property)
-- ---------------------------------------------------------------------------

CREATE TABLE "property_feed_settings" (
  "id"                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"               UUID NOT NULL,
  "property_id"             UUID NOT NULL,
  "moderation_policy"       "ModerationPolicy" NOT NULL DEFAULT 'POST_AND_REPORT',
  "allow_resident_posts"    BOOLEAN NOT NULL DEFAULT true,
  "allow_photo_posts"       BOOLEAN NOT NULL DEFAULT true,
  "allow_video_posts"       BOOLEAN NOT NULL DEFAULT true,
  "allow_comments"          BOOLEAN NOT NULL DEFAULT true,
  "allow_reactions"         BOOLEAN NOT NULL DEFAULT true,
  "auto_flag_report_count"  INTEGER NOT NULL DEFAULT 3,
  "max_post_media_count"    INTEGER NOT NULL DEFAULT 10,
  "max_video_mb"            INTEGER NOT NULL DEFAULT 100,
  "birthday_posts_enabled"  BOOLEAN NOT NULL DEFAULT true,
  "anniversary_posts_enabled" BOOLEAN NOT NULL DEFAULT false,
  "created_by"              UUID NOT NULL,
  "updated_by"              UUID,
  "created_at"              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at"              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("tenant_id", "property_id")
);

-- ---------------------------------------------------------------------------
-- 3. Community feed posts
-- ---------------------------------------------------------------------------

CREATE TABLE "community_feed_posts" (
  "id"                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"         UUID NOT NULL,
  "property_id"       UUID NOT NULL,
  "building_id"       UUID,
  "floor_id"          UUID,
  "author_id"         UUID NOT NULL,
  "post_type"         "FeedPostType" NOT NULL DEFAULT 'TEXT',
  "visibility"        "FeedPostVisibility" NOT NULL DEFAULT 'PROPERTY',
  "status"            "FeedPostStatus" NOT NULL DEFAULT 'PUBLISHED',
  "content"           TEXT,
  "media_keys"        JSONB NOT NULL DEFAULT '[]',
  "thumbnail_keys"    JSONB NOT NULL DEFAULT '[]',
  "linked_event_id"   UUID,
  "linked_poll_id"    UUID,
  "is_pinned"         BOOLEAN NOT NULL DEFAULT false,
  "allow_comments"    BOOLEAN NOT NULL DEFAULT true,
  "allow_reactions"   BOOLEAN NOT NULL DEFAULT true,
  "reactions_summary" JSONB NOT NULL DEFAULT '{}',
  "comments_count"    INTEGER NOT NULL DEFAULT 0,
  "views_count"       INTEGER NOT NULL DEFAULT 0,
  "moderated_by"      UUID,
  "moderated_at"      TIMESTAMPTZ,
  "moderation_note"   TEXT,
  "approved_by"       UUID,
  "approved_at"       TIMESTAMPTZ,
  "rejection_reason"  TEXT,
  "created_at"        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at"        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "deleted_at"        TIMESTAMPTZ
);

-- ---------------------------------------------------------------------------
-- 4. Comments (threaded)
-- ---------------------------------------------------------------------------

CREATE TABLE "feed_post_comments" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"   UUID NOT NULL,
  "post_id"     UUID NOT NULL REFERENCES "community_feed_posts"("id") ON DELETE CASCADE,
  "author_id"   UUID NOT NULL,
  "content"     TEXT NOT NULL,
  "parent_id"   UUID REFERENCES "feed_post_comments"("id") ON DELETE CASCADE,
  "is_deleted"  BOOLEAN NOT NULL DEFAULT false,
  "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 5. Reactions (one per user per post, updatable)
-- ---------------------------------------------------------------------------

CREATE TABLE "feed_post_reactions" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"   UUID NOT NULL,
  "post_id"     UUID NOT NULL REFERENCES "community_feed_posts"("id") ON DELETE CASCADE,
  "user_id"     UUID NOT NULL,
  "reaction"    "FeedReactionType" NOT NULL,
  "created_at"  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("post_id", "user_id")
);

-- ---------------------------------------------------------------------------
-- 6. Post reports (content moderation)
-- ---------------------------------------------------------------------------

CREATE TABLE "feed_post_reports" (
  "id"            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"     UUID NOT NULL,
  "post_id"       UUID NOT NULL REFERENCES "community_feed_posts"("id") ON DELETE CASCADE,
  "reporter_id"   UUID NOT NULL,
  "reason"        "FeedReportReason" NOT NULL DEFAULT 'OTHER',
  "detail"        TEXT,
  "status"        "FeedReportStatus" NOT NULL DEFAULT 'PENDING',
  "reviewed_by"   UUID,
  "reviewed_at"   TIMESTAMPTZ,
  "review_note"   TEXT,
  "created_at"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("post_id", "reporter_id")
);

-- ---------------------------------------------------------------------------
-- 7. User blocks (block within a property community)
-- ---------------------------------------------------------------------------

CREATE TABLE "community_user_blocks" (
  "id"            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"     UUID NOT NULL,
  "property_id"   UUID NOT NULL,
  "blocker_id"    UUID NOT NULL,
  "blocked_id"    UUID NOT NULL,
  "created_at"    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("tenant_id", "property_id", "blocker_id", "blocked_id")
);

-- ---------------------------------------------------------------------------
-- 8. Birthday / anniversary profile fields (extend user_profiles)
-- ---------------------------------------------------------------------------

ALTER TABLE "user_profiles"
  ADD COLUMN IF NOT EXISTS "date_of_birth"              DATE,
  ADD COLUMN IF NOT EXISTS "anniversary_date"           DATE,
  ADD COLUMN IF NOT EXISTS "show_birthday_on_feed"      BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "show_anniversary_on_feed"   BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "birthday_consent_at"        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "move_in_date"               DATE;

-- ---------------------------------------------------------------------------
-- 9. Media / file attachment registry (central, all modules)
-- ---------------------------------------------------------------------------

CREATE TABLE "media_attachments" (
  "id"              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"       UUID NOT NULL,
  "uploaded_by"     UUID NOT NULL,
  "entity_type"     TEXT NOT NULL,
  "entity_id"       UUID,
  "category"        "MediaCategory" NOT NULL DEFAULT 'FEED_IMAGE',
  "original_key"    TEXT NOT NULL,
  "thumbnail_key"   TEXT,
  "file_name"       TEXT NOT NULL,
  "mime_type"       TEXT NOT NULL,
  "size_bytes"      BIGINT NOT NULL,
  "width_px"        INTEGER,
  "height_px"       INTEGER,
  "duration_secs"   INTEGER,
  "is_confirmed"    BOOLEAN NOT NULL DEFAULT false,
  "confirmed_at"    TIMESTAMPTZ,
  "deleted_at"      TIMESTAMPTZ,
  "created_at"      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 10. Presigned upload tokens (short-lived, consumed on confirm)
-- ---------------------------------------------------------------------------

CREATE TABLE "upload_tokens" (
  "id"              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"       UUID NOT NULL,
  "requested_by"    UUID NOT NULL,
  "object_key"      TEXT NOT NULL UNIQUE,
  "presigned_url"   TEXT NOT NULL,
  "expires_at"      TIMESTAMPTZ NOT NULL,
  "is_used"         BOOLEAN NOT NULL DEFAULT false,
  "category"        "MediaCategory" NOT NULL,
  "max_size_bytes"  BIGINT NOT NULL,
  "created_at"      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 11. Tenant storage usage ledger
-- ---------------------------------------------------------------------------

CREATE TABLE "tenant_storage_usage" (
  "id"                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"             UUID NOT NULL UNIQUE,
  "used_bytes"            BIGINT NOT NULL DEFAULT 0,
  "quota_bytes"           BIGINT NOT NULL DEFAULT 1073741824,  -- 1 GB default
  "last_alert_level"      "StorageAlertLevel",
  "last_alert_at"         TIMESTAMPTZ,
  "updated_at"            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 12. Storage alert log
-- ---------------------------------------------------------------------------

CREATE TABLE "storage_alert_logs" (
  "id"            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"     UUID NOT NULL,
  "alert_level"   "StorageAlertLevel" NOT NULL,
  "used_bytes"    BIGINT NOT NULL,
  "quota_bytes"   BIGINT NOT NULL,
  "notified_at"   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 13. Doc number sequences (collision-safe, GST-compliant)
-- ---------------------------------------------------------------------------

CREATE TABLE "doc_number_sequences" (
  "tenant_id"   UUID NOT NULL,
  "prefix"      VARCHAR(16) NOT NULL,
  "fiscal_year" SMALLINT NOT NULL,
  "last_seq"    BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY ("tenant_id", "prefix", "fiscal_year")
);

-- Atomic, transaction-safe sequence function
CREATE OR REPLACE FUNCTION next_doc_number(p_tenant UUID, p_prefix TEXT)
RETURNS TEXT AS $$
DECLARE
  fy   SMALLINT := EXTRACT(YEAR FROM CURRENT_DATE)::SMALLINT;
  seq  BIGINT;
BEGIN
  INSERT INTO doc_number_sequences (tenant_id, prefix, fiscal_year, last_seq)
  VALUES (p_tenant, p_prefix, fy, 1)
  ON CONFLICT (tenant_id, prefix, fiscal_year)
  DO UPDATE SET last_seq = doc_number_sequences.last_seq + 1
  RETURNING last_seq INTO seq;
  RETURN p_prefix || '/' || fy || '/' || LPAD(seq::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- 14. Indexes
-- ---------------------------------------------------------------------------

CREATE INDEX "idx_feed_posts_tenant_property_created"
  ON "community_feed_posts"("tenant_id", "property_id", "created_at" DESC);

CREATE INDEX "idx_feed_posts_author"
  ON "community_feed_posts"("author_id");

CREATE INDEX "idx_feed_posts_status"
  ON "community_feed_posts"("tenant_id", "status", "created_at" DESC);

CREATE INDEX "idx_feed_comments_post"
  ON "feed_post_comments"("post_id", "created_at");

CREATE INDEX "idx_feed_reactions_post"
  ON "feed_post_reactions"("post_id");

CREATE INDEX "idx_feed_reports_post"
  ON "feed_post_reports"("post_id", "status");

CREATE INDEX "idx_media_tenant_entity"
  ON "media_attachments"("tenant_id", "entity_type", "entity_id");

CREATE INDEX "idx_media_tenant_uploaded_by"
  ON "media_attachments"("tenant_id", "uploaded_by");

CREATE INDEX "idx_storage_usage_tenant"
  ON "tenant_storage_usage"("tenant_id");

-- ---------------------------------------------------------------------------
-- 15. Row-Level Security on all new tables
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  tbl text;
  feed_tables text[] := ARRAY[
    'property_feed_settings',
    'community_feed_posts',
    'feed_post_comments',
    'feed_post_reactions',
    'feed_post_reports',
    'community_user_blocks',
    'media_attachments',
    'upload_tokens',
    'tenant_storage_usage',
    'storage_alert_logs',
    'doc_number_sequences'
  ];
BEGIN
  FOREACH tbl IN ARRAY feed_tables LOOP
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

-- property_feed_settings uses property_id column for RLS, not tenant_id directly — 
-- covered by parent tenant check above, which applies to all columns.
