-- AlterTable
ALTER TABLE "advertisings" ADD COLUMN     "expires_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "advertisings_is_active_expires_at_idx" ON "advertisings"("is_active", "expires_at");

-- Stories existantes : 24 h de diffusion à partir de leur création.
UPDATE "advertisings" SET "expires_at" = "created_at" + INTERVAL '24 hours' WHERE "expires_at" IS NULL;
