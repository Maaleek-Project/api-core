/**
 * Périodes des indicateurs de partage (UTC) :
 * - 30 jours glissants, comparés aux 30 jours précédents ;
 * - trimestre en cours, comparé à la même durée du trimestre précédent ;
 * - année en cours, comparée à la même période de l'année précédente ;
 * - les 4 trimestres de l'année en cours (T1…T4, les trimestres à venir sont marqués).
 */
export interface Window { from: Date; to: Date; }
export interface ComparedWindow { current: Window; previous: Window; }

const DAY = 86400000;

export function quarterOf(date: Date): number {
    return Math.floor(date.getUTCMonth() / 3) + 1;
}

export function sharePeriods(now: Date): {
    last30: ComparedWindow;
    quarter: ComparedWindow & { label: string };
    year: ComparedWindow & { label: string };
    quarters: (Window & { label: string; future: boolean })[];
} {
    const y = now.getUTCFullYear();
    const q = quarterOf(now);
    const quarterStart = new Date(Date.UTC(y, (q - 1) * 3, 1));
    const prevQuarterStart = new Date(Date.UTC(y, (q - 2) * 3, 1)); // Date.UTC gère les mois négatifs.
    const elapsed = now.getTime() - quarterStart.getTime();
    const yearStart = new Date(Date.UTC(y, 0, 1));
    const prevYearStart = new Date(Date.UTC(y - 1, 0, 1));
    const sameDayLastYear = new Date(Date.UTC(y - 1, now.getUTCMonth(), now.getUTCDate(), now.getUTCHours(), now.getUTCMinutes()));

    return {
        last30: {
            current: { from: new Date(now.getTime() - 30 * DAY), to: now },
            previous: { from: new Date(now.getTime() - 60 * DAY), to: new Date(now.getTime() - 30 * DAY) },
        },
        quarter: {
            label: `T${q} ${y}`,
            current: { from: quarterStart, to: now },
            previous: { from: prevQuarterStart, to: new Date(Math.min(prevQuarterStart.getTime() + elapsed, quarterStart.getTime())) },
        },
        year: {
            label: `${y}`,
            current: { from: yearStart, to: now },
            previous: { from: prevYearStart, to: sameDayLastYear },
        },
        quarters: [1, 2, 3, 4].map(n => ({
            label: `T${n}`,
            from: new Date(Date.UTC(y, (n - 1) * 3, 1)),
            to: new Date(Date.UTC(y, n * 3, 1)),
            future: n > q,
        })),
    };
}
