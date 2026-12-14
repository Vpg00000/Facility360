-- Event paid-registration support: fee snapshot, payment status, reference.

CREATE TYPE "EventPaymentStatus" AS ENUM ('NOT_REQUIRED', 'PENDING', 'PAID', 'REFUNDED');

ALTER TABLE "event_registrations"
  ADD COLUMN "fee_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "payment_status" "EventPaymentStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN "payment_reference" VARCHAR(120),
  ADD COLUMN "paid_at" TIMESTAMP(3);
