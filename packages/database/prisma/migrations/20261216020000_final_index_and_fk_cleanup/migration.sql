-- Final cosmetic alignment: index names, optional-relation delete action,
-- and removal of a tenant FK the Prisma schema does not declare.

-- feed_post_comments.parent_id is an optional self-relation -> ON DELETE SET NULL
ALTER TABLE "feed_post_comments" DROP CONSTRAINT "feed_post_comments_parent_id_fkey";
ALTER TABLE "feed_post_comments"
  ADD CONSTRAINT "feed_post_comments_parent_id_fkey"
  FOREIGN KEY ("parent_id") REFERENCES "feed_post_comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- FeedPostRecipient declares no organisation relation in schema.prisma;
-- tenant_id is still enforced by RLS. Drop the extra FK for parity with
-- feed_post_comments/reactions/reports which also carry tenant_id without an FK.
ALTER TABLE "feed_post_recipients" DROP CONSTRAINT "feed_post_recipients_tenant_id_fkey";

-- Index renames to Prisma-generated names
ALTER INDEX "idx_feed_posts_author" RENAME TO "community_feed_posts_author_id_idx";
ALTER INDEX "idx_feed_posts_status" RENAME TO "community_feed_posts_tenant_id_status_created_at_idx";
ALTER INDEX "idx_feed_posts_tenant_property_created" RENAME TO "community_feed_posts_tenant_id_property_id_created_at_idx";
ALTER INDEX "idx_feed_comments_post" RENAME TO "feed_post_comments_post_id_created_at_idx";
ALTER INDEX "idx_feed_reactions_post" RENAME TO "feed_post_reactions_post_id_idx";
ALTER INDEX "idx_feed_post_recipients_tenant_user" RENAME TO "feed_post_recipients_tenant_id_user_id_idx";
ALTER INDEX "idx_feed_reports_post" RENAME TO "feed_post_reports_post_id_status_idx";
ALTER INDEX "idx_media_tenant_entity" RENAME TO "media_attachments_tenant_id_entity_type_entity_id_idx";
ALTER INDEX "idx_media_tenant_uploaded_by" RENAME TO "media_attachments_tenant_id_uploaded_by_idx";
