-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'SUBMITTED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'PENDING_APPROVAL';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'SENT_TO_VENDOR';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'ACKNOWLEDGED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'FULLY_RECEIVED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'CLOSED';
ALTER TYPE "PurchaseOrderStatus" ADD VALUE 'REJECTED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StockMovementType" ADD VALUE 'STOCK_RETURN';
ALTER TYPE "StockMovementType" ADD VALUE 'STOCK_TRANSFER_OUT';
ALTER TYPE "StockMovementType" ADD VALUE 'STOCK_TRANSFER_IN';
ALTER TYPE "StockMovementType" ADD VALUE 'RESERVATION';
ALTER TYPE "StockMovementType" ADD VALUE 'RESERVATION_RELEASE';
ALTER TYPE "StockMovementType" ADD VALUE 'STOCK_FOUND';
ALTER TYPE "StockMovementType" ADD VALUE 'STOCK_LOST';
ALTER TYPE "StockMovementType" ADD VALUE 'STOCK_DAMAGE';
ALTER TYPE "StockMovementType" ADD VALUE 'STOCK_EXPIRY';
ALTER TYPE "StockMovementType" ADD VALUE 'SUPPLIER_RETURN';
ALTER TYPE "StockMovementType" ADD VALUE 'OPENING_BALANCE';

-- AlterTable
ALTER TABLE "goods_receipts" ADD COLUMN     "delivery_note_ref" VARCHAR(80),
ADD COLUMN     "inspection_status" VARCHAR(32) NOT NULL DEFAULT 'NOT_REQUIRED';

-- AlterTable
ALTER TABLE "inventory_items" ADD COLUMN     "barcode" VARCHAR(80),
ADD COLUMN     "brand" VARCHAR(120),
ADD COLUMN     "conversion_factor" DECIMAL(12,4) NOT NULL DEFAULT 1,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "issue_unit" VARCHAR(20),
ADD COLUMN     "item_type" VARCHAR(40) NOT NULL DEFAULT 'CONSUMABLE',
ADD COLUMN     "manufacturer" VARCHAR(120),
ADD COLUMN     "max_stock" DECIMAL(12,3),
ADD COLUMN     "min_stock" DECIMAL(12,3) NOT NULL DEFAULT 0,
ADD COLUMN     "model_number" VARCHAR(80),
ADD COLUMN     "preferred_vendor_id" UUID,
ADD COLUMN     "purchase_unit" VARCHAR(20),
ADD COLUMN     "standard_cost_inr" DECIMAL(14,2),
ADD COLUMN     "subcategory" VARCHAR(60),
ADD COLUMN     "track_batch" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "track_expiry" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "track_serial" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "valuation_method" VARCHAR(24) NOT NULL DEFAULT 'WEIGHTED_AVG';

-- AlterTable
ALTER TABLE "inventory_stores" ADD COLUMN     "department_id" UUID,
ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ownership_policy" VARCHAR(40) NOT NULL DEFAULT 'ORGANISATION_OWNED',
ADD COLUMN     "store_type" VARCHAR(40) NOT NULL DEFAULT 'PROPERTY_STORE',
ADD COLUMN     "storekeeper_id" UUID,
ADD COLUMN     "warehouse_id" UUID;

-- AlterTable
ALTER TABLE "purchase_orders" ADD COLUMN     "acknowledged_at" TIMESTAMP(3),
ADD COLUMN     "amendment_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "budget_check_status" VARCHAR(36) NOT NULL DEFAULT 'BUDGET_NOT_CONFIGURED',
ADD COLUMN     "currency" VARCHAR(8) NOT NULL DEFAULT 'INR',
ADD COLUMN     "discount_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "expected_delivery_at" TIMESTAMP(3),
ADD COLUMN     "freight_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "payment_terms" VARCHAR(80),
ADD COLUMN     "quotation_id" UUID,
ADD COLUMN     "requisition_id" UUID,
ADD COLUMN     "rfq_id" UUID,
ADD COLUMN     "sent_at" TIMESTAMP(3),
ADD COLUMN     "tax_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "warehouse_id" UUID;

