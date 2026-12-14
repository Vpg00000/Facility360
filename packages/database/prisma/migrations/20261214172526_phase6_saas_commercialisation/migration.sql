-- CreateEnum
CREATE TYPE "PaymentGatewayStatus" AS ENUM ('PENDING', 'CAPTURED', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "subscription_addons" (
    "id" UUID NOT NULL,
    "code" VARCHAR(60) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "feature_key" VARCHAR(80) NOT NULL,
    "limit_boost" INTEGER,
    "monthly_price_inr" DECIMAL(12,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_addons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_subscription_addons" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "addon_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "monthly_price_inr" DECIMAL(12,2) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    "activated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_subscription_addons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_payment_transactions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "plan_id" UUID,
    "billing_cycle" VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
    "gateway" VARCHAR(30) NOT NULL DEFAULT 'RAZORPAY',
    "gateway_order_id" VARCHAR(120) NOT NULL,
    "gateway_payment_id" VARCHAR(120),
    "gateway_signature" VARCHAR(256),
    "subtotal_inr" DECIMAL(12,2) NOT NULL,
    "gst_inr" DECIMAL(12,2) NOT NULL,
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "status" "PaymentGatewayStatus" NOT NULL DEFAULT 'PENDING',
    "failure_reason" VARCHAR(300),
    "paid_at" TIMESTAMP(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_webhook_events" (
    "id" UUID NOT NULL,
    "gateway" VARCHAR(30) NOT NULL DEFAULT 'RAZORPAY',
    "gateway_event_id" VARCHAR(140) NOT NULL,
    "event_type" VARCHAR(80) NOT NULL,
    "tenant_id" UUID,
    "payload_json" JSONB NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_records" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "metric_key" VARCHAR(80) NOT NULL,
    "metric_value" INTEGER NOT NULL,
    "period_label" VARCHAR(24) NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usage_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_number" VARCHAR(60) NOT NULL,
    "subject" VARCHAR(180) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "priority" VARCHAR(20) NOT NULL,
    "description" TEXT NOT NULL,
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "resolution_notes" TEXT,
    "created_by_id" UUID,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_comments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_id" UUID,
    "is_staff_reply" BOOLEAN NOT NULL DEFAULT false,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_addons_code_key" ON "subscription_addons"("code");

-- CreateIndex
CREATE INDEX "tenant_subscription_addons_tenant_id_status_idx" ON "tenant_subscription_addons"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_subscription_addons_tenant_id_addon_id_key" ON "tenant_subscription_addons"("tenant_id", "addon_id");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_payment_transactions_gateway_order_id_key" ON "subscription_payment_transactions"("gateway_order_id");

-- CreateIndex
CREATE INDEX "subscription_payment_transactions_tenant_id_status_created__idx" ON "subscription_payment_transactions"("tenant_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_webhook_events_gateway_event_id_key" ON "payment_webhook_events"("gateway_event_id");

-- CreateIndex
CREATE INDEX "payment_webhook_events_event_type_processed_at_idx" ON "payment_webhook_events"("event_type", "processed_at");

-- CreateIndex
CREATE INDEX "usage_records_tenant_id_metric_key_recorded_at_idx" ON "usage_records"("tenant_id", "metric_key", "recorded_at");

-- CreateIndex
CREATE INDEX "support_tickets_tenant_id_status_created_at_idx" ON "support_tickets"("tenant_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_tenant_id_ticket_number_key" ON "support_tickets"("tenant_id", "ticket_number");

-- CreateIndex
CREATE INDEX "support_ticket_comments_tenant_id_ticket_id_created_at_idx" ON "support_ticket_comments"("tenant_id", "ticket_id", "created_at");

-- AddForeignKey
ALTER TABLE "tenant_subscription_addons" ADD CONSTRAINT "tenant_subscription_addons_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_subscription_addons" ADD CONSTRAINT "tenant_subscription_addons_addon_id_fkey" FOREIGN KEY ("addon_id") REFERENCES "subscription_addons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_payment_transactions" ADD CONSTRAINT "subscription_payment_transactions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_comments" ADD CONSTRAINT "support_ticket_comments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================================
-- Phase 6 PostgreSQL Row-Level Security (RLS) Tenant Isolation Policies
-- ============================================================================
DO $$
DECLARE
  tbl text;
  phase6_tenant_tables text[] := ARRAY[
    'tenant_subscription_addons',
    'subscription_payment_transactions',
    'usage_records',
    'support_tickets',
    'support_ticket_comments'
  ];
BEGIN
  FOREACH tbl IN ARRAY phase6_tenant_tables LOOP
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
