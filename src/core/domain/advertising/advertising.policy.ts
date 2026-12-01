/**
 * Durée de diffusion d'une publicité (story) d'entreprise.
 * Au-delà, elle n'est plus visible dans l'application mobile et passe à
 * `is_active = false` (tâche planifiée AdvertisingJobs).
 */
export const STORY_LIFETIME_HOURS = 24;

/** Date de fin de diffusion d'une story publiée (ou réactivée) à `from`. */
export function storyExpiry(from: Date = new Date()): Date {
    return new Date(from.getTime() + STORY_LIFETIME_HOURS * 3600 * 1000);
}
