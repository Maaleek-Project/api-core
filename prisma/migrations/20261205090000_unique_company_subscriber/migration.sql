-- Abonnements aux entreprises : suppression des doublons puis contrainte d'unicité.
-- On garde, pour chaque (entreprise, utilisateur), la ligne modifiée le plus récemment.
DELETE FROM "companies_subscribers" AS s
USING "companies_subscribers" AS newer
WHERE s."company_id" = newer."company_id"
  AND s."user_id" = newer."user_id"
  AND (s."updated_at", s."id") < (newer."updated_at", newer."id");

-- CreateIndex
CREATE UNIQUE INDEX "companies_subscribers_company_id_user_id_key" ON "companies_subscribers"("company_id", "user_id");

