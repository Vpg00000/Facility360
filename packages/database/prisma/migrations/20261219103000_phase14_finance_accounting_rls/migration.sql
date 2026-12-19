-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "approved_at" TIMESTAMP(3),
ADD COLUMN     "approved_by_id" UUID,
ADD COLUMN     "expense_number" VARCHAR(60),
ADD COLUMN     "is_recurring" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "payment_status" VARCHAR(24) NOT NULL DEFAULT 'UNPAID',
ADD COLUMN     "recurrence_interval" VARCHAR(24),
ADD COLUMN     "rejection_reason" TEXT,
ADD COLUMN     "status" VARCHAR(32) NOT NULL DEFAULT 'APPROVED',
ADD COLUMN     "submitted_by_id" UUID;

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "allocated_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "invoice_category" VARCHAR(40) NOT NULL DEFAULT 'STANDARD',
ADD COLUMN     "paid_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "remarks" TEXT,
ADD COLUMN     "resident_user_id" UUID,
ADD COLUMN     "source_entity_id" UUID,
ADD COLUMN     "source_module" VARCHAR(40),
ADD COLUMN     "terms" TEXT,
ADD COLUMN     "unit_id" UUID;

-- AlterTable
ALTER TABLE "journal_entries" ADD COLUMN     "approved_at" TIMESTAMP(3),
ADD COLUMN     "approved_by_id" UUID,
ADD COLUMN     "period_id" UUID,
ADD COLUMN     "posted_at" TIMESTAMP(3),
ADD COLUMN     "reversed_entry_id" UUID,
ADD COLUMN     "status" VARCHAR(24) NOT NULL DEFAULT 'POSTED';

-- CreateTable
CREATE TABLE "chart_accounts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(140) NOT NULL,
    "description" TEXT,
    "account_class" VARCHAR(24) NOT NULL,
    "category" VARCHAR(60) NOT NULL,
    "normal_balance" VARCHAR(12) NOT NULL,
    "parent_id" UUID,
    "property_id" UUID,
    "cost_centre_id" UUID,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chart_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_periods" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "fiscal_year" VARCHAR(16) NOT NULL,
    "period_code" VARCHAR(24) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'OPEN',
    "locked_by_id" UUID,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_payments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "payment_number" VARCHAR(60) NOT NULL,
    "invoice_id" UUID,
    "client_id" UUID,
    "property_id" UUID,
    "unit_id" UUID,
    "payer_user_id" UUID,
    "payer_name" VARCHAR(160) NOT NULL,
    "payment_method" VARCHAR(32) NOT NULL,
    "gateway_provider" VARCHAR(32),
    "gateway_order_id" VARCHAR(120),
    "gateway_payment_id" VARCHAR(120),
    "amount_inr" DECIMAL(14,2) NOT NULL,
    "allocated_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currency" VARCHAR(8) NOT NULL DEFAULT 'INR',
    "status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "settlement_status" VARCHAR(24) NOT NULL DEFAULT 'UNSETTLED',
    "manual_reference" VARCHAR(120),
    "submitted_by_id" UUID,
    "verified_by_id" UUID,
    "verified_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_allocations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "amount_inr" DECIMAL(14,2) NOT NULL,
    "allocated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_receipts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "receipt_number" VARCHAR(60) NOT NULL,
    "payment_id" UUID NOT NULL,
    "invoice_id" UUID,
    "payer_name" VARCHAR(160) NOT NULL,
    "amount_inr" DECIMAL(14,2) NOT NULL,
    "currency" VARCHAR(8) NOT NULL DEFAULT 'INR',
    "issued_by_id" UUID,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_copy" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "finance_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_refunds" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "refund_number" VARCHAR(60) NOT NULL,
    "payment_id" UUID NOT NULL,
    "invoice_id" UUID,
    "requested_amount_inr" DECIMAL(14,2) NOT NULL,
    "approved_amount_inr" DECIMAL(14,2),
    "reason" TEXT NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'REQUESTED',
    "gateway_refund_id" VARCHAR(120),
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_bills" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bill_number" VARCHAR(60) NOT NULL,
    "vendor_invoice_no" VARCHAR(80) NOT NULL,
    "vendor_id" UUID NOT NULL,
    "purchase_order_id" UUID,
    "grn_id" UUID,
    "property_id" UUID,
    "cost_centre_id" UUID,
    "bill_date" TIMESTAMP(3) NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "subtotal_inr" DECIMAL(14,2) NOT NULL,
    "tax_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_inr" DECIMAL(14,2) NOT NULL,
    "paid_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "match_status" VARCHAR(32) NOT NULL DEFAULT 'UNMATCHED',
    "status" VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_bills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_bill_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bill_id" UUID NOT NULL,
    "item_id" UUID,
    "description" VARCHAR(240) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price_inr" DECIMAL(14,2) NOT NULL,
    "tax_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "line_total_inr" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "vendor_bill_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_payments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "payment_number" VARCHAR(60) NOT NULL,
    "bill_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "payment_method" VARCHAR(32) NOT NULL,
    "reference_note" VARCHAR(160),
    "amount_inr" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'REQUESTED',
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "confirmed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_bank_accounts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "display_name" VARCHAR(140) NOT NULL,
    "bank_name" VARCHAR(120) NOT NULL,
    "branch_name" VARCHAR(120),
    "account_type" VARCHAR(32) NOT NULL DEFAULT 'CURRENT',
    "account_number_masked" VARCHAR(32) NOT NULL,
    "account_number_encrypted" TEXT NOT NULL,
    "ifsc_code" VARCHAR(24),
    "chart_account_id" UUID,
    "opening_balance_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "org_bank_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_statements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bank_account_id" UUID NOT NULL,
    "source_file_name" VARCHAR(200) NOT NULL,
    "period_from" TIMESTAMP(3) NOT NULL,
    "period_to" TIMESTAMP(3) NOT NULL,
    "opening_balance_inr" DECIMAL(14,2) NOT NULL,
    "closing_balance_inr" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'IMPORTED',
    "imported_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bank_statements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_statement_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "statement_id" UUID NOT NULL,
    "tx_date" TIMESTAMP(3) NOT NULL,
    "description" VARCHAR(240) NOT NULL,
    "reference" VARCHAR(120),
    "debit_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "credit_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "running_balance_inr" DECIMAL(14,2),
    "match_status" VARCHAR(32) NOT NULL DEFAULT 'UNMATCHED',
    "matched_entity_type" VARCHAR(40),
    "matched_entity_id" UUID,

    CONSTRAINT "bank_statement_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_reconciliations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "bank_account_id" UUID NOT NULL,
    "statement_id" UUID NOT NULL,
    "statement_balance_inr" DECIMAL(14,2) NOT NULL,
    "book_balance_inr" DECIMAL(14,2) NOT NULL,
    "variance_inr" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bank_reconciliations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chart_accounts_tenant_id_account_class_is_active_idx" ON "chart_accounts"("tenant_id", "account_class", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "chart_accounts_tenant_id_code_key" ON "chart_accounts"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "financial_periods_tenant_id_start_date_end_date_idx" ON "financial_periods"("tenant_id", "start_date", "end_date");

