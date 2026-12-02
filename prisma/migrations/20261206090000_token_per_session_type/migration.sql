-- DropIndex
DROP INDEX "tokens_account_id_key";

-- CreateIndex
CREATE UNIQUE INDEX "tokens_account_id_type_key" ON "tokens"("account_id", "type");

