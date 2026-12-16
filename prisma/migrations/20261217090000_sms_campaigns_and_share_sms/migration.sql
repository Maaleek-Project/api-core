-- Campagnes SMS (console) et SMS de partage de carte envoyés par Maaleek
CREATE TABLE "sms_campaigns" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "country_id" TEXT,
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "segments" INTEGER NOT NULL DEFAULT 1,
    "cost" DOUBLE PRECISION,
    "status" TEXT NOT NULL,
    "provider_id" TEXT,
    "error" TEXT,
    "sent_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sms_campaigns_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "sms_campaigns_created_at_idx" ON "sms_campaigns"("created_at");

CREATE TABLE "card_share_sms" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "delivered" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "card_share_sms_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "card_share_sms_account_id_created_at_idx" ON "card_share_sms"("account_id", "created_at");
CREATE INDEX "card_share_sms_phone_created_at_idx" ON "card_share_sms"("phone", "created_at");
