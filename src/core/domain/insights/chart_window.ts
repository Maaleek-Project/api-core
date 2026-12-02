const DAY = 86400000;
export const MAX_CHART_DAYS = 366;

export type ChartFilter = 'week' | 'month' | 'year' | 'custom';

/** Début de journée UTC. */
function startOfDay(d: Date): Date {
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Fenêtre de dates d'un graphique : `since` (inclus) → `until` (exclu), `days` jours.
 * week = 7 derniers jours, month = 30 derniers jours, year = 365 jours, custom = from → to (YYYY-MM-DD, inclus).
 * Retourne null si la période personnalisée est invalide.
 */
export function chartWindow(filter: ChartFilter | string, now: Date, from?: string, to?: string):
    { since: Date; until: Date; days: number } | null {
    const tomorrow = new Date(startOfDay(now).getTime() + DAY);
    if (filter !== 'custom') {
        const days = filter === 'year' ? 365 : filter === 'month' ? 30 : 7;
        return { since: new Date(tomorrow.getTime() - days * DAY), until: tomorrow, days };
    }
    const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
    if (!isDate(from) || !isDate(to)) return null;
    const since = new Date(`${from}T00:00:00Z`);
    const until = new Date(new Date(`${to}T00:00:00Z`).getTime() + DAY);
    const days = Math.round((until.getTime() - since.getTime()) / DAY);
    if (days < 1 || days > MAX_CHART_DAYS) return null;
    return { since, until, days };
}
