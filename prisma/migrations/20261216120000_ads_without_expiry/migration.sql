-- Pubs validées sans échéance (antérieures aux stories de 24 h) : jamais diffusées dans l'app.
-- Elles passent inactives pour que l'espace entreprise, l'app et la console affichent la même chose.
UPDATE "advertisings" SET "is_active" = false WHERE "is_active" = true AND "expires_at" IS NULL AND "moderation" = 'approved';
