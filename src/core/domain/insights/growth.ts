/**
 * Indicateurs de croissance de la console d'administration (fonctions pures).
 * Les définitions sont centralisées ici pour que la console les affiche telles quelles.
 */

/** Pourcentage arrondi à 1 décimale ; null si le dénominateur est nul. */
export function rate(part: number, total: number): number | null {
    if (!total) return null;
    return Math.round((part / total) * 1000) / 10;
}

/** Ratio arrondi à 2 décimales ; null si le dénominateur est nul. */
export function ratio(part: number, total: number): number | null {
    if (!total) return null;
    return Math.round((part / total) * 100) / 100;
}

export type Granularity = 'day' | 'month';

/** Au-delà de 92 jours, la courbe passe en mois pour rester lisible. */
export function granularityFor(days: number): Granularity {
    return days > 92 ? 'month' : 'day';
}

/** Clé de regroupement d'une date (UTC) : AAAA-MM-JJ ou AAAA-MM. */
export function bucketKey(d: Date, g: Granularity): string {
    return d.toISOString().slice(0, g === 'day' ? 10 : 7);
}

/** Toutes les clés de la période [since, until[, pour une série continue (jours/mois sans valeur = 0). */
export function bucketKeys(since: Date, until: Date, g: Granularity): string[] {
    const keys: string[] = [];
    const cursor = new Date(Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), g === 'day' ? since.getUTCDate() : 1));
    while (cursor < until) {
        keys.push(bucketKey(cursor, g));
        if (g === 'day') cursor.setUTCDate(cursor.getUTCDate() + 1);
        else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return keys;
}

/** Compte les dates par clé, sur toutes les clés de la période. */
export function series(dates: Date[], keys: string[], g: Granularity): number[] {
    const counts = new Map<string, number>();
    for (const d of dates) {
        const k = bucketKey(d, g);
        counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return keys.map(k => counts.get(k) ?? 0);
}

/** Définitions affichées dans la console (info-bulles). */
export const KPI_DEFINITIONS = {
    card_creation_rate: "Part des comptes utilisateurs qui ont configuré leur carte (fonction renseignée).",
    reminder_rate: "Sur 30 jours : part des utilisateurs ayant au moins un contact qui en ont relancé au moins un.",
    viral_coefficient: "Sur 30 jours : nouveaux utilisateurs dont le premier échange (dans les 7 jours suivant l'inscription) les relie à un membre existant, divisés par le nombre de membres ayant partagé leur carte. Au-delà de 1, chaque partageur amène plus d'un nouvel utilisateur.",
    retention_d7: "Inscrits il y a 8 à 37 jours qui ont eu une activité (partage, contact, relance, note…) entre le 7e et le 14e jour après leur inscription.",
    explorer_badge_rate: "Part des utilisateurs ayant obtenu le badge « Explorateur » (5 contacts dans leur réseau).",
    first_share_rate: "Part des utilisateurs dont la carte a été partagée au moins une fois (échange accepté).",
    contacts_activation: "Part des utilisateurs ayant reçu au moins une carte, et nombre moyen de cartes reçues par utilisateur.",
    premium_rate: "Part des cartes rattachées à un forfait payant (prix > 0) ; le reste est au forfait gratuit.",
} as const;
