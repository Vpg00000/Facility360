-- CreateTable
CREATE TABLE "industry_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "industry_type" VARCHAR(40) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "enabled_modules_json" JSONB NOT NULL,
    "sla_defaults_json" JSONB,
    "inspection_defaults_json" JSONB,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "industry_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contract_service_scopes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "contract_id" UUID NOT NULL,
    "property_id" UUID,
    "service_category" VARCHAR(40) NOT NULL,
    "sla_target_mins" INTEGER NOT NULL DEFAULT 240,
    "responsible_team" VARCHAR(80) NOT NULL,
    "charge_treatment" VARCHAR(32) NOT NULL DEFAULT 'CONTRACTED',
    "rate_inr" DECIMAL(14,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_service_scopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enterprise_site_profiles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "site_code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "region" VARCHAR(80) NOT NULL,
    "cluster" VARCHAR(80),
    "customer_id" UUID,
    "contract_id" UUID,
    "property_id" UUID NOT NULL,
    "industry_type" VARCHAR(40) NOT NULL DEFAULT 'CORPORATE_OFFICE',
    "criticality" VARCHAR(24) NOT NULL DEFAULT 'STANDARD',
    "site_manager_id" UUID,
    "operating_hours" VARCHAR(80),
    "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enterprise_site_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_service_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "request_number" VARCHAR(60) NOT NULL,
    "customer_id" UUID,
    "contract_id" UUID,
    "property_id" UUID NOT NULL,
    "service_category" VARCHAR(40) NOT NULL,
    "priority" VARCHAR(24) NOT NULL DEFAULT 'MEDIUM',
    "description" TEXT NOT NULL,
    "charge_treatment" VARCHAR(32) NOT NULL DEFAULT 'CONTRACTED',
    "estimated_cost_inr" DECIMAL(14,2),
    "customer_approval_status" VARCHAR(32) NOT NULL DEFAULT 'NOT_REQUIRED',
    "routed_module" VARCHAR(32),
    "routed_entity_id" UUID,
    "status" VARCHAR(32) NOT NULL DEFAULT 'RECEIVED',
    "requested_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facility_service_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospitality_room_statuses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "room_number" VARCHAR(40) NOT NULL,
    "room_type" VARCHAR(40) NOT NULL DEFAULT 'STANDARD',
    "operational_status" VARCHAR(32) NOT NULL DEFAULT 'VACANT_CLEAN',
    "housekeeping_ok" BOOLEAN NOT NULL DEFAULT true,
    "maintenance_hold" BOOLEAN NOT NULL DEFAULT false,
    "inspection_ok" BOOLEAN NOT NULL DEFAULT true,
    "assigned_to_id" UUID,
    "last_inspected_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hospitality_room_statuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "environmental_readings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "area_label" VARCHAR(120) NOT NULL,
    "parameter_type" VARCHAR(32) NOT NULL,
    "value" DECIMAL(10,2) NOT NULL,
    "unit" VARCHAR(16) NOT NULL,
    "min_threshold" DECIMAL(10,2),
    "max_threshold" DECIMAL(10,2),
    "is_alert" BOOLEAN NOT NULL DEFAULT false,
    "source_type" VARCHAR(24) NOT NULL DEFAULT 'MANUAL',
    "recorded_by_id" UUID NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "environmental_readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouse_dock_schedules" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "property_id" UUID NOT NULL,
    "dock_code" VARCHAR(40) NOT NULL,
    "vehicle_ref" VARCHAR(60),
    "purpose" VARCHAR(160) NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'SCHEDULED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "warehouse_dock_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_permits" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "permit_number" VARCHAR(60) NOT NULL,
    "property_id" UUID NOT NULL,
    "work_order_id" UUID,
    "permit_type" VARCHAR(40) NOT NULL,
    "location" VARCHAR(160) NOT NULL,
    "work_description" TEXT NOT NULL,
    "hazard_checklist_json" JSONB,
    "isolation_ref" VARCHAR(80),
    "valid_from" TIMESTAMP(3) NOT NULL,
    "valid_until" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'REQUESTED',
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "closed_by_id" UUID,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "work_permits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "industry_templates_tenant_id_code_key" ON "industry_templates"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "contract_service_scopes_tenant_id_contract_id_service_categ_idx" ON "contract_service_scopes"("tenant_id", "contract_id", "service_category");

-- CreateIndex
CREATE INDEX "enterprise_site_profiles_tenant_id_region_industry_type_idx" ON "enterprise_site_profiles"("tenant_id", "region", "industry_type");

-- CreateIndex
CREATE UNIQUE INDEX "enterprise_site_profiles_tenant_id_site_code_key" ON "enterprise_site_profiles"("tenant_id", "site_code");

-- CreateIndex
CREATE INDEX "facility_service_requests_tenant_id_property_id_status_idx" ON "facility_service_requests"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "facility_service_requests_tenant_id_request_number_key" ON "facility_service_requests"("tenant_id", "request_number");

-- CreateIndex
CREATE INDEX "hospitality_room_statuses_tenant_id_property_id_operational_idx" ON "hospitality_room_statuses"("tenant_id", "property_id", "operational_status");

-- CreateIndex
CREATE UNIQUE INDEX "hospitality_room_statuses_tenant_id_property_id_room_number_key" ON "hospitality_room_statuses"("tenant_id", "property_id", "room_number");

-- CreateIndex
CREATE INDEX "environmental_readings_tenant_id_property_id_parameter_type_idx" ON "environmental_readings"("tenant_id", "property_id", "parameter_type", "recorded_at");

-- CreateIndex
CREATE INDEX "warehouse_dock_schedules_tenant_id_property_id_starts_at_en_idx" ON "warehouse_dock_schedules"("tenant_id", "property_id", "starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "work_permits_tenant_id_property_id_status_idx" ON "work_permits"("tenant_id", "property_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "work_permits_tenant_id_permit_number_key" ON "work_permits"("tenant_id", "permit_number");

-- AddForeignKey
ALTER TABLE "industry_templates" ADD CONSTRAINT "industry_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contract_service_scopes" ADD CONSTRAINT "contract_service_scopes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enterprise_site_profiles" ADD CONSTRAINT "enterprise_site_profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_service_requests" ADD CONSTRAINT "facility_service_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hospitality_room_statuses" ADD CONSTRAINT "hospitality_room_statuses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "environmental_readings" ADD CONSTRAINT "environmental_readings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_dock_schedules" ADD CONSTRAINT "warehouse_dock_schedules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_permits" ADD CONSTRAINT "work_permits_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Enable & Force Row Level Security on all Phase 16 tenant-scoped tables
DO $$
DECLARE
  strict_tenant_tables TEXT[] := ARRAY[
    'industry_templates',
    'contract_service_scopes',
    'enterprise_site_profiles',
    'facility_service_requests',
    'hospitality_room_statuses',
    'environmental_readings',
    'warehouse_dock_schedules',
    'work_permits'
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
