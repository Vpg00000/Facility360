-- Feed post recipients for PRIVATE visibility scope.
-- A PRIVATE post is visible only to its author and users listed here.

CREATE TABLE "feed_post_recipients" (
  "id"         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"  UUID NOT NULL,
  "post_id"    UUID NOT NULL REFERENCES "community_feed_posts"("id") ON DELETE CASCADE,
  "user_id"    UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("post_id", "user_id")
);

CREATE INDEX "idx_feed_post_recipients_tenant_user"
  ON "feed_post_recipients"("tenant_id", "user_id");

CREATE INDEX "idx_feed_post_recipients_post"
  ON "feed_post_recipients"("post_id");

-- Row-Level Security: same tenant isolation policy as other feed tables.
ALTER TABLE "feed_post_recipients" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "feed_post_recipients" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON "feed_post_recipients"
  USING (
    current_setting('app.rls_bypass', true) = 'true'
    OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
  )
  WITH CHECK (
    current_setting('app.rls_bypass', true) = 'true'
    OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
  );

