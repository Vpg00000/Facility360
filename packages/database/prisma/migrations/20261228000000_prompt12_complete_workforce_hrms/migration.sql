-- Prompt 12: Complete Workforce Management, HRMS, Attendance, Roster, Payroll & Housekeeping

ALTER TABLE "employees"
  ADD COLUMN IF NOT EXISTS "person_id" UUID,
  ADD COLUMN IF NOT EXISTS "workforce_category" VARCHAR(32) NOT NULL DEFAULT 'DIRECT_EMPLOYEE',
  ADD COLUMN IF NOT EXISTS "employment_type" VARCHAR(32) NOT NULL DEFAULT 'FULL_TIME',
  ADD COLUMN IF NOT EXISTS "lifecycle_status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "manager_id" UUID,
  ADD COLUMN IF NOT EXISTS "job_position_id" UUID,
  ADD COLUMN IF NOT EXISTS "provider_name" VARCHAR(160),
  ADD COLUMN IF NOT EXISTS "joining_date" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "probation_end_date" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "contract_end_date" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "separation_date" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "separation_reason" VARCHAR(160);

CREATE TABLE IF NOT EXISTS "job_positions" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "department" VARCHAR(80) NOT NULL,
  "grade" VARCHAR(40),
  "headcount_limit" INTEGER NOT NULL DEFAULT 1,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "job_positions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "job_positions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "job_positions_tenant_id_code_key" ON "job_positions"("tenant_id", "code");

DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "employees" ADD CONSTRAINT "employees_job_position_id_fkey" FOREIGN KEY ("job_position_id") REFERENCES "job_positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "employees_tenant_id_lifecycle_status_idx" ON "employees"("tenant_id", "lifecycle_status");

CREATE TABLE IF NOT EXISTS "employee_documents" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "category" VARCHAR(50) NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "reference_number" VARCHAR(100),
  "issue_date" TIMESTAMP(3),
  "expiry_date" TIMESTAMP(3),
  "verification_status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  "storage_key" VARCHAR(300),
  "uploaded_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_documents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "employee_documents_tenant_id_employee_id_idx" ON "employee_documents"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "employee_skills" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "skill_name" VARCHAR(100) NOT NULL,
  "category" VARCHAR(60) NOT NULL,
  "level" VARCHAR(30) NOT NULL DEFAULT 'INTERMEDIATE',
  "certified_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "verification_status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_skills_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_skills_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_skills_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "employee_skills_tenant_id_employee_id_idx" ON "employee_skills"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "employee_trainings" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "programme_name" VARCHAR(160) NOT NULL,
  "provider" VARCHAR(120),
  "training_date" TIMESTAMP(3) NOT NULL,
  "duration_hours" DECIMAL(6,2) NOT NULL DEFAULT 1,
  "result" VARCHAR(30) NOT NULL DEFAULT 'COMPLETED',
  "certificate_ref" VARCHAR(120),
  "renewal_date" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_trainings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_trainings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_trainings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "employee_trainings_tenant_id_employee_id_idx" ON "employee_trainings"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "employee_performance_reviews" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "reviewer_id" UUID NOT NULL,
  "cycle_name" VARCHAR(80) NOT NULL,
  "period_start" TIMESTAMP(3) NOT NULL,
  "period_end" TIMESTAMP(3) NOT NULL,
  "rating" INTEGER,
  "summary" TEXT,
  "status" VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  "acknowledged_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "employee_performance_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "employee_performance_reviews_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "employee_performance_reviews_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "employee_performance_reviews_tenant_id_employee_id_idx" ON "employee_performance_reviews"("tenant_id", "employee_id");

CREATE TABLE IF NOT EXISTS "workforce_deployments" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "property_id" UUID NOT NULL,
  "department" VARCHAR(80),
  "role_label" VARCHAR(80),
  "start_date" TIMESTAMP(3) NOT NULL,
  "end_date" TIMESTAMP(3),
  "status" VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',
  "is_primary" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workforce_deployments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workforce_deployments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "workforce_deployments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "workforce_deployments_tenant_id_property_id_status_idx" ON "workforce_deployments"("tenant_id", "property_id", "status");
CREATE INDEX IF NOT EXISTS "workforce_deployments_tenant_id_employee_id_status_idx" ON "workforce_deployments"("tenant_id", "employee_id", "status");

CREATE TABLE IF NOT EXISTS "workforce_roster_entries" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "property_id" UUID NOT NULL,
  "shift_id" UUID NOT NULL,
  "roster_date" TIMESTAMP(3) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED',
  "notes" TEXT,
  "published_at" TIMESTAMP(3),
  "created_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workforce_roster_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workforce_roster_entries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "workforce_roster_entries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "workforce_roster_entries_tenant_id_employee_id_roster_date_shift_id_key" ON "workforce_roster_entries"("tenant_id", "employee_id", "roster_date", "shift_id");
CREATE INDEX IF NOT EXISTS "workforce_roster_entries_tenant_id_property_id_roster_date_idx" ON "workforce_roster_entries"("tenant_id", "property_id", "roster_date");

CREATE TABLE IF NOT EXISTS "attendance_correction_requests" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "attendance_record_id" UUID NOT NULL,
  "requested_check_in_at" TIMESTAMP(3),
  "requested_check_out_at" TIMESTAMP(3),
  "reason" TEXT NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED',
  "reviewed_by_id" UUID,
  "reviewed_at" TIMESTAMP(3),
  "review_notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_correction_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "attendance_correction_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "attendance_correction_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "attendance_correction_requests_tenant_id_employee_id_status_idx" ON "attendance_correction_requests"("tenant_id", "employee_id", "status");

