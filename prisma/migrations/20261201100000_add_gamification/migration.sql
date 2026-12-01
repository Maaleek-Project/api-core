-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'ACHIEVEMENT';

-- CreateTable
CREATE TABLE "gamification_events" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "subject_id" TEXT,
    "source" TEXT,
    "dedupe_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gamification_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account_badges" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "unlocked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "account_badges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "gamification_events_dedupe_key_key" ON "gamification_events"("dedupe_key");

-- CreateIndex
CREATE INDEX "gamification_events_account_id_type_created_at_idx" ON "gamification_events"("account_id", "type", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "account_badges_account_id_code_key" ON "account_badges"("account_id", "code");

-- AddForeignKey
ALTER TABLE "gamification_events" ADD CONSTRAINT "gamification_events_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account_badges" ADD CONSTRAINT "account_badges_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
