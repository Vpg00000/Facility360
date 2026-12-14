-- Event lifecycle: explicit REJECTED state + status reason audit field.
ALTER TYPE "EventStatus" ADD VALUE IF NOT EXISTS 'REJECTED';
ALTER TABLE "community_events" ADD COLUMN "status_reason" VARCHAR(300);
