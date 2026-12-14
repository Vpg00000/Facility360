-- Generalise payment status enum and add payment fields to amenity bookings.

ALTER TYPE "EventPaymentStatus" RENAME TO "PaymentStatus";

ALTER TABLE "amenity_bookings"
  ADD COLUMN "payment_status" "PaymentStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN "payment_reference" VARCHAR(120),
  ADD COLUMN "paid_at" TIMESTAMP(3);
