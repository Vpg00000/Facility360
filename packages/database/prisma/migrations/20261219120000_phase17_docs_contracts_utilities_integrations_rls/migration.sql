-- CreateTable
CREATE TABLE "document_categories" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "module_scope" VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
    "metadata_schema_json" JSONB,
    "default_retention_days" INTEGER NOT NULL DEFAULT 2555,
    "requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_records" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "document_number" VARCHAR(60) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "category_id" UUID,
    "category_code" VARCHAR(60) NOT NULL,
    "module_type" VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
    "entity_type" VARCHAR(60),
    "entity_id" UUID,
    "property_id" UUID,
    "file_name" VARCHAR(255) NOT NULL,
    "object_key" VARCHAR(400) NOT NULL,
    "file_extension" VARCHAR(20) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "file_size_bytes" BIGINT NOT NULL,
    "checksum_sha256" VARCHAR(64) NOT NULL,
    "current_version" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(32) NOT NULL DEFAULT 'UPLOADED',
    "scan_status" VARCHAR(32) NOT NULL DEFAULT 'SCAN_NOT_CONFIGURED',
    "ocr_status" VARCHAR(32) NOT NULL DEFAULT 'NOT_REQUESTED',
    "extracted_text" TEXT,
    "security_classification" VARCHAR(32) NOT NULL DEFAULT 'INTERNAL',
    "access_scope" VARCHAR(32) NOT NULL DEFAULT 'TENANT',
    "effective_date" TIMESTAMP(3),
    "expiry_date" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "legal_hold_active" BOOLEAN NOT NULL DEFAULT false,
    "retention_until" TIMESTAMP(3),
    "metadata_json" JSONB,
    "tags_json" JSONB,
    "owner_id" UUID,
    "uploaded_by_id" UUID NOT NULL,
    "verified_by_id" UUID,
    "verified_at" TIMESTAMP(3),
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_versions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "version_title" VARCHAR(160) NOT NULL,
    "change_summary" TEXT,
    "file_name" VARCHAR(255) NOT NULL,
    "object_key" VARCHAR(400) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "file_size_bytes" BIGINT NOT NULL,
    "checksum_sha256" VARCHAR(64) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "uploaded_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "effective_date" TIMESTAMP(3),
    "superseded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_approvals" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "stage" VARCHAR(32) NOT NULL DEFAULT 'REVIEW',
    "reviewer_id" UUID,
    "assigned_role" VARCHAR(60),
    "decision" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "comment" TEXT,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_retention_policies" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "category_code" VARCHAR(60) NOT NULL,
    "retention_days" INTEGER NOT NULL,
    "start_event" VARCHAR(24) NOT NULL DEFAULT 'CREATED',
    "auto_archive" BOOLEAN NOT NULL DEFAULT true,
    "requires_approval_for_delete" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_retention_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_legal_holds" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "matter_ref" VARCHAR(80),
    "placed_by_id" UUID NOT NULL,
    "released_by_id" UUID,
    "released_at" TIMESTAMP(3),
    "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_legal_holds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "body_template" TEXT NOT NULL,
    "variables_json" JSONB NOT NULL,
    "clause_ids_json" JSONB,
    "status" VARCHAR(24) NOT NULL DEFAULT 'APPROVED',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_clauses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "content" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(24) NOT NULL DEFAULT 'APPROVED',
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_clauses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_lifecycles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "contract_number" VARCHAR(60) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "contract_type" VARCHAR(40) NOT NULL,
    "service_contract_id" UUID,
    "template_id" UUID,
    "document_id" UUID,
    "property_id" UUID,
    "client_id" UUID,
    "vendor_id" UUID,
    "counterparty_name" VARCHAR(160) NOT NULL,
    "counterparty_email" VARCHAR(255),
    "contract_value_inr" DECIMAL(14,2),
    "currency" VARCHAR(8) NOT NULL DEFAULT 'INR',
    "payment_terms" VARCHAR(120),
    "billing_cycle" VARCHAR(32),
    "commencement_date" TIMESTAMP(3),
    "effective_date" TIMESTAMP(3),
    "expiry_date" TIMESTAMP(3),
    "renewal_date" TIMESTAMP(3),
    "renewal_policy" VARCHAR(32) NOT NULL DEFAULT 'MANUAL_APPROVAL',
    "auto_renew_requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "status" VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    "signature_status" VARCHAR(32) NOT NULL DEFAULT 'NOT_STARTED',
    "generated_content" TEXT,
    "owner_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contract_lifecycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_amendments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "contract_id" UUID NOT NULL,
    "amendment_number" VARCHAR(60) NOT NULL,
    "amendment_type" VARCHAR(40) NOT NULL,
    "summary" TEXT NOT NULL,
    "previous_terms_json" JSONB,
    "new_terms_json" JSONB NOT NULL,
    "effective_date" TIMESTAMP(3) NOT NULL,
    "document_id" UUID,
    "status" VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_amendments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_obligations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "contract_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "responsible_party" VARCHAR(120) NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "frequency" VARCHAR(32) NOT NULL DEFAULT 'ONE_TIME',
    "evidence_document_id" UUID,
    "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_obligations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "signature_provider_configs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "provider_key" VARCHAR(40) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "mode" VARCHAR(32) NOT NULL DEFAULT 'CONFIGURATION_REQUIRED',
    "webhook_secret_hash" VARCHAR(128),
    "config_json" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "signature_provider_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "signature_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "request_number" VARCHAR(60) NOT NULL,
    "contract_id" UUID,
    "document_id" UUID NOT NULL,
    "document_version" INTEGER NOT NULL DEFAULT 1,
    "provider_key" VARCHAR(40) NOT NULL,
    "external_envelope_id" VARCHAR(120),
    "signing_method" VARCHAR(32) NOT NULL DEFAULT 'PROVIDER_ESIGN',
    "status" VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    "signed_document_id" UUID,
    "audit_certificate_json" JSONB,
    "expires_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "signature_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "signature_participants" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "signature_request_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "mobile" VARCHAR(24),
    "designation" VARCHAR(80),
    "role" VARCHAR(32) NOT NULL DEFAULT 'SIGNER',
    "signing_order" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    "signed_at" TIMESTAMP(3),
    "decline_reason" TEXT,
    "reminder_count" INTEGER NOT NULL DEFAULT 0,
    "last_reminded_at" TIMESTAMP(3),

    CONSTRAINT "signature_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "signature_events" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "signature_request_id" UUID NOT NULL,
    "provider_event_id" VARCHAR(120) NOT NULL,
    "event_type" VARCHAR(40) NOT NULL,
    "payload_json" JSONB NOT NULL,
    "verified_signature" BOOLEAN NOT NULL DEFAULT false,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "signature_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utility_providers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "vendor_id" UUID,
    "support_contact" VARCHAR(120),
    "escalation_email" VARCHAR(255),
    "integration_status" VARCHAR(32) NOT NULL DEFAULT 'NOT_CONFIGURED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utility_accounts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "account_name" VARCHAR(160) NOT NULL,
    "consumer_number" VARCHAR(80) NOT NULL,
    "service_number" VARCHAR(80),
    "utility_category" VARCHAR(40) NOT NULL,
    "billing_address" TEXT,
    "tariff_id" UUID,
    "contract_id" UUID,
    "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "connected_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utility_meters" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "account_id" UUID,
    "property_id" UUID NOT NULL,
    "building_id" UUID,
    "floor_id" UUID,
    "space_id" UUID,
    "asset_id" UUID,
    "parent_meter_id" UUID,
    "meter_code" VARCHAR(60) NOT NULL,
    "serial_number" VARCHAR(80),
    "meter_type" VARCHAR(24) NOT NULL DEFAULT 'MAIN',
    "utility_category" VARCHAR(40) NOT NULL,
    "unit_of_measure" VARCHAR(16) NOT NULL,
    "multiplier" DECIMAL(10,4) NOT NULL DEFAULT 1,
    "rollover_limit" DECIMAL(14,3),
    "last_reading_value" DECIMAL(14,3),
    "last_reading_at" TIMESTAMP(3),
    "calibration_date" TIMESTAMP(3),
    "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_meters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utility_tariffs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "provider_id" UUID,
    "name" VARCHAR(140) NOT NULL,
    "utility_category" VARCHAR(40) NOT NULL,
    "unit_of_measure" VARCHAR(16) NOT NULL,
    "fixed_charge_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "slabs_json" JSONB NOT NULL,
    "tax_rate_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "demand_charge_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "effective_from" TIMESTAMP(3) NOT NULL,
    "effective_to" TIMESTAMP(3),
    "status" VARCHAR(24) NOT NULL DEFAULT 'APPROVED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_tariffs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utility_bills" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bill_number" VARCHAR(60) NOT NULL,
    "account_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "meter_id" UUID,
    "tariff_id" UUID,
    "billing_period_start" TIMESTAMP(3) NOT NULL,
    "billing_period_end" TIMESTAMP(3) NOT NULL,
    "issue_date" TIMESTAMP(3) NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "previous_reading" DECIMAL(14,3),
    "current_reading" DECIMAL(14,3),
    "consumption_qty" DECIMAL(14,3) NOT NULL,
    "fixed_charge_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "variable_charge_inr" DECIMAL(14,2) NOT NULL,
    "tax_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "surcharges_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_amount_inr" DECIMAL(14,2) NOT NULL,
    "bill_source" VARCHAR(32) NOT NULL DEFAULT 'PROVIDER_ISSUED',
    "verification_status" VARCHAR(24) NOT NULL DEFAULT 'RECEIVED',
    "payment_status" VARCHAR(24) NOT NULL DEFAULT 'UNPAID',
    "expense_id" UUID,
    "document_id" UUID,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_bills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utility_allocations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bill_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "allocation_method" VARCHAR(32) NOT NULL,
    "period_label" VARCHAR(40) NOT NULL,
    "total_allocated_inr" DECIMAL(14,2) NOT NULL,
    "breakdown_json" JSONB NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    "approved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utility_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_clients" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "client_type" VARCHAR(32) NOT NULL DEFAULT 'ORG_INTEGRATION',
    "scopes_json" JSONB NOT NULL,
    "rate_limit_per_min" INTEGER NOT NULL DEFAULT 60,
    "environment" VARCHAR(24) NOT NULL DEFAULT 'PRODUCTION',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "api_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_credentials" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "key_prefix" VARCHAR(32) NOT NULL,
    "secret_hash" VARCHAR(128) NOT NULL,
    "scopes_json" JSONB NOT NULL,
    "expires_at" TIMESTAMP(3),
    "last_used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_by_id" UUID,
    "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_subscriptions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "endpoint_url" VARCHAR(300) NOT NULL,
    "events_json" JSONB NOT NULL,
    "signing_secret_hash" VARCHAR(128) NOT NULL,
    "signing_secret_hint" VARCHAR(16) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "max_retries" INTEGER NOT NULL DEFAULT 3,
    "timeout_ms" INTEGER NOT NULL DEFAULT 5000,
    "last_delivered_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webhook_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_deliveries" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "event_id" VARCHAR(80) NOT NULL,
    "event_type" VARCHAR(80) NOT NULL,
    "payload_json" JSONB NOT NULL,
    "signature_header" VARCHAR(160) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'CREATED',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "http_status" INTEGER,
    "response_summary" VARCHAR(300),
    "next_retry_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_import_batches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "import_type" VARCHAR(40) NOT NULL,
    "file_format" VARCHAR(16) NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "dry_run" BOOLEAN NOT NULL DEFAULT true,
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "valid_rows" INTEGER NOT NULL DEFAULT 0,
    "error_rows" INTEGER NOT NULL DEFAULT 0,
    "imported_rows" INTEGER NOT NULL DEFAULT 0,
    "errors_json" JSONB,
    "preview_json" JSONB,
    "status" VARCHAR(24) NOT NULL DEFAULT 'VALIDATING',
    "created_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "data_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_export_jobs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "export_type" VARCHAR(40) NOT NULL,
    "file_format" VARCHAR(16) NOT NULL,
    "filters_json" JSONB,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "object_key" VARCHAR(400),
    "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    "requested_by_id" UUID NOT NULL,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_export_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_categories_tenant_id_code_key" ON "document_categories"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "document_records_tenant_id_category_code_status_idx" ON "document_records"("tenant_id", "category_code", "status");

