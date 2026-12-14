-- Remediation Stage 1: MFA lifecycle, DPDP approval workflow,
-- multi-choice polls, per-category notification preferences, broadcast audit.

-- MFA: pending secret + recovery codes
ALTER TABLE "users"
  ADD COLUMN "mfa_pending_secret_enc" TEXT,
  ADD COLUMN "mfa_pending_at" TIMESTAMP(3);

CREATE TABLE "mfa_recovery_codes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "code_hash" VARCHAR(64) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mfa_recovery_codes_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "mfa_recovery_codes_user_id_used_at_idx" ON "mfa_recovery_codes"("user_id", "used_at");

-- Multi-choice polls: allow multiple selections per user
ALTER TABLE "community_polls"
  ADD COLUMN "allow_multiple_choices" BOOLEAN NOT NULL DEFAULT false;

DROP INDEX "poll_votes_poll_id_user_id_key";
CREATE UNIQUE INDEX "poll_votes_poll_id_user_id_option_id_key"
  ON "poll_votes"("poll_id", "user_id", "option_id");

-- DPDP: scope + approval workflow fields
ALTER TABLE "dpdp_privacy_requests"
  ADD COLUMN "scope" VARCHAR(16) NOT NULL DEFAULT 'TENANT',
  ADD COLUMN "approved_by_id" UUID,
  ADD COLUMN "decided_at" TIMESTAMP(3),
  ADD COLUMN "executed_at" TIMESTAMP(3);
ALTER TABLE "dpdp_privacy_requests" ALTER COLUMN "status" SET DEFAULT 'PENDING';
CREATE INDEX "dpdp_privacy_requests_tenant_id_status_idx"
  ON "dpdp_privacy_requests"("tenant_id", "status");

-- Per-category notification preferences
CREATE TABLE "notification_category_preferences" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "category" VARCHAR(40) NOT NULL,
  "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
  "email_enabled" BOOLEAN NOT NULL DEFAULT true,
  "sms_enabled" BOOLEAN NOT NULL DEFAULT false,
  "whatsapp_enabled" BOOLEAN NOT NULL DEFAULT false,
  "push_enabled" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notification_category_preferences_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "notification_category_preferences_tenant_id_user_id_category_key"
  ON "notification_category_preferences"("tenant_id", "user_id", "category");
CREATE INDEX "notification_category_preferences_tenant_id_user_id_idx"
  ON "notification_category_preferences"("tenant_id", "user_id");

-- Broadcast audit trail
CREATE TABLE "notification_broadcasts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "actor_id" UUID NOT NULL,
  "channel" VARCHAR(20) NOT NULL,
  "category" VARCHAR(40) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "audience" VARCHAR(30) NOT NULL,
  "property_id" UUID,
  "role_codes" TEXT[] NOT NULL,
  "recipient_count" INTEGER NOT NULL,
  "skipped_count" INTEGER NOT NULL DEFAULT 0,
  "emergency" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_broadcasts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_broadcasts_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "notification_broadcasts_tenant_id_created_at_idx"
  ON "notification_broadcasts"("tenant_id", "created_at");
