-- AlterTable
ALTER TABLE "platform_settings" ADD COLUMN     "app_latest_version" TEXT NOT NULL DEFAULT '1.1.2',
ADD COLUMN     "app_min_version" TEXT NOT NULL DEFAULT '1.0.0',
ADD COLUMN     "app_update_message" TEXT NOT NULL DEFAULT '';
