-- CreateTable
CREATE TABLE "notification_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "notification_type" VARCHAR(40) NOT NULL,
    "channel" VARCHAR(24) NOT NULL DEFAULT 'IN_APP',
    "language" VARCHAR(12) NOT NULL DEFAULT 'en',
    "subject" VARCHAR(200) NOT NULL,
    "body" TEXT NOT NULL,
    "variables_json" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(24) NOT NULL DEFAULT 'PUBLISHED',
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_outbox_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "recipient_user_id" UUID,
    "channel" VARCHAR(24) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "priority" VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
    "language" VARCHAR(12) NOT NULL DEFAULT 'en',
    "title" VARCHAR(180) NOT NULL,
    "body" TEXT NOT NULL,
    "source_module" VARCHAR(40) NOT NULL,
    "source_record_id" UUID,
    "dedupe_key" VARCHAR(140) NOT NULL,
    "delivery_status" VARCHAR(32) NOT NULL DEFAULT 'QUEUED',
    "provider_key" VARCHAR(40),
    "provider_message" VARCHAR(250),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "scheduled_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_devices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "platform" VARCHAR(20) NOT NULL,
    "device_token" VARCHAR(400) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_consents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "channel" VARCHAR(24) NOT NULL,
    "consent_type" VARCHAR(32) NOT NULL DEFAULT 'TRANSACTIONAL',
    "granted" BOOLEAN NOT NULL DEFAULT true,
    "consent_version" VARCHAR(20) NOT NULL DEFAULT 'v1',
    "source" VARCHAR(40) NOT NULL DEFAULT 'USER_SETTINGS',
    "granted_at" TIMESTAMP(3),
    "withdrawn_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "search_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "query_text" VARCHAR(160) NOT NULL,
    "result_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "search_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_definitions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "data_source" VARCHAR(40) NOT NULL,
    "fields_json" JSONB NOT NULL,
    "filters_json" JSONB,
    "group_by_field" VARCHAR(60),
    "aggregation" VARCHAR(24) NOT NULL DEFAULT 'COUNT',
    "chart_type" VARCHAR(24) NOT NULL DEFAULT 'TABLE',
    "required_perm" VARCHAR(80) NOT NULL DEFAULT 'fin:ledger:view_financial',
    "owner_id" UUID NOT NULL,
    "is_shared" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_schedules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "frequency" VARCHAR(24) NOT NULL,
    "channel" VARCHAR(24) NOT NULL DEFAULT 'IN_APP',
    "file_format" VARCHAR(16) NOT NULL DEFAULT 'JSON',
    "recipient_ids" UUID[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_executed_at" TIMESTAMP(3),
    "next_execution_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_executions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "executed_by_id" UUID,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "freshness" VARCHAR(24) NOT NULL DEFAULT 'LIVE_QUERY',
    "status" VARCHAR(24) NOT NULL DEFAULT 'COMPLETED',
    "summary_json" JSONB,
    "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dashboard_configs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "role_code" VARCHAR(60),
    "widgets_json" JSONB NOT NULL,
    "owner_id" UUID NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dashboard_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_automations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "trigger_event" VARCHAR(60) NOT NULL,
    "source_module" VARCHAR(40) NOT NULL,
    "conditions_json" JSONB NOT NULL,
    "actions_json" JSONB NOT NULL,
    "requires_approval" BOOLEAN NOT NULL DEFAULT false,
    "max_depth" INTEGER NOT NULL DEFAULT 3,
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "execution_count" INTEGER NOT NULL DEFAULT 0,
    "last_executed_at" TIMESTAMP(3),
    "last_result" VARCHAR(32),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_automations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_automation_executions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "automation_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(140) NOT NULL,
    "source_record_id" UUID,
    "is_dry_run" BOOLEAN NOT NULL DEFAULT false,
    "depth" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(32) NOT NULL DEFAULT 'COMPLETED',
    "trace_json" JSONB,
    "error_message" VARCHAR(300),
    "duration_ms" INTEGER NOT NULL DEFAULT 0,
    "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_automation_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_automation_approvals" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "automation_id" UUID NOT NULL,
    "execution_id" UUID NOT NULL,
    "action_type" VARCHAR(40) NOT NULL,
    "payload_json" JSONB NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_automation_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_templates_tenant_id_notification_type_language_idx" ON "notification_templates"("tenant_id", "notification_type", "language");

-- CreateIndex
CREATE UNIQUE INDEX "notification_templates_tenant_id_code_channel_language_vers_key" ON "notification_templates"("tenant_id", "code", "channel", "language", "version");

-- CreateIndex
CREATE INDEX "notification_outbox_events_tenant_id_delivery_status_create_idx" ON "notification_outbox_events"("tenant_id", "delivery_status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notification_outbox_events_tenant_id_dedupe_key_key" ON "notification_outbox_events"("tenant_id", "dedupe_key");

-- CreateIndex
CREATE INDEX "notification_devices_tenant_id_user_id_is_active_idx" ON "notification_devices"("tenant_id", "user_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "notification_devices_tenant_id_user_id_device_token_key" ON "notification_devices"("tenant_id", "user_id", "device_token");

-- CreateIndex
CREATE UNIQUE INDEX "notification_consents_tenant_id_user_id_channel_consent_typ_key" ON "notification_consents"("tenant_id", "user_id", "channel", "consent_type");

-- CreateIndex
CREATE INDEX "search_history_tenant_id_user_id_created_at_idx" ON "search_history"("tenant_id", "user_id", "created_at");

-- CreateIndex
CREATE INDEX "report_definitions_tenant_id_data_source_idx" ON "report_definitions"("tenant_id", "data_source");

-- CreateIndex
CREATE INDEX "report_schedules_tenant_id_report_id_is_active_idx" ON "report_schedules"("tenant_id", "report_id", "is_active");

-- CreateIndex
CREATE INDEX "report_executions_tenant_id_report_id_executed_at_idx" ON "report_executions"("tenant_id", "report_id", "executed_at");

-- CreateIndex
CREATE INDEX "dashboard_configs_tenant_id_role_code_idx" ON "dashboard_configs"("tenant_id", "role_code");

-- CreateIndex
CREATE INDEX "workflow_automations_tenant_id_trigger_event_is_active_idx" ON "workflow_automations"("tenant_id", "trigger_event", "is_active");

-- CreateIndex
CREATE INDEX "workflow_automation_executions_tenant_id_automation_id_exec_idx" ON "workflow_automation_executions"("tenant_id", "automation_id", "executed_at");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_automation_executions_automation_id_idempotency_ke_key" ON "workflow_automation_executions"("automation_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "workflow_automation_approvals_tenant_id_status_created_at_idx" ON "workflow_automation_approvals"("tenant_id", "status", "created_at");

-- AddForeignKey
ALTER TABLE "notification_templates" ADD CONSTRAINT "notification_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_outbox_events" ADD CONSTRAINT "notification_outbox_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_devices" ADD CONSTRAINT "notification_devices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_consents" ADD CONSTRAINT "notification_consents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "search_history" ADD CONSTRAINT "search_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_definitions" ADD CONSTRAINT "report_definitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_schedules" ADD CONSTRAINT "report_schedules_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "report_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_executions" ADD CONSTRAINT "report_executions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_executions" ADD CONSTRAINT "report_executions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "report_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dashboard_configs" ADD CONSTRAINT "dashboard_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_automations" ADD CONSTRAINT "workflow_automations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_automation_executions" ADD CONSTRAINT "workflow_automation_executions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_automation_executions" ADD CONSTRAINT "workflow_automation_executions_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "workflow_automations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_automation_approvals" ADD CONSTRAINT "workflow_automation_approvals_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_automation_approvals" ADD CONSTRAINT "workflow_automation_approvals_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "workflow_automations"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Enable & Force Row Level Security on all Phase 18 tenant-scoped tables
DO $$
DECLARE
  strict_tenant_tables TEXT[] := ARRAY[
    'notification_templates',
    'notification_outbox_events',
    'notification_devices',
    'notification_consents',
    'search_history',
    'report_definitions',
    'report_schedules',
    'report_executions',
    'dashboard_configs',
    'workflow_automations',
    'workflow_automation_executions',
    'workflow_automation_approvals'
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