-- CreateIndex
CREATE INDEX "document_records_tenant_id_module_type_entity_id_idx" ON "document_records"("tenant_id", "module_type", "entity_id");

-- CreateIndex
CREATE INDEX "document_records_tenant_id_expiry_date_idx" ON "document_records"("tenant_id", "expiry_date");

-- CreateIndex
CREATE UNIQUE INDEX "document_records_tenant_id_document_number_key" ON "document_records"("tenant_id", "document_number");

-- CreateIndex
CREATE INDEX "document_versions_tenant_id_document_id_idx" ON "document_versions"("tenant_id", "document_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_versions_document_id_version_number_key" ON "document_versions"("document_id", "version_number");

-- CreateIndex
CREATE INDEX "document_approvals_tenant_id_document_id_decision_idx" ON "document_approvals"("tenant_id", "document_id", "decision");

-- CreateIndex
CREATE UNIQUE INDEX "document_retention_policies_tenant_id_category_code_key" ON "document_retention_policies"("tenant_id", "category_code");

-- CreateIndex
CREATE INDEX "document_legal_holds_tenant_id_document_id_status_idx" ON "document_legal_holds"("tenant_id", "document_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "contract_templates_tenant_id_code_version_key" ON "contract_templates"("tenant_id", "code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "contract_clauses_tenant_id_code_version_key" ON "contract_clauses"("tenant_id", "code", "version");

-- CreateIndex
CREATE INDEX "contract_lifecycles_tenant_id_status_expiry_date_idx" ON "contract_lifecycles"("tenant_id", "status", "expiry_date");

-- CreateIndex
CREATE UNIQUE INDEX "contract_lifecycles_tenant_id_contract_number_key" ON "contract_lifecycles"("tenant_id", "contract_number");

-- CreateIndex
CREATE INDEX "contract_amendments_tenant_id_contract_id_idx" ON "contract_amendments"("tenant_id", "contract_id");

-- CreateIndex
CREATE INDEX "contract_obligations_tenant_id_contract_id_status_due_date_idx" ON "contract_obligations"("tenant_id", "contract_id", "status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "signature_provider_configs_tenant_id_provider_key_key" ON "signature_provider_configs"("tenant_id", "provider_key");

-- CreateIndex
CREATE INDEX "signature_requests_tenant_id_status_idx" ON "signature_requests"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "signature_requests_tenant_id_request_number_key" ON "signature_requests"("tenant_id", "request_number");

-- CreateIndex
CREATE INDEX "signature_participants_tenant_id_signature_request_id_idx" ON "signature_participants"("tenant_id", "signature_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "signature_events_tenant_id_provider_event_id_key" ON "signature_events"("tenant_id", "provider_event_id");

-- CreateIndex
CREATE INDEX "utility_providers_tenant_id_category_idx" ON "utility_providers"("tenant_id", "category");

-- CreateIndex
CREATE INDEX "utility_accounts_tenant_id_property_id_idx" ON "utility_accounts"("tenant_id", "property_id");

-- CreateIndex
CREATE UNIQUE INDEX "utility_accounts_tenant_id_consumer_number_key" ON "utility_accounts"("tenant_id", "consumer_number");

-- CreateIndex
CREATE INDEX "utility_meters_tenant_id_property_id_utility_category_idx" ON "utility_meters"("tenant_id", "property_id", "utility_category");

-- CreateIndex
CREATE UNIQUE INDEX "utility_meters_tenant_id_meter_code_key" ON "utility_meters"("tenant_id", "meter_code");

-- CreateIndex
CREATE INDEX "utility_tariffs_tenant_id_utility_category_effective_from_idx" ON "utility_tariffs"("tenant_id", "utility_category", "effective_from");

-- CreateIndex
CREATE INDEX "utility_bills_tenant_id_property_id_verification_status_idx" ON "utility_bills"("tenant_id", "property_id", "verification_status");

-- CreateIndex
CREATE UNIQUE INDEX "utility_bills_tenant_id_account_id_bill_number_key" ON "utility_bills"("tenant_id", "account_id", "bill_number");

-- CreateIndex
CREATE INDEX "utility_allocations_tenant_id_bill_id_idx" ON "utility_allocations"("tenant_id", "bill_id");

-- CreateIndex
CREATE INDEX "api_clients_tenant_id_is_active_idx" ON "api_clients"("tenant_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "api_credentials_key_prefix_key" ON "api_credentials"("key_prefix");

-- CreateIndex
CREATE INDEX "api_credentials_tenant_id_client_id_status_idx" ON "api_credentials"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "webhook_subscriptions_tenant_id_is_active_idx" ON "webhook_subscriptions"("tenant_id", "is_active");

-- CreateIndex
CREATE INDEX "webhook_deliveries_tenant_id_status_next_retry_at_idx" ON "webhook_deliveries"("tenant_id", "status", "next_retry_at");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_deliveries_subscription_id_event_id_key" ON "webhook_deliveries"("subscription_id", "event_id");

-- CreateIndex
CREATE INDEX "data_import_batches_tenant_id_import_type_status_idx" ON "data_import_batches"("tenant_id", "import_type", "status");

-- CreateIndex
CREATE INDEX "data_export_jobs_tenant_id_export_type_status_idx" ON "data_export_jobs"("tenant_id", "export_type", "status");

-- AddForeignKey
ALTER TABLE "document_categories" ADD CONSTRAINT "document_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_records" ADD CONSTRAINT "document_records_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_versions" ADD CONSTRAINT "document_versions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "document_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_approvals" ADD CONSTRAINT "document_approvals_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_approvals" ADD CONSTRAINT "document_approvals_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "document_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_retention_policies" ADD CONSTRAINT "document_retention_policies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_legal_holds" ADD CONSTRAINT "document_legal_holds_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_legal_holds" ADD CONSTRAINT "document_legal_holds_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "document_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_templates" ADD CONSTRAINT "contract_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_clauses" ADD CONSTRAINT "contract_clauses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_lifecycles" ADD CONSTRAINT "contract_lifecycles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_amendments" ADD CONSTRAINT "contract_amendments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_amendments" ADD CONSTRAINT "contract_amendments_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contract_lifecycles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_obligations" ADD CONSTRAINT "contract_obligations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_obligations" ADD CONSTRAINT "contract_obligations_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contract_lifecycles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signature_provider_configs" ADD CONSTRAINT "signature_provider_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signature_requests" ADD CONSTRAINT "signature_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signature_participants" ADD CONSTRAINT "signature_participants_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signature_participants" ADD CONSTRAINT "signature_participants_signature_request_id_fkey" FOREIGN KEY ("signature_request_id") REFERENCES "signature_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signature_events" ADD CONSTRAINT "signature_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "signature_events" ADD CONSTRAINT "signature_events_signature_request_id_fkey" FOREIGN KEY ("signature_request_id") REFERENCES "signature_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_providers" ADD CONSTRAINT "utility_providers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_accounts" ADD CONSTRAINT "utility_accounts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_accounts" ADD CONSTRAINT "utility_accounts_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "utility_providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_meters" ADD CONSTRAINT "utility_meters_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_meters" ADD CONSTRAINT "utility_meters_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "utility_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_tariffs" ADD CONSTRAINT "utility_tariffs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_tariffs" ADD CONSTRAINT "utility_tariffs_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "utility_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_bills" ADD CONSTRAINT "utility_bills_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_bills" ADD CONSTRAINT "utility_bills_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "utility_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_allocations" ADD CONSTRAINT "utility_allocations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "utility_allocations" ADD CONSTRAINT "utility_allocations_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "utility_bills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_clients" ADD CONSTRAINT "api_clients_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_credentials" ADD CONSTRAINT "api_credentials_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_credentials" ADD CONSTRAINT "api_credentials_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "api_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_subscriptions" ADD CONSTRAINT "webhook_subscriptions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "webhook_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_import_batches" ADD CONSTRAINT "data_import_batches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_export_jobs" ADD CONSTRAINT "data_export_jobs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Enable & Force Row Level Security on all Phase 17 tenant-scoped tables
DO $$
DECLARE
  strict_tenant_tables TEXT[] := ARRAY[
    'document_categories',
    'document_records',
    'document_versions',
    'document_approvals',
    'document_retention_policies',
    'document_legal_holds',
    'contract_templates',
    'contract_clauses',
    'contract_lifecycles',
    'contract_amendments',
    'contract_obligations',
    'signature_provider_configs',
    'signature_requests',
    'signature_participants',
    'signature_events',
    'utility_providers',
    'utility_accounts',
    'utility_meters',
    'utility_tariffs',
    'utility_bills',
    'utility_allocations',
    'api_clients',
    'api_credentials',
    'webhook_subscriptions',
    'webhook_deliveries',
    'data_import_batches',
    'data_export_jobs'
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
