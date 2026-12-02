/**
 * Calculs purs des statistiques de l'espace entreprise
 * (sans dépendance : testables isolément).
 */

const DAY = 86400000;

export type WorkerPeriod = { state: string; created_at: Date; updated_at: Date };

/** Employé en poste à la date `at` (entré avant, et pas encore sorti). */
export function activeAt(w: WorkerPeriod, at: Date): boolean {
    if (w.created_at > at) return false;
    return w.state === 'in_office' || w.updated_at > at;
}

/** Variation en % (1 décimale), `null` si la base est nulle. */
export function trend(current: number, previous: number): number | null {
    if (previous === 0) return null;
    return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** Série journalière continue (jours sans valeur = 0) sur `days` jours à partir de `since`. */
export function dailySeries(dates: Date[], since: Date, days: number): { date: string; count: number }[] {
    const counts = new Map<string, number>();
    for (const d of dates) {
        const key = d.toISOString().slice(0, 10);
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from({ length: days }, (_, i) => {
        const day = new Date(since.getTime() + i * DAY).toISOString().slice(0, 10);
        return { date: day, count: counts.get(day) ?? 0 };
    });
}

/**
 * Partages effectués par un employé PENDANT sa présence dans l'entreprise
 * (de son arrivée à son départ, ou jusqu'à aujourd'hui s'il est en poste).
 */
export function sharesDuring(shareDates: Date[], w: WorkerPeriod): number {
    const end = w.state === 'in_office' ? null : w.updated_at;
    return shareDates.filter(d => d >= w.created_at && (end == null || d <= end)).length;
}