-- AlterTable
ALTER TABLE "vendors" ADD COLUMN     "country_code" VARCHAR(8) NOT NULL DEFAULT 'IN',
ADD COLUMN     "currency" VARCHAR(8) NOT NULL DEFAULT 'INR',
ADD COLUMN     "lead_time_days" INTEGER,
ADD COLUMN     "legal_name" VARCHAR(180),
ADD COLUMN     "minimum_order_qty" INTEGER,
ADD COLUMN     "msme_number" VARCHAR(40),
ADD COLUMN     "operational_address" TEXT,
ADD COLUMN     "pan_number" VARCHAR(20),
ADD COLUMN     "payment_terms" VARCHAR(80),
ADD COLUMN     "portal_user_id" UUID,
ADD COLUMN     "registered_address" TEXT,
ADD COLUMN     "restriction_reason" TEXT,
ADD COLUMN     "risk_classification" VARCHAR(24) NOT NULL DEFAULT 'LOW',
ADD COLUMN     "tax_id" VARCHAR(40),
ADD COLUMN     "trading_name" VARCHAR(180),
ADD COLUMN     "vendor_code" VARCHAR(40),
ADD COLUMN     "vendor_type" VARCHAR(40) NOT NULL DEFAULT 'SUPPLIER',
ADD COLUMN     "verification_status" VARCHAR(40) NOT NULL DEFAULT 'APPROVED',
ADD COLUMN     "verified_at" TIMESTAMP(3),
ADD COLUMN     "verified_by_id" UUID,
ADD COLUMN     "website" VARCHAR(255);

