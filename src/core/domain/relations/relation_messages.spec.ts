import { fullName, reminderNotification, weeklyDigestNotification } from './relation_messages';

describe('relation_messages', () => {
    it('nomme le contact en entier', () => {
        expect(fullName({ civility: 'Mme', name: 'Awa', surname: 'Koné' })).toBe('Mme Awa Koné');
        expect(fullName(null)).toBe('votre contact');
    });

    it('relance : nom + motif + ancienneté', () => {
        const n = reminderNotification({ contact: 'Mme Awa Koné', reason: 'Envoyer le devis', daysSinceLastContact: 12 });
        expect(n.title).toBe('🔔 Relance : Mme Awa Koné');
        expect(n.message).toBe('Motif : Envoyer le devis. Dernier échange il y a 12 jours.');
    });

    it('relance sans motif : contexte, puis note, puis phrase par défaut', () => {
        expect(reminderNotification({ contact: 'X', context: 'Salon de l\'Agriculture', daysSinceLastContact: 0 }).message)
            .toBe('Rencontré : Salon de l\'Agriculture.');
        expect(reminderNotification({ contact: 'X', note: 'Intéressé par l\'offre Pro', daysSinceLastContact: 1 }).message)
            .toBe('Votre note : Intéressé par l\'offre Pro.');
        expect(reminderNotification({ contact: 'X', daysSinceLastContact: 5 }).message)
            .toBe('Vous aviez prévu de reprendre contact. Dernier échange il y a 5 jours.');
    });

    it('bilan : chiffres, progrès, série et relances à venir', () => {
        const n = weeklyDigestNotification({
            week: { connections: 3, shares: 4, reminders: 2 },
            previous: { connections: 1, shares: 4, reminders: 1 },
            streakWeeks: 5,
            upcoming: [{ contact: 'Mme Awa Koné', reason: 'Envoyer le devis' }, { contact: 'Yao' }, { contact: 'Serge' }],
        });
        expect(n.title).toBe('📊 Votre semaine : 3 contacts, 4 partages, 2 relances');
        expect(n.message).toBe(
            '📈 +2 contacts par rapport à la semaine dernière. 🔥 5 semaines actives d\'affilée. '
            + 'À venir : relancer Mme Awa Koné (Envoyer le devis) et 2 autres contacts.',
        );
    });

    it('bilan : encourage quand la semaine est moins bonne', () => {
        const n = weeklyDigestNotification({
            week: { connections: 1, shares: 0, reminders: 0 },
            previous: { connections: 2, shares: 1, reminders: 1 },
            streakWeeks: 1,
            upcoming: [],
        });
        expect(n.title).toBe('📊 Votre semaine : 1 contact, 0 partage, 0 relance');
        expect(n.message).toContain('Un peu moins que la semaine dernière');
        expect(n.message).toContain('programmer vos prochaines relances');
    });
});
