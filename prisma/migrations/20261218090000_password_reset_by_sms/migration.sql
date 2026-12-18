-- Mot de passe provisoire envoyé par SMS (espaces business et console)
ALTER TABLE "accounts" ADD COLUMN "reset_password" TEXT, ADD COLUMN "reset_expires_at" TIMESTAMP(3), ADD COLUMN "reset_requested_at" TIMESTAMP(3);
ALTER TABLE "companies" ADD COLUMN "reset_password" TEXT, ADD COLUMN "reset_expires_at" TIMESTAMP(3), ADD COLUMN "reset_requested_at" TIMESTAMP(3);
