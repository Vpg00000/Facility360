-- Align community feed / storage tables with the Prisma schema:
--  * timestamp(3) column types (rest of the schema uses TIMESTAMP(3), not TIMESTAMPTZ)
--  * missing foreign key constraints declared in schema.prisma
--  * drop DB-side defaults that Prisma manages client-side (@default(uuid()), @updatedAt)

-- ---------------------------------------------------------------------------
-- 1. Column type alignment: TIMESTAMPTZ -> TIMESTAMP(3)
-- ---------------------------------------------------------------------------

ALTER TABLE "property_feed_settings"
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "updated_at" TYPE TIMESTAMP(3);

ALTER TABLE "community_feed_posts"
  ALTER COLUMN "moderated_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "approved_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "updated_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "deleted_at" TYPE TIMESTAMP(3);

ALTER TABLE "feed_post_comments"
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "updated_at" TYPE TIMESTAMP(3);

ALTER TABLE "feed_post_reactions"
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3);

ALTER TABLE "feed_post_reports"
  ALTER COLUMN "reviewed_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3);

ALTER TABLE "community_user_blocks"
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3);

ALTER TABLE "user_profiles"
  ALTER COLUMN "birthday_consent_at" TYPE TIMESTAMP(3);

ALTER TABLE "media_attachments"
  ALTER COLUMN "confirmed_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "deleted_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3);

ALTER TABLE "upload_tokens"
  ALTER COLUMN "expires_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3);

ALTER TABLE "tenant_storage_usage"
  ALTER COLUMN "last_alert_at" TYPE TIMESTAMP(3),
  ALTER COLUMN "updated_at" TYPE TIMESTAMP(3);

ALTER TABLE "storage_alert_logs"
  ALTER COLUMN "notified_at" TYPE TIMESTAMP(3);

ALTER TABLE "feed_post_recipients"
  ALTER COLUMN "created_at" TYPE TIMESTAMP(3);

-- ---------------------------------------------------------------------------
-- 2. Drop client-managed defaults to match the Prisma datamodel
--    (@default(uuid()) and @updatedAt are applied by the Prisma client).
-- ---------------------------------------------------------------------------

ALTER TABLE "property_feed_settings" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "community_feed_posts" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "feed_post_comments" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "feed_post_reactions" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "feed_post_reports" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "feed_post_recipients" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "community_user_blocks" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "media_attachments" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "upload_tokens" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "tenant_storage_usage" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "storage_alert_logs" ALTER COLUMN "id" DROP DEFAULT;

ALTER TABLE "property_feed_settings" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "community_feed_posts" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "feed_post_comments" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "tenant_storage_usage" ALTER COLUMN "updated_at" DROP DEFAULT;

-- ---------------------------------------------------------------------------
-- 3. Foreign keys declared in schema.prisma but missing from the original
--    community/storage migration.
-- ---------------------------------------------------------------------------

-- tenant_id -> organisations (CASCADE), matching every other tenant table
ALTER TABLE "property_feed_settings"
  ADD CONSTRAINT "property_feed_settings_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "community_feed_posts"
  ADD CONSTRAINT "community_feed_posts_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "feed_post_recipients"
  ADD CONSTRAINT "feed_post_recipients_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "media_attachments"
  ADD CONSTRAINT "media_attachments_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "upload_tokens"
  ADD CONSTRAINT "upload_tokens_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tenant_storage_usage"
  ADD CONSTRAINT "tenant_storage_usage_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "storage_alert_logs"
  ADD CONSTRAINT "storage_alert_logs_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- property_feed_settings.property_id -> properties (CASCADE)
ALTER TABLE "property_feed_settings"
  ADD CONSTRAINT "property_feed_settings_property_id_fkey"
  FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- user references: RESTRICT, matching complaints/patrol convention for
-- audit-relevant authorship (users are soft-deleted, never hard-deleted).
ALTER TABLE "community_feed_posts"
  ADD CONSTRAINT "community_feed_posts_author_id_fkey"
  FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "feed_post_comments"
  ADD CONSTRAINT "feed_post_comments_author_id_fkey"
  FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "feed_post_reactions"
  ADD CONSTRAINT "feed_post_reactions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "feed_post_reports"
  ADD CONSTRAINT "feed_post_reports_reporter_id_fkey"
  FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "community_user_blocks"
  ADD CONSTRAINT "community_user_blocks_blocker_id_fkey"
  FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "community_user_blocks_blocked_id_fkey"
  FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "media_attachments"
  ADD CONSTRAINT "media_attachments_uploaded_by_fkey"
  FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
