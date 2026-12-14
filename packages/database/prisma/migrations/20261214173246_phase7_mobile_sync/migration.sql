-- CreateTable
CREATE TABLE "user_devices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "platform" VARCHAR(16) NOT NULL,
    "app_variant" VARCHAR(20) NOT NULL,
    "push_token" VARCHAR(300) NOT NULL,
    "device_name" VARCHAR(120),
    "biometric_enabled" BOOLEAN NOT NULL DEFAULT false,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mobile_sync_receipts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(120) NOT NULL,
    "action_type" VARCHAR(40) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "result_json" JSONB,
    "client_timestamp" TIMESTAMP(3) NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mobile_sync_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_devices_push_token_key" ON "user_devices"("push_token");

-- CreateIndex
CREATE INDEX "user_devices_user_id_app_variant_idx" ON "user_devices"("user_id", "app_variant");

-- CreateIndex
CREATE INDEX "mobile_sync_receipts_tenant_id_user_id_processed_at_idx" ON "mobile_sync_receipts"("tenant_id", "user_id", "processed_at");

-- CreateIndex
CREATE UNIQUE INDEX "mobile_sync_receipts_tenant_id_idempotency_key_key" ON "mobile_sync_receipts"("tenant_id", "idempotency_key");

-- AddForeignKey
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_sync_receipts" ADD CONSTRAINT "mobile_sync_receipts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================================
-- Phase 7 PostgreSQL Row-Level Security (RLS) Tenant Isolation Policies
-- ============================================================================
ALTER TABLE "mobile_sync_receipts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mobile_sync_receipts" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON "mobile_sync_receipts" USING (
  current_setting('app.rls_bypass', true) = 'true'
  OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
) WITH CHECK (
  current_setting('app.rls_bypass', true) = 'true'
  OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), '')
);
