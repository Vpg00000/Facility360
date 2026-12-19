CREATE TYPE "LeaveRequestStatus" AS ENUM ('DRAFT','SUBMITTED','APPROVED','REJECTED','CANCELLED');
CREATE TYPE "OvertimeRequestStatus" AS ENUM ('SUBMITTED','APPROVED','REJECTED','PAID');

CREATE TABLE "leave_requests" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "leave_type" VARCHAR(40) NOT NULL,
  "start_date" TIMESTAMP(3) NOT NULL,
  "end_date" TIMESTAMP(3) NOT NULL,
  "reason" TEXT,
  "status" "LeaveRequestStatus" NOT NULL DEFAULT 'SUBMITTED',
  "approved_by_id" UUID,
  "approved_at" TIMESTAMP(3),
  "rejected_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "leave_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "leave_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "overtime_requests" (
  "id" UUID NOT NULL,
  "tenant_id" UUID NOT NULL,
  "employee_id" UUID NOT NULL,
  "work_date" TIMESTAMP(3) NOT NULL,
  "minutes" INTEGER NOT NULL,
  "reason" TEXT,
  "status" "OvertimeRequestStatus" NOT NULL DEFAULT 'SUBMITTED',
  "approved_by_id" UUID,
  "approved_at" TIMESTAMP(3),
  "rejected_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "overtime_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "overtime_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "overtime_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "leave_requests_tenant_id_employee_id_status_idx"
  ON "leave_requests"("tenant_id","employee_id","status");
CREATE INDEX "leave_requests_tenant_id_start_date_end_date_idx"
  ON "leave_requests"("tenant_id","start_date","end_date");
CREATE INDEX "overtime_requests_tenant_id_employee_id_status_idx"
  ON "overtime_requests"("tenant_id","employee_id","status");
CREATE INDEX "overtime_requests_tenant_id_work_date_idx"
  ON "overtime_requests"("tenant_id","work_date");

ALTER TABLE "leave_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "leave_requests" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON "leave_requests"
  USING (current_setting('app.rls_bypass', true) = 'true' OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK (current_setting('app.rls_bypass', true) = 'true' OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

ALTER TABLE "overtime_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "overtime_requests" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_policy ON "overtime_requests"
  USING (current_setting('app.rls_bypass', true) = 'true' OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK (current_setting('app.rls_bypass', true) = 'true' OR tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
