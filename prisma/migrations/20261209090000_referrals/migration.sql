-- AlterTable
ALTER TABLE "accounts" ADD COLUMN     "referral_code" TEXT;

-- CreateTable
CREATE TABLE "referrals" (
    "id" TEXT NOT NULL,
    "referrer_id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "country_id" TEXT,
    "referee_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'invited',
    "bonus_cards" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "joined_at" TIMESTAMP(3),

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "referrals_referee_id_key" ON "referrals"("referee_id");

-- CreateIndex
CREATE INDEX "referrals_phone_status_idx" ON "referrals"("phone", "status");

-- CreateIndex
CREATE UNIQUE INDEX "referrals_referrer_id_phone_key" ON "referrals"("referrer_id", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "accounts_referral_code_key" ON "accounts"("referral_code");

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referrer_id_fkey" FOREIGN KEY ("referrer_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referee_id_fkey" FOREIGN KEY ("referee_id") REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

