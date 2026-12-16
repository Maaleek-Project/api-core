-- AlterTable
ALTER TABLE "referrals" ADD COLUMN     "channel" TEXT NOT NULL DEFAULT 'sms',
ADD COLUMN     "email" TEXT;

-- CreateIndex
CREATE INDEX "referrals_email_status_idx" ON "referrals"("email", "status");
