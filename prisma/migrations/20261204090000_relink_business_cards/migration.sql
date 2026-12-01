-- Réparation des rattachements carte de visite ↔ entreprise.
--
-- Bug corrigé : BusinessCardRepo.findByUserId() ne chargeait pas l'entreprise ;
-- tout save() qui suivait réécrivait business_cards.company_id à NULL
-- (ex. : un employé qui modifie sa carte dans l'application), et le retrait
-- d'un employé ne détachait jamais sa carte.

-- 1. Employés en poste : la carte reprend l'entreprise actuelle
--    (la plus récente si, par erreur, plusieurs affectations sont actives).
UPDATE "business_cards" AS bc
SET "company_id" = active."company_id"
FROM (
    SELECT DISTINCT ON (a."user_id") a."user_id", w."company_id"
    FROM "workers" w
    JOIN "accounts" a ON a."id" = w."account_id"
    WHERE w."state" = 'in_office'
    ORDER BY a."user_id", w."updated_at" DESC
) AS active
WHERE bc."user_id" = active."user_id"
  AND bc."company_id" IS DISTINCT FROM active."company_id";

-- 2. Anciens employés : la carte n'affiche plus l'entreprise quittée.
UPDATE "business_cards" AS bc
SET "company_id" = NULL
WHERE bc."company_id" IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM "workers" w
      JOIN "accounts" a ON a."id" = w."account_id"
      WHERE a."user_id" = bc."user_id"
        AND w."company_id" = bc."company_id"
        AND w."state" = 'in_office'
  );
