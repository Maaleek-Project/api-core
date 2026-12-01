-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "notify_birthdays" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_reminders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notify_weekly_digest" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "contact_relations" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "contact_id" TEXT NOT NULL,
    "note" TEXT,
    "context" TEXT,
    "reminder_at" TIMESTAMP(3),
    "reminder_notified" BOOLEAN NOT NULL DEFAULT false,
    "last_interaction_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contact_relations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contact_relations_reminder_at_reminder_notified_idx" ON "contact_relations"("reminder_at", "reminder_notified");

-- CreateIndex
CREATE UNIQUE INDEX "contact_relations_owner_id_contact_id_key" ON "contact_relations"("owner_id", "contact_id");

-- AddForeignKey
ALTER TABLE "contact_relations" ADD CONSTRAINT "contact_relations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_relations" ADD CONSTRAINT "contact_relations_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
