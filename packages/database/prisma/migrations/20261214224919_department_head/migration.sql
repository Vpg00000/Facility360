-- DropIndex
DROP INDEX IF EXISTS "dpdp_privacy_requests_tenant_id_status_idx";

-- AlterTable
ALTER TABLE "mfa_recovery_codes" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "notification_broadcasts" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "notification_category_preferences" ALTER COLUMN "id" DROP DEFAULT;

-- AlterTable
ALTER TABLE "office_departments" ADD COLUMN     "head_user_id" UUID;

-- AddForeignKey
ALTER TABLE "office_departments" ADD CONSTRAINT "office_departments_head_user_id_fkey" FOREIGN KEY ("head_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "notification_category_preferences_tenant_id_user_id_category_ke" RENAME TO "notification_category_preferences_tenant_id_user_id_categor_key";
