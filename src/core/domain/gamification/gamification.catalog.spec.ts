import { BADGES, GamificationStats, LEVELS, weekKey, weekStart } from './gamification.catalog';

const empty: GamificationStats = { profile: false, shares: 0, received: 0, contacts: 0, reminders: 0, replies: 0, reactivations: 0, weeklyGoals: 0, streakWeeks: 0 };
const unlocked = (s: Partial<GamificationStats>) =>
    BADGES.filter(b => b.unlockedWhen({ ...empty, ...s })).map(b => b.code);

describe('gamification catalog', () => {
    it('la semaine commence le lundi (UTC)', () => {
        // Mercredi 2 décembre 2026 → lundi 30 novembre 2026
        expect(weekKey(new Date('2026-12-02T15:00:00Z'))).toBe('2026-11-30');
        // Dimanche 6 décembre 2026 → même semaine
        expect(weekKey(new Date('2026-12-06T23:59:00Z'))).toBe('2026-11-30');
        // Lundi 7 décembre 2026 → nouvelle semaine
        expect(weekStart(new Date('2026-12-07T00:00:00Z')).toISOString()).toBe('2026-12-07T00:00:00.000Z');
    });

    it('aucun badge sans action', () => {
        expect(unlocked({})).toEqual([]);
    });

    it('paliers de contacts', () => {
        expect(unlocked({ contacts: 4 })).toEqual([]);
        expect(unlocked({ contacts: 5 })).toEqual(['explorer']);
        expect(unlocked({ contacts: 10 })).toEqual(['explorer', 'connector']);
        expect(unlocked({ contacts: 50 })).toEqual(['explorer', 'connector', 'ambassador', 'influencer']);
    });

    it('badges d\'identité et de régularité', () => {
        expect(unlocked({ profile: true, shares: 1, received: 1 })).toEqual(['identity', 'first_share', 'first_connection']);
        expect(unlocked({ streakWeeks: 4, weeklyGoals: 1 })).toEqual(['weekly_connector', 'regular']);
    });

    it('badges de relation', () => {
        expect(unlocked({ reminders: 5, replies: 5, reactivations: 5 })).toEqual(['guardian', 'active_relation', 'reactivator']);
        expect(unlocked({ reminders: 4 })).toEqual([]);
    });

    it('niveaux triés par seuil croissant, en commençant à 0', () => {
        expect(LEVELS[0].threshold).toBe(0);
        for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i].threshold).toBeGreaterThan(LEVELS[i - 1].threshold);
    });
});