-- CreateTable
CREATE TABLE "vendor_documents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "category" VARCHAR(60) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "storage_key" VARCHAR(400) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMP(3),
    "verified_by_id" UUID,
    "verified_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_bank_accounts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "account_holder_name" VARCHAR(160) NOT NULL,
    "bank_name" VARCHAR(120) NOT NULL,
    "branch_name" VARCHAR(120),
    "account_number_masked" VARCHAR(32) NOT NULL,
    "account_number_encrypted" TEXT NOT NULL,
    "ifsc_code" VARCHAR(24),
    "swift_code" VARCHAR(24),
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "verification_status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_bank_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_evaluations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "purchase_order_id" UUID,
    "evaluator_id" UUID NOT NULL,
    "period_label" VARCHAR(40) NOT NULL,
    "quality_rating" INTEGER NOT NULL,
    "price_rating" INTEGER NOT NULL,
    "delivery_rating" INTEGER NOT NULL,
    "service_rating" INTEGER NOT NULL,
    "overall_score" DECIMAL(4,2) NOT NULL,
    "observations" TEXT,
    "status" VARCHAR(24) NOT NULL DEFAULT 'APPROVED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" VARCHAR(40) NOT NULL DEFAULT 'CENTRAL',
    "branch_id" UUID,
    "property_id" UUID,
    "address" TEXT,
    "manager_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "storage_locations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "warehouse_id" UUID,
    "store_id" UUID NOT NULL,
    "parent_id" UUID,
    "location_type" VARCHAR(24) NOT NULL DEFAULT 'BIN',
    "code" VARCHAR(60) NOT NULL,
    "barcode" VARCHAR(80),
    "capacity" INTEGER,
    "allowed_category" VARCHAR(60),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "storage_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unit_conversions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "from_unit" VARCHAR(20) NOT NULL,
    "to_unit" VARCHAR(20) NOT NULL,
    "factor" DECIMAL(14,6) NOT NULL,
    "precision" INTEGER NOT NULL DEFAULT 3,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unit_conversions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_batches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "location_id" UUID,
    "vendor_id" UUID,
    "grn_id" UUID,
    "batch_number" VARCHAR(80) NOT NULL,
    "serial_number" VARCHAR(80),
    "mfg_date" TIMESTAMP(3),
    "expiry_date" TIMESTAMP(3),
    "quantity_on_hand" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "quantity_reserved" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "unit_cost_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" VARCHAR(24) NOT NULL DEFAULT 'AVAILABLE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_requisitions" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "req_number" VARCHAR(60) NOT NULL,
    "property_id" UUID,
    "department_id" UUID,
    "store_id" UUID,
    "cost_centre_id" UUID,
    "work_order_id" UUID,
    "category" VARCHAR(40) NOT NULL DEFAULT 'INVENTORY_PURCHASE',
    "priority" VARCHAR(24) NOT NULL DEFAULT 'MEDIUM',
    "purpose" TEXT NOT NULL,
    "required_date" TIMESTAMP(3),
    "estimated_total_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "budget_check_status" VARCHAR(36) NOT NULL DEFAULT 'BUDGET_NOT_CONFIGURED',
    "status" VARCHAR(36) NOT NULL DEFAULT 'DRAFT',
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_requisitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_requisition_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "requisition_id" UUID NOT NULL,
    "item_id" UUID,
    "description" VARCHAR(240) NOT NULL,
    "uom" VARCHAR(20) NOT NULL DEFAULT 'UNIT',
    "requested_qty" DECIMAL(12,3) NOT NULL,
    "ordered_qty" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "est_unit_cost_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "is_fixed_asset" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "purchase_requisition_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procurement_rfqs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "rfq_number" VARCHAR(60) NOT NULL,
    "requisition_id" UUID,
    "property_id" UUID,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "closing_date" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(36) NOT NULL DEFAULT 'DRAFT',
    "awarded_vendor_id" UUID,
    "award_rationale" TEXT,
    "awarded_by_id" UUID,
    "awarded_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "procurement_rfqs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "rfq_id" UUID NOT NULL,
    "item_id" UUID,
    "description" VARCHAR(240) NOT NULL,
    "uom" VARCHAR(20) NOT NULL DEFAULT 'UNIT',
    "quantity" DECIMAL(12,3) NOT NULL,

    CONSTRAINT "rfq_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_vendors" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "rfq_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "invited_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMP(3),
    "status" VARCHAR(24) NOT NULL DEFAULT 'INVITED',

    CONSTRAINT "rfq_vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_quotations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "rfq_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "quote_number" VARCHAR(60) NOT NULL,
    "validity_date" TIMESTAMP(3),
    "delivery_days" INTEGER,
    "payment_terms" VARCHAR(80),
    "warranty_months" INTEGER,
    "subtotal_inr" DECIMAL(14,2) NOT NULL,
    "discount_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "freight_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_inr" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "landed_total_inr" DECIMAL(14,2) NOT NULL,
    "is_late" BOOLEAN NOT NULL DEFAULT false,
    "status" VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,

    CONSTRAINT "vendor_quotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_quotation_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "quotation_id" UUID NOT NULL,
    "rfq_line_id" UUID,
    "item_id" UUID,
    "description" VARCHAR(240) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price_inr" DECIMAL(14,2) NOT NULL,
    "tax_rate_pct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "line_total_inr" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "vendor_quotation_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_amendments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "amendment_no" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "previous_json" JSONB NOT NULL,
    "updated_json" JSONB NOT NULL,
    "amended_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_order_amendments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goods_receipt_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "grn_id" UUID NOT NULL,
    "po_item_id" UUID,
    "item_id" UUID NOT NULL,
    "received_qty" DECIMAL(12,3) NOT NULL,
    "accepted_qty" DECIMAL(12,3) NOT NULL,
    "rejected_qty" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "batch_number" VARCHAR(80),
    "serial_number" VARCHAR(80),
    "expiry_date" TIMESTAMP(3),
    "notes" VARCHAR(240),

    CONSTRAINT "goods_receipt_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quality_inspections" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "grn_id" UUID NOT NULL,
    "inspection_type" VARCHAR(40) NOT NULL DEFAULT 'QUANTITY_AND_VISUAL',
    "result" VARCHAR(32) NOT NULL DEFAULT 'ACCEPTED',
    "findings" TEXT,
    "inspector_id" UUID NOT NULL,
    "inspected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quality_inspections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_returns" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "return_number" VARCHAR(60) NOT NULL,
    "vendor_id" UUID NOT NULL,
    "purchase_order_id" UUID,
    "grn_id" UUID,
    "item_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "reason" TEXT NOT NULL,
    "credit_note_ref" VARCHAR(80),
    "status" VARCHAR(32) NOT NULL DEFAULT 'REQUESTED',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "supplier_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_reservations" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "location_id" UUID,
    "batch_id" UUID,
    "work_order_id" UUID,
    "quantity_requested" DECIMAL(12,3) NOT NULL,
    "quantity_reserved" DECIMAL(12,3) NOT NULL,
    "quantity_issued" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "status" VARCHAR(32) NOT NULL DEFAULT 'RESERVED',
    "expires_at" TIMESTAMP(3),
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "transfer_number" VARCHAR(60) NOT NULL,
    "source_store_id" UUID NOT NULL,
    "destination_store_id" UUID NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'REQUESTED',
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "dispatched_at" TIMESTAMP(3),
    "received_by_id" UUID,
    "received_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "transfer_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "requested_qty" DECIMAL(12,3) NOT NULL,
    "dispatched_qty" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "received_qty" DECIMAL(12,3) NOT NULL DEFAULT 0,

    CONSTRAINT "stock_transfer_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stocktakes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "audit_number" VARCHAR(60) NOT NULL,
    "store_id" UUID NOT NULL,
    "audit_type" VARCHAR(32) NOT NULL DEFAULT 'CYCLE_COUNT',
    "status" VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    "started_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stocktakes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stocktake_lines" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "stocktake_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "book_qty" DECIMAL(12,3) NOT NULL,
    "counted_qty" DECIMAL(12,3),
    "variance_qty" DECIMAL(12,3),
    "reason" VARCHAR(240),

    CONSTRAINT "stocktake_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_acquisition_refs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "purchase_order_id" UUID NOT NULL,
    "grn_id" UUID,
    "item_id" UUID NOT NULL,
    "property_id" UUID,
    "asset_id" UUID,
    "serial_number" VARCHAR(80),
    "acquisition_cost" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'ELIGIBLE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_acquisition_refs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vendor_documents_tenant_id_vendor_id_idx" ON "vendor_documents"("tenant_id", "vendor_id");

