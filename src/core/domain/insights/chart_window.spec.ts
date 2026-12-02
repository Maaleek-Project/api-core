import { chartWindow } from './chart_window';
import { sharesDuring } from './insights.util';

describe('chartWindow', () => {
    const now = new Date('2026-12-02T15:00:00Z');

    it('semaine = 7 jours se terminant aujourd\'hui', () => {
        const w = chartWindow('week', now)!;
        expect(w.days).toBe(7);
        expect(w.since.toISOString()).toBe('2026-11-26T00:00:00.000Z');
        expect(w.until.toISOString()).toBe('2026-12-03T00:00:00.000Z');
    });

    it('période personnalisée inclusive', () => {
        expect(chartWindow('custom', now, '2026-11-01', '2026-11-30')!.days).toBe(30);
    });

    it('refuse une période invalide', () => {
        expect(chartWindow('custom', now, '2026-12-10', '2026-12-01')).toBeNull();
        expect(chartWindow('custom', now, 'nope', '2026-12-01')).toBeNull();
        expect(chartWindow('custom', now, '2020-01-01', '2026-12-01')).toBeNull();
    });
});

describe('sharesDuring', () => {
    const d = (s: string) => new Date(s);
    const shares = [d('2026-01-10'), d('2026-03-05'), d('2026-06-20')];

    it('compte les partages depuis l\'arrivée d\'un employé en poste', () => {
        expect(sharesDuring(shares, { state: 'in_office', created_at: d('2026-03-01'), updated_at: d('2026-03-01') })).toBe(2);
    });

    it('s\'arrête au départ d\'un ex-employé', () => {
        expect(sharesDuring(shares, { state: 'out_of_service', created_at: d('2026-01-01'), updated_at: d('2026-04-01') })).toBe(2);
    });
});