CREATE TABLE IF NOT EXISTS "attendance_devices" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "property_id" UUID NOT NULL,
  "provider_key" VARCHAR(60) NOT NULL,
  "device_code" VARCHAR(80) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "location_label" VARCHAR(120),
  "status" VARCHAR(30) NOT NULL DEFAULT 'UNCONFIGURED',
  "last_heartbeat_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_devices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "attendance_devices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "attendance_devices_tenant_id_device_code_key" ON "attendance_devices"("tenant_id", "device_code");
CREATE INDEX IF NOT EXISTS "attendance_devices_tenant_id_property_id_idx" ON "attendance_devices"("tenant_id", "property_id");

CREATE TABLE IF NOT EXISTS "holiday_calendars" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "property_id" UUID,
  "holiday_date" TIMESTAMP(3) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "category" VARCHAR(30) NOT NULL DEFAULT 'PUBLIC',
  "is_optional" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "holiday_calendars_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "holiday_calendars_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "holiday_calendars_tenant_id_holiday_date_idx" ON "holiday_calendars"("tenant_id", "holiday_date");

CREATE TABLE IF NOT EXISTS "leave_balance_ledgers" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "leave_type" VARCHAR(40) NOT NULL,
  "year" INTEGER NOT NULL,
  "opening_days" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "accrued_days" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "used_days" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "adjusted_days" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "closing_days" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "leave_balance_ledgers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "leave_balance_ledgers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "leave_balance_ledgers_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "leave_balance_ledgers_tenant_id_employee_id_leave_type_year_key" ON "leave_balance_ledgers"("tenant_id", "employee_id", "leave_type", "year");

CREATE TABLE IF NOT EXISTS "timesheet_entries" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "property_id" UUID NOT NULL,
  "work_order_id" UUID,
  "work_date" TIMESTAMP(3) NOT NULL,
  "minutes" INTEGER NOT NULL,
  "work_category" VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
  "notes" TEXT,
  "status" VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED',
  "approved_by_id" UUID,
  "approved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "timesheet_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "timesheet_entries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "timesheet_entries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "timesheet_entries_tenant_id_employee_id_work_date_idx" ON "timesheet_entries"("tenant_id", "employee_id", "work_date");

CREATE TABLE IF NOT EXISTS "payroll_periods" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "code" VARCHAR(40) NOT NULL,
  "period_start" TIMESTAMP(3) NOT NULL,
  "period_end" TIMESTAMP(3) NOT NULL,
  "cutoff_date" TIMESTAMP(3) NOT NULL,
  "status" VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  "exported_at" TIMESTAMP(3),
  "exported_by_id" UUID,
  "external_ack_ref" VARCHAR(160),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_periods_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_periods_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "payroll_periods_tenant_id_code_key" ON "payroll_periods"("tenant_id", "code");

CREATE TABLE IF NOT EXISTS "payroll_input_records" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "payroll_period_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "present_days" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "paid_leave_days" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "unpaid_leave_days" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "overtime_minutes" INTEGER NOT NULL DEFAULT 0,
  "timesheet_minutes" INTEGER NOT NULL DEFAULT 0,
  "gross_reference_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payroll_input_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payroll_input_records_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_input_records_payroll_period_id_fkey" FOREIGN KEY ("payroll_period_id") REFERENCES "payroll_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "payroll_input_records_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "payroll_input_records_tenant_id_payroll_period_id_employee_id_key" ON "payroll_input_records"("tenant_id", "payroll_period_id", "employee_id");

CREATE TABLE IF NOT EXISTS "housekeeping_tasks" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "zone_id" UUID NOT NULL,
  "property_id" UUID NOT NULL,
  "assigned_to_id" UUID,
  "scheduled_date" TIMESTAMP(3) NOT NULL,
  "status" VARCHAR(36) NOT NULL DEFAULT 'SCHEDULED',
  "checklist_results_json" JSONB,
  "quality_score" INTEGER,
  "rejection_reason" TEXT,
  "inspected_by_id" UUID,
  "inspected_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "housekeeping_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "housekeeping_tasks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "housekeeping_tasks_tenant_id_zone_id_scheduled_date_key" ON "housekeeping_tasks"("tenant_id", "zone_id", "scheduled_date");
CREATE INDEX IF NOT EXISTS "housekeeping_tasks_tenant_id_property_id_status_idx" ON "housekeeping_tasks"("tenant_id", "property_id", "status");

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'job_positions',
    'employee_documents',
    'employee_skills',
    'employee_trainings',
    'employee_performance_reviews',
    'workforce_deployments',
    'workforce_roster_entries',
    'attendance_correction_requests',
    'attendance_devices',
    'holiday_calendars',
    'leave_balance_ledgers',
    'timesheet_entries',
    'payroll_periods',
    'payroll_input_records',
    'housekeeping_tasks'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING (current_setting(''app.rls_bypass'', true) = ''true'' OR tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), '''')) WITH CHECK (current_setting(''app.rls_bypass'', true) = ''true'' OR tenant_id::text = NULLIF(current_setting(''app.current_tenant_id'', true), ''''))',
      t
    );
  END LOOP;
END $$;
