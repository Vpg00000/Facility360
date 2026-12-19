-- CreateTable
CREATE TABLE "subscription_coupons" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" VARCHAR(250),
    "discount_type" VARCHAR(24) NOT NULL DEFAULT 'PERCENTAGE',
    "discount_value" DECIMAL(12,2) NOT NULL,
    "max_discount_inr" DECIMAL(12,2),
    "applicable_plan_codes" TEXT[],
    "max_redemptions" INTEGER,
    "redemption_count" INTEGER NOT NULL DEFAULT 0,
    "valid_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valid_until" TIMESTAMP(3),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupon_redemptions" (
    "id" UUID NOT NULL,
    "coupon_id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "subscription_id" UUID,
    "discount_amount_inr" DECIMAL(12,2) NOT NULL,
    "redeemed_by_id" UUID NOT NULL,
    "redeemed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_meter_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "meter_key" VARCHAR(40) NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "idempotency_key" VARCHAR(120) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usage_meter_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dunning_attempts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "failure_reason" VARCHAR(200) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED',
    "next_retry_at" TIMESTAMP(3),
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dunning_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_access_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "support_ticket_id" UUID,
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "reason" TEXT NOT NULL,
    "scope" VARCHAR(40) NOT NULL DEFAULT 'READ_ONLY_CONFIG',
    "duration_mins" INTEGER NOT NULL DEFAULT 60,
    "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_access_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_feature_flags" (
    "id" UUID NOT NULL,
    "flag_key" VARCHAR(80) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "description" TEXT,
    "default_enabled" BOOLEAN NOT NULL DEFAULT false,
    "rollout_percent" INTEGER NOT NULL DEFAULT 0,
    "target_tenant_ids" UUID[],
    "target_plan_codes" TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_feature_flags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_incidents" (
    "id" UUID NOT NULL,
    "incident_number" VARCHAR(40) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "affected_service" VARCHAR(80) NOT NULL,
    "severity" VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
    "status" VARCHAR(24) NOT NULL DEFAULT 'DETECTED',
    "impact_summary" TEXT,
    "owner_id" UUID NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_maintenance_windows" (
    "id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "affected_services" TEXT[],
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED',
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_maintenance_windows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_backup_records" (
    "id" UUID NOT NULL,
    "backup_type" VARCHAR(32) NOT NULL,
    "storage_ref" VARCHAR(255),
    "status" VARCHAR(32) NOT NULL DEFAULT 'CONFIGURATION_REQUIRED',
    "rpo_minutes" INTEGER,
    "rto_minutes" INTEGER,
    "verified_by_id" UUID,
    "notes" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_backup_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_coupons_code_key" ON "subscription_coupons"("code");

-- CreateIndex
CREATE INDEX "coupon_redemptions_tenant_id_idx" ON "coupon_redemptions"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "coupon_redemptions_coupon_id_tenant_id_key" ON "coupon_redemptions"("coupon_id", "tenant_id");

-- CreateIndex
CREATE INDEX "usage_meter_events_tenant_id_meter_key_recorded_at_idx" ON "usage_meter_events"("tenant_id", "meter_key", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "usage_meter_events_tenant_id_meter_key_idempotency_key_key" ON "usage_meter_events"("tenant_id", "meter_key", "idempotency_key");

-- CreateIndex
CREATE INDEX "dunning_attempts_tenant_id_subscription_id_status_idx" ON "dunning_attempts"("tenant_id", "subscription_id", "status");

-- CreateIndex
CREATE INDEX "support_access_requests_tenant_id_status_idx" ON "support_access_requests"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "platform_feature_flags_flag_key_key" ON "platform_feature_flags"("flag_key");

-- CreateIndex
CREATE UNIQUE INDEX "platform_incidents_incident_number_key" ON "platform_incidents"("incident_number");

-- AddForeignKey
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "subscription_coupons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_meter_events" ADD CONSTRAINT "usage_meter_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dunning_attempts" ADD CONSTRAINT "dunning_attempts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_access_requests" ADD CONSTRAINT "support_access_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Enable & Force Row Level Security on Phase 19 tenant-scoped tables
DO $$
DECLARE
  strict_tenant_tables TEXT[] := ARRAY[
    'coupon_redemptions',
    'usage_meter_events',
    'dunning_attempts',
    'support_access_requests'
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
