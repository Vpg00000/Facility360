-- CreateTable
CREATE TABLE "utility_meter_readings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "meter_code" VARCHAR(60) NOT NULL,
    "utility_type" VARCHAR(30) NOT NULL,
    "reading_value" DECIMAL(14,3) NOT NULL,
    "unit" VARCHAR(16) NOT NULL,
    "source" VARCHAR(30) NOT NULL DEFAULT 'MANUAL',
    "is_anomaly" BOOLEAN NOT NULL DEFAULT false,
    "anomaly_note" VARCHAR(250),
    "recorded_by_id" UUID,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_meter_readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_connections" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "provider_key" VARCHAR(60) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "endpoint_url" VARCHAR(255),
    "api_key_hint" VARCHAR(40),
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "status" VARCHAR(30) NOT NULL DEFAULT 'CONNECTED',
    "config_json" JSONB,
    "last_synced_at" TIMESTAMP(3),
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "connection_id" UUID NOT NULL,
    "direction" VARCHAR(20) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "summary" VARCHAR(250) NOT NULL,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_insight_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "question" VARCHAR(600) NOT NULL,
    "answer_summary" TEXT NOT NULL,
    "citations_json" JSONB NOT NULL,
    "finance_redacted" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_insight_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dpdp_privacy_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "subject_user_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "request_type" VARCHAR(40) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'COMPLETED',
    "reason" VARCHAR(300),
    "retention_note" VARCHAR(300),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dpdp_privacy_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "utility_meter_readings_tenant_id_property_id_meter_code_rec_idx" ON "utility_meter_readings"("tenant_id", "property_id", "meter_code", "recorded_at");

-- CreateIndex
CREATE UNIQUE INDEX "integration_connections_tenant_id_provider_key_key" ON "integration_connections"("tenant_id", "provider_key");

-- CreateIndex
CREATE INDEX "integration_logs_tenant_id_connection_id_created_at_idx" ON "integration_logs"("tenant_id", "connection_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_insight_logs_tenant_id_user_id_created_at_idx" ON "ai_insight_logs"("tenant_id", "user_id", "created_at");

-- CreateIndex
CREATE INDEX "dpdp_privacy_requests_tenant_id_subject_user_id_created_at_idx" ON "dpdp_privacy_requests"("tenant_id", "subject_user_id", "created_at");

-- AddForeignKey
ALTER TABLE "utility_meter_readings" ADD CONSTRAINT "utility_meter_readings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_meter_readings" ADD CONSTRAINT "utility_meter_readings_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_connections" ADD CONSTRAINT "integration_connections_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_logs" ADD CONSTRAINT "integration_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_logs" ADD CONSTRAINT "integration_logs_connection_id_fkey" FOREIGN KEY ("connection_id") REFERENCES "integration_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_insight_logs" ADD CONSTRAINT "ai_insight_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dpdp_privacy_requests" ADD CONSTRAINT "dpdp_privacy_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================================
-- Phase 8 PostgreSQL Row-Level Security (RLS) Tenant Isolation Policies
-- ============================================================================
DO $$
DECLARE
  tbl text;
  phase8_tenant_tables text[] := ARRAY[
    'utility_meter_readings',
    'integration_connections',
    'integration_logs',
    'ai_insight_logs',
    'dpdp_privacy_requests'
  ];
BEGIN
  FOREACH tbl IN ARRAY phase8_tenant_tables LOOP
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
