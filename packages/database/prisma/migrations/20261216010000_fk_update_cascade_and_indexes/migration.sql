-- Final schema alignment for community feed / storage tables:
--  * add ON UPDATE CASCADE to inline foreign keys (Prisma default)
--  * add missing composite index on storage_alert_logs
--  * drop redundant single-column indexes the Prisma schema does not declare

-- feed_post_comments
ALTER TABLE "feed_post_comments" DROP CONSTRAINT "feed_post_comments_post_id_fkey";
ALTER TABLE "feed_post_comments" DROP CONSTRAINT "feed_post_comments_parent_id_fkey";
ALTER TABLE "feed_post_comments"
  ADD CONSTRAINT "feed_post_comments_post_id_fkey"
  FOREIGN KEY ("post_id") REFERENCES "community_feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "feed_post_comments_parent_id_fkey"
  FOREIGN KEY ("parent_id") REFERENCES "feed_post_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- feed_post_reactions
ALTER TABLE "feed_post_reactions" DROP CONSTRAINT "feed_post_reactions_post_id_fkey";
ALTER TABLE "feed_post_reactions"
  ADD CONSTRAINT "feed_post_reactions_post_id_fkey"
  FOREIGN KEY ("post_id") REFERENCES "community_feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- feed_post_reports
ALTER TABLE "feed_post_reports" DROP CONSTRAINT "feed_post_reports_post_id_fkey";
ALTER TABLE "feed_post_reports"
  ADD CONSTRAINT "feed_post_reports_post_id_fkey"
  FOREIGN KEY ("post_id") REFERENCES "community_feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- feed_post_recipients
ALTER TABLE "feed_post_recipients" DROP CONSTRAINT "feed_post_recipients_post_id_fkey";
ALTER TABLE "feed_post_recipients" DROP CONSTRAINT "feed_post_recipients_user_id_fkey";
ALTER TABLE "feed_post_recipients"
  ADD CONSTRAINT "feed_post_recipients_post_id_fkey"
  FOREIGN KEY ("post_id") REFERENCES "community_feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "feed_post_recipients_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- storage_alert_logs: composite index declared in schema (@@index([tenantId, notifiedAt]))
CREATE INDEX "storage_alert_logs_tenant_id_notified_at_idx"
  ON "storage_alert_logs"("tenant_id", "notified_at");

-- tenant_storage_usage: tenant_id is @unique, the extra single-column index is redundant
DROP INDEX IF EXISTS "idx_storage_usage_tenant";

-- feed_post_recipients: schema only declares @@index([tenantId, userId]) + UNIQUE(post_id, user_id)
DROP INDEX IF EXISTS "idx_feed_post_recipients_post";
