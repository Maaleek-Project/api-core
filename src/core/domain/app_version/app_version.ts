/**
 * Versions de l'application mobile (fonctions pures, testées).
 *
 * - `required`  : version installée < version minimale → mise à jour obligatoire.
 * - `available` : version installée < dernière version → mise à jour proposée.
 * - `none`      : à jour (ou version illisible : on ne bloque jamais par erreur).
 */
export type UpdateStatus = 'required' | 'available' | 'none';

/** « 1.2.3+7 », « v1.2 » → [1, 2, 3] ; null si illisible. */
export function parseVersion(raw?: string | null): number[] | null {
    const core = (raw ?? '').trim().replace(/^v/i, '').split('+')[0].split('-')[0];
    if (!/^\d+(\.\d+){0,3}$/.test(core)) return null;
    return core.split('.').map(Number);
}

/** < 0 si a < b, 0 si égales, > 0 si a > b. Les segments absents valent 0. */
export function compareVersions(a: number[], b: number[]): number {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const d = (a[i] ?? 0) - (b[i] ?? 0);
        if (d !== 0) return d;
    }
    return 0;
}

export function updateStatus(current: string, latest: string, min: string): UpdateStatus {
    const c = parseVersion(current);
    if (!c) return 'none';
    const m = parseVersion(min);
    if (m && compareVersions(c, m) < 0) return 'required';
    const l = parseVersion(latest);
    if (l && compareVersions(c, l) < 0) return 'available';
    return 'none';
}