-- CreateIndex
CREATE UNIQUE INDEX "financial_periods_tenant_id_period_code_key" ON "financial_periods"("tenant_id", "period_code");

-- CreateIndex
CREATE INDEX "customer_payments_tenant_id_status_property_id_idx" ON "customer_payments"("tenant_id", "status", "property_id");

-- CreateIndex
CREATE INDEX "customer_payments_gateway_order_id_idx" ON "customer_payments"("gateway_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_payments_tenant_id_payment_number_key" ON "customer_payments"("tenant_id", "payment_number");

-- CreateIndex
CREATE INDEX "payment_allocations_tenant_id_invoice_id_idx" ON "payment_allocations"("tenant_id", "invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "finance_receipts_tenant_id_receipt_number_key" ON "finance_receipts"("tenant_id", "receipt_number");

-- CreateIndex
CREATE UNIQUE INDEX "finance_receipts_tenant_id_payment_id_key" ON "finance_receipts"("tenant_id", "payment_id");

-- CreateIndex
CREATE INDEX "finance_refunds_tenant_id_status_idx" ON "finance_refunds"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "finance_refunds_tenant_id_refund_number_key" ON "finance_refunds"("tenant_id", "refund_number");

-- CreateIndex
CREATE INDEX "vendor_bills_tenant_id_vendor_id_status_idx" ON "vendor_bills"("tenant_id", "vendor_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_bills_tenant_id_bill_number_key" ON "vendor_bills"("tenant_id", "bill_number");

-- CreateIndex
CREATE INDEX "vendor_bill_lines_tenant_id_bill_id_idx" ON "vendor_bill_lines"("tenant_id", "bill_id");

-- CreateIndex
CREATE INDEX "vendor_payments_tenant_id_bill_id_status_idx" ON "vendor_payments"("tenant_id", "bill_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_payments_tenant_id_payment_number_key" ON "vendor_payments"("tenant_id", "payment_number");

-- CreateIndex
CREATE INDEX "org_bank_accounts_tenant_id_is_active_idx" ON "org_bank_accounts"("tenant_id", "is_active");

-- CreateIndex
CREATE INDEX "bank_statements_tenant_id_bank_account_id_idx" ON "bank_statements"("tenant_id", "bank_account_id");

-- CreateIndex
CREATE INDEX "bank_statement_lines_tenant_id_statement_id_match_status_idx" ON "bank_statement_lines"("tenant_id", "statement_id", "match_status");

-- CreateIndex
CREATE INDEX "bank_reconciliations_tenant_id_bank_account_id_status_idx" ON "bank_reconciliations"("tenant_id", "bank_account_id", "status");

-- AddForeignKey
ALTER TABLE "chart_accounts" ADD CONSTRAINT "chart_accounts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chart_accounts" ADD CONSTRAINT "chart_accounts_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "chart_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_periods" ADD CONSTRAINT "financial_periods_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_payments" ADD CONSTRAINT "customer_payments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "customer_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_allocations" ADD CONSTRAINT "payment_allocations_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_receipts" ADD CONSTRAINT "finance_receipts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_receipts" ADD CONSTRAINT "finance_receipts_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "customer_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_receipts" ADD CONSTRAINT "finance_receipts_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_refunds" ADD CONSTRAINT "finance_refunds_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_refunds" ADD CONSTRAINT "finance_refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "customer_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_refunds" ADD CONSTRAINT "finance_refunds_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bills" ADD CONSTRAINT "vendor_bills_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bill_lines" ADD CONSTRAINT "vendor_bill_lines_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "vendor_bills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payments" ADD CONSTRAINT "vendor_payments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_payments" ADD CONSTRAINT "vendor_payments_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "vendor_bills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "org_bank_accounts" ADD CONSTRAINT "org_bank_accounts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_statements" ADD CONSTRAINT "bank_statements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_statements" ADD CONSTRAINT "bank_statements_bank_account_id_fkey" FOREIGN KEY ("bank_account_id") REFERENCES "org_bank_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_statement_lines" ADD CONSTRAINT "bank_statement_lines_statement_id_fkey" FOREIGN KEY ("statement_id") REFERENCES "bank_statements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_reconciliations" ADD CONSTRAINT "bank_reconciliations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_reconciliations" ADD CONSTRAINT "bank_reconciliations_bank_account_id_fkey" FOREIGN KEY ("bank_account_id") REFERENCES "org_bank_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_reconciliations" ADD CONSTRAINT "bank_reconciliations_statement_id_fkey" FOREIGN KEY ("statement_id") REFERENCES "bank_statements"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Enable & Force Row Level Security on all Phase 14 tenant-scoped tables
DO $$
DECLARE
  strict_tenant_tables TEXT[] := ARRAY[
    'chart_accounts',
    'financial_periods',
    'customer_payments',
    'payment_allocations',
    'finance_receipts',
    'finance_refunds',
    'vendor_bills',
    'vendor_bill_lines',
    'vendor_payments',
    'org_bank_accounts',
    'bank_statements',
    'bank_statement_lines',
    'bank_reconciliations'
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

-- Seed Phase 14 granular permissions idempotently
INSERT INTO "permissions" ("id", "code", "name", "module", "domain", "resource", "action", "description", "sensitivity")
VALUES
  (gen_random_uuid(), 'fin:payments:verify', 'Verify Manual Payments', 'Finance', 'fin', 'payments', 'verify', 'Verify manual payments and approve vendor payments', 'SENSITIVE'),
  (gen_random_uuid(), 'fin:accounts:manage', 'Manage Chart of Accounts & Periods', 'Finance', 'fin', 'accounts', 'manage', 'Manage chart of accounts and financial periods', 'SENSITIVE'),
  (gen_random_uuid(), 'fin:journals:post', 'Post & Reverse Journals', 'Finance', 'fin', 'journals', 'post', 'Approve, post, and reverse accounting journal entries', 'SENSITIVE'),
  (gen_random_uuid(), 'fin:banking:manage', 'Manage Bank Accounts & Reconciliation', 'Finance', 'fin', 'banking', 'manage', 'Manage bank accounts, statements, and reconciliations', 'SENSITIVE')
ON CONFLICT ("code") DO NOTHING;

DO $$
BEGIN
  PERFORM set_config('app.rls_bypass', 'true', true);
  INSERT INTO "role_permissions" ("id", "role_id", "permission_id")
  SELECT gen_random_uuid(), r."id", p."id"
  FROM "roles" r
  JOIN "permissions" p ON p."code" IN (
    'fin:payments:verify',
    'fin:accounts:manage',
    'fin:journals:post',
    'fin:banking:manage'
  )
  WHERE r."code" IN ('ORG_OWNER', 'ORG_FINANCE_MANAGER')
  ON CONFLICT ("role_id", "permission_id") DO NOTHING;
END $$;