-- CreateIndex
CREATE INDEX "vendor_bank_accounts_tenant_id_vendor_id_idx" ON "vendor_bank_accounts"("tenant_id", "vendor_id");

-- CreateIndex
CREATE INDEX "vendor_evaluations_tenant_id_vendor_id_idx" ON "vendor_evaluations"("tenant_id", "vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_tenant_id_code_key" ON "warehouses"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "storage_locations_tenant_id_store_id_code_key" ON "storage_locations"("tenant_id", "store_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "unit_conversions_tenant_id_item_id_from_unit_to_unit_key" ON "unit_conversions"("tenant_id", "item_id", "from_unit", "to_unit");

-- CreateIndex
CREATE INDEX "inventory_batches_tenant_id_item_id_store_id_status_idx" ON "inventory_batches"("tenant_id", "item_id", "store_id", "status");

-- CreateIndex
CREATE INDEX "inventory_batches_tenant_id_expiry_date_idx" ON "inventory_batches"("tenant_id", "expiry_date");

-- CreateIndex
CREATE INDEX "purchase_requisitions_tenant_id_status_idx" ON "purchase_requisitions"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_requisitions_tenant_id_req_number_key" ON "purchase_requisitions"("tenant_id", "req_number");

-- CreateIndex
CREATE INDEX "purchase_requisition_lines_tenant_id_requisition_id_idx" ON "purchase_requisition_lines"("tenant_id", "requisition_id");

-- CreateIndex
CREATE INDEX "procurement_rfqs_tenant_id_status_idx" ON "procurement_rfqs"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "procurement_rfqs_tenant_id_rfq_number_key" ON "procurement_rfqs"("tenant_id", "rfq_number");

-- CreateIndex
CREATE INDEX "rfq_lines_tenant_id_rfq_id_idx" ON "rfq_lines"("tenant_id", "rfq_id");

-- CreateIndex
CREATE UNIQUE INDEX "rfq_vendors_tenant_id_rfq_id_vendor_id_key" ON "rfq_vendors"("tenant_id", "rfq_id", "vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_quotations_tenant_id_rfq_id_vendor_id_key" ON "vendor_quotations"("tenant_id", "rfq_id", "vendor_id");

-- CreateIndex
CREATE INDEX "vendor_quotation_lines_tenant_id_quotation_id_idx" ON "vendor_quotation_lines"("tenant_id", "quotation_id");

-- CreateIndex
CREATE INDEX "purchase_order_amendments_tenant_id_purchase_order_id_idx" ON "purchase_order_amendments"("tenant_id", "purchase_order_id");

-- CreateIndex
CREATE INDEX "goods_receipt_lines_tenant_id_grn_id_idx" ON "goods_receipt_lines"("tenant_id", "grn_id");

-- CreateIndex
CREATE INDEX "quality_inspections_tenant_id_grn_id_idx" ON "quality_inspections"("tenant_id", "grn_id");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_returns_tenant_id_return_number_key" ON "supplier_returns"("tenant_id", "return_number");

-- CreateIndex
CREATE INDEX "inventory_reservations_tenant_id_store_id_item_id_status_idx" ON "inventory_reservations"("tenant_id", "store_id", "item_id", "status");

-- CreateIndex
CREATE INDEX "stock_transfers_tenant_id_status_idx" ON "stock_transfers"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfers_tenant_id_transfer_number_key" ON "stock_transfers"("tenant_id", "transfer_number");

-- CreateIndex
CREATE INDEX "stock_transfer_lines_tenant_id_transfer_id_idx" ON "stock_transfer_lines"("tenant_id", "transfer_id");

-- CreateIndex
CREATE INDEX "stocktakes_tenant_id_store_id_status_idx" ON "stocktakes"("tenant_id", "store_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "stocktakes_tenant_id_audit_number_key" ON "stocktakes"("tenant_id", "audit_number");

-- CreateIndex
CREATE UNIQUE INDEX "stocktake_lines_tenant_id_stocktake_id_item_id_key" ON "stocktake_lines"("tenant_id", "stocktake_id", "item_id");

-- CreateIndex
CREATE INDEX "asset_acquisition_refs_tenant_id_status_idx" ON "asset_acquisition_refs"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "inventory_items_tenant_id_barcode_idx" ON "inventory_items"("tenant_id", "barcode");

-- CreateIndex
CREATE INDEX "vendors_tenant_id_verification_status_idx" ON "vendors"("tenant_id", "verification_status");

-- AddForeignKey
ALTER TABLE "inventory_stores" ADD CONSTRAINT "inventory_stores_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "purchase_requisitions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_documents" ADD CONSTRAINT "vendor_documents_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bank_accounts" ADD CONSTRAINT "vendor_bank_accounts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_bank_accounts" ADD CONSTRAINT "vendor_bank_accounts_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_evaluations" ADD CONSTRAINT "vendor_evaluations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_evaluations" ADD CONSTRAINT "vendor_evaluations_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storage_locations" ADD CONSTRAINT "storage_locations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storage_locations" ADD CONSTRAINT "storage_locations_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storage_locations" ADD CONSTRAINT "storage_locations_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "inventory_stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storage_locations" ADD CONSTRAINT "storage_locations_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "storage_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unit_conversions" ADD CONSTRAINT "unit_conversions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unit_conversions" ADD CONSTRAINT "unit_conversions_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "inventory_stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "storage_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisitions" ADD CONSTRAINT "purchase_requisitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisitions" ADD CONSTRAINT "purchase_requisitions_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisition_lines" ADD CONSTRAINT "purchase_requisition_lines_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "purchase_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_requisition_lines" ADD CONSTRAINT "purchase_requisition_lines_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_rfqs" ADD CONSTRAINT "procurement_rfqs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_rfqs" ADD CONSTRAINT "procurement_rfqs_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "purchase_requisitions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "procurement_rfqs" ADD CONSTRAINT "procurement_rfqs_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_lines" ADD CONSTRAINT "rfq_lines_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "procurement_rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_lines" ADD CONSTRAINT "rfq_lines_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_vendors" ADD CONSTRAINT "rfq_vendors_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "procurement_rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_vendors" ADD CONSTRAINT "rfq_vendors_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_quotations" ADD CONSTRAINT "vendor_quotations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_quotations" ADD CONSTRAINT "vendor_quotations_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "procurement_rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_quotations" ADD CONSTRAINT "vendor_quotations_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_quotation_lines" ADD CONSTRAINT "vendor_quotation_lines_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "vendor_quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_quotation_lines" ADD CONSTRAINT "vendor_quotation_lines_rfq_line_id_fkey" FOREIGN KEY ("rfq_line_id") REFERENCES "rfq_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_quotation_lines" ADD CONSTRAINT "vendor_quotation_lines_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_amendments" ADD CONSTRAINT "purchase_order_amendments_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_lines" ADD CONSTRAINT "goods_receipt_lines_grn_id_fkey" FOREIGN KEY ("grn_id") REFERENCES "goods_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_lines" ADD CONSTRAINT "goods_receipt_lines_po_item_id_fkey" FOREIGN KEY ("po_item_id") REFERENCES "purchase_order_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goods_receipt_lines" ADD CONSTRAINT "goods_receipt_lines_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quality_inspections" ADD CONSTRAINT "quality_inspections_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quality_inspections" ADD CONSTRAINT "quality_inspections_grn_id_fkey" FOREIGN KEY ("grn_id") REFERENCES "goods_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_returns" ADD CONSTRAINT "supplier_returns_grn_id_fkey" FOREIGN KEY ("grn_id") REFERENCES "goods_receipts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "inventory_stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "storage_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_reservations" ADD CONSTRAINT "inventory_reservations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "inventory_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_source_store_id_fkey" FOREIGN KEY ("source_store_id") REFERENCES "inventory_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_destination_store_id_fkey" FOREIGN KEY ("destination_store_id") REFERENCES "inventory_stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_lines" ADD CONSTRAINT "stock_transfer_lines_transfer_id_fkey" FOREIGN KEY ("transfer_id") REFERENCES "stock_transfers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_lines" ADD CONSTRAINT "stock_transfer_lines_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stocktakes" ADD CONSTRAINT "stocktakes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stocktakes" ADD CONSTRAINT "stocktakes_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "inventory_stores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stocktake_lines" ADD CONSTRAINT "stocktake_lines_stocktake_id_fkey" FOREIGN KEY ("stocktake_id") REFERENCES "stocktakes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stocktake_lines" ADD CONSTRAINT "stocktake_lines_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_acquisition_refs" ADD CONSTRAINT "asset_acquisition_refs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "organisations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_acquisition_refs" ADD CONSTRAINT "asset_acquisition_refs_purchase_order_id_fkey" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_acquisition_refs" ADD CONSTRAINT "asset_acquisition_refs_grn_id_fkey" FOREIGN KEY ("grn_id") REFERENCES "goods_receipts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_acquisition_refs" ADD CONSTRAINT "asset_acquisition_refs_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_acquisition_refs" ADD CONSTRAINT "asset_acquisition_refs_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "payroll_input_records_tenant_id_payroll_period_id_employee_id_k" RENAME TO "payroll_input_records_tenant_id_payroll_period_id_employee__key";

-- RenameIndex
ALTER INDEX "workforce_roster_entries_tenant_id_employee_id_roster_date_shif" RENAME TO "workforce_roster_entries_tenant_id_employee_id_roster_date__key";


-- Enable & Force Row Level Security on all Prompt 13 tenant-scoped tables
DO $$
DECLARE
  strict_tenant_tables TEXT[] := ARRAY[
    'vendor_documents',
    'vendor_bank_accounts',
    'vendor_evaluations',
    'warehouses',
    'storage_locations',
    'unit_conversions',
    'inventory_batches',
    'purchase_requisitions',
    'purchase_requisition_lines',
    'procurement_rfqs',
    'rfq_lines',
    'rfq_vendors',
    'vendor_quotations',
    'vendor_quotation_lines',
    'purchase_order_amendments',
    'goods_receipt_lines',
    'quality_inspections',
    'supplier_returns',
    'inventory_reservations',
    'stock_transfers',
    'stock_transfer_lines',
    'stocktakes',
    'stocktake_lines',
    'asset_acquisition_refs'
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

-- Seed Prompt 13 granular permissions idempotently
INSERT INTO "permissions" ("id", "code", "name", "module", "domain", "resource", "action", "description", "sensitivity")
VALUES
  (gen_random_uuid(), 'proc:vendors:verify', 'Verify Vendors', 'Procurement', 'proc', 'vendors', 'verify', 'Verify, approve, reject or suspend vendors', 'SENSITIVE'),
  (gen_random_uuid(), 'proc:vendors:bank:read', 'Read Vendor Bank Details', 'Procurement', 'proc', 'vendors_bank', 'read', 'View vendor banking details', 'SENSITIVE'),
  (gen_random_uuid(), 'proc:vendors:bank:manage', 'Manage Vendor Bank Details', 'Procurement', 'proc', 'vendors_bank', 'manage', 'Manage vendor banking details', 'SENSITIVE'),
  (gen_random_uuid(), 'proc:rfq:award', 'Award RFQ', 'Procurement', 'proc', 'rfq', 'award', 'Award RFQ and select supplier', 'SENSITIVE'),
  (gen_random_uuid(), 'inv:stock:adjust:approve', 'Approve Stock Adjustments', 'Inventory', 'inv', 'stock_adjust', 'approve', 'Approve physical stocktake adjustments', 'SENSITIVE'),
  (gen_random_uuid(), 'inv:valuation:read', 'Read Inventory Valuation', 'Inventory', 'inv', 'valuation', 'read', 'View inventory valuation reports', 'SENSITIVE')
ON CONFLICT ("code") DO NOTHING;
