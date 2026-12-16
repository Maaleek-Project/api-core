/** Variables disponibles dans les notifications envoyées depuis la console. */
export interface Recipient {
    firstName?: string | null;
    lastName?: string | null;
    company?: string | null;
}

export const PLACEHOLDERS = ['{prenom}', '{nom}', '{entreprise}'] as const;

/**
 * Remplace {prenom}, {nom} et {entreprise} par les données du destinataire.
 * Une variable sans valeur disparaît proprement (pas d'espace ni de virgule orphelins).
 */
export function personalize(text: string, r: Recipient): string {
    const values: Record<string, string> = {
        prenom: (r.firstName ?? '').trim().split(/\s+/)[0] ?? '',
        nom: (r.lastName ?? '').trim(),
        entreprise: (r.company ?? '').trim(),
    };
    return text
        .replace(/\{(prenom|nom|entreprise)\}/gi, (_, key: string) => values[key.toLowerCase()] ?? '')
        .replace(/\s+([,!?.])/g, (m, p: string) => (p === '!' || p === '?' ? ` ${p}` : p))
        .replace(/\s{2,}/g, ' ')
        .trim();
}

export function isPersonalized(text: string): boolean {
    return /\{(prenom|nom|entreprise)\}/i.test(text);
}
