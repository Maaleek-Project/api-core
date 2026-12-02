-- AlterTable
ALTER TABLE "advertisings" ADD COLUMN     "moderation" TEXT NOT NULL DEFAULT 'approved',
ADD COLUMN     "moderation_note" TEXT;

-- CreateTable
CREATE TABLE "platform_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "maintenance_mode" BOOLEAN NOT NULL DEFAULT false,
    "maintenance_message" TEXT NOT NULL DEFAULT 'Maaleek fait peau neuve : l''application revient dans quelques instants.',
    "registration_open" BOOLEAN NOT NULL DEFAULT true,
    "ads_validation" BOOLEAN NOT NULL DEFAULT false,
    "admin_two_factor" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_broadcasts" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "country_id" TEXT,
    "account_id" TEXT,
    "channel" TEXT NOT NULL DEFAULT 'push',
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "delivered" INTEGER NOT NULL DEFAULT 0,
    "sent_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_broadcasts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admin_broadcasts_created_at_idx" ON "admin_broadcasts"("created_at");


-- Ligne unique des réglages (valeurs par défaut).
INSERT INTO "platform_settings" ("id", "updated_at") VALUES ('default', CURRENT_TIMESTAMP) ON CONFLICT ("id") DO NOTHING;
