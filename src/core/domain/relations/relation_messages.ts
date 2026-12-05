/**
 * Textes des notifications relationnelles (fonctions pures, testées).
 * Une notification doit dire DE QUI il s'agit et POURQUOI, sans ouvrir l'app.
 */

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** « Mme Awa Koné » (civilité facultative). */
export function fullName(user?: { civility?: string | null; name?: string | null; surname?: string | null } | null): string {
    if (!user) return 'votre contact';
    const parts = [user.civility, user.name, user.surname].map(p => (p ?? '').trim()).filter(Boolean);
    return parts.join(' ') || 'votre contact';
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/**
 * Relance arrivée à échéance.
 * Motif : celui saisi avec la relance, sinon le contexte de rencontre, sinon la note.
 */
export function reminderNotification(input: {
    contact: string;
    reason?: string | null;
    context?: string | null;
    note?: string | null;
    daysSinceLastContact: number;
}): { title: string; message: string } {
    const reason = input.reason?.trim();
    const context = input.context?.trim();
    const note = input.note?.trim();
    const motive = reason
        ? `Motif : ${clip(reason, 120)}.`
        : context
        ? `Rencontré : ${clip(context, 80)}.`
        : note
        ? `Votre note : ${clip(note, 80)}.`
        : 'Vous aviez prévu de reprendre contact.';
    const since = input.daysSinceLastContact >= 2
        ? ` Dernier échange il y a ${input.daysSinceLastContact} jours.`
        : '';
    return { title: `🔔 Relance : ${input.contact}`, message: `${motive}${since}` };
}

export interface WeekCounts { connections: number; shares: number; reminders: number }

export interface DigestInput {
    week: WeekCounts;
    previous: WeekCounts;
    /** Semaines actives consécutives (série). */
    streakWeeks: number;
    /** Relances programmées pour les 7 prochains jours (la plus proche en premier). */
    upcoming: { contact: string; reason?: string | null }[];
}

/** Bilan du vendredi : chiffres de la semaine, tendance, série et ce qui reste à faire. */
export function weeklyDigestNotification(d: DigestInput): { title: string; message: string } {
    const w = d.week;
    const title = `📊 Votre semaine : ${plural(w.connections, 'contact', 'contacts')}, `
        + `${plural(w.shares, 'partage', 'partages')}, ${plural(w.reminders, 'relance', 'relances')}`;

    const lines: string[] = [];

    // Tendance : on met en avant le meilleur progrès, sinon on encourage.
    const deltas = ([
        ['contact', 'contacts', w.connections - d.previous.connections],
        ['partage', 'partages', w.shares - d.previous.shares],
        ['relance', 'relances', w.reminders - d.previous.reminders],
    ] as const).filter(([, , delta]) => delta > 0).sort((a, b) => b[2] - a[2]);
    const previousTotal = d.previous.connections + d.previous.shares + d.previous.reminders;
    if (deltas.length) {
        const [one, many, delta] = deltas[0];
        lines.push(`📈 +${plural(delta, one, many)} par rapport à la semaine dernière.`);
    } else if (previousTotal > 0) {
        lines.push('Un peu moins que la semaine dernière : une relance suffit pour relancer la dynamique.');
    }

    if (d.streakWeeks >= 2) lines.push(`🔥 ${d.streakWeeks} semaines actives d'affilée.`);

    if (d.upcoming.length) {
        const [first, ...rest] = d.upcoming;
        const why = first.reason?.trim() ? ` (${clip(first.reason.trim(), 60)})` : '';
        const others = rest.length ? ` et ${plural(rest.length, 'autre contact', 'autres contacts')}` : '';
        lines.push(`À venir : relancer ${first.contact}${why}${others}.`);
    } else {
        lines.push('Bon week-end ! Pensez à programmer vos prochaines relances.');
    }

    return { title, message: lines.join(' ') };
}
