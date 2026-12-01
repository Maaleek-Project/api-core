import { activeAt, dailySeries, trend } from './insights.util';

const d = (iso: string) => new Date(iso);

describe('tableau de bord entreprise', () => {
    it('effectif en poste à une date', () => {
        const inOffice = { state: 'in_office', created_at: d('2026-03-10'), updated_at: d('2026-03-10') };
        const left = { state: 'out_of_service', created_at: d('2026-01-05'), updated_at: d('2026-06-01') };

        expect(activeAt(inOffice, d('2026-03-01'))).toBe(false); // pas encore arrivé
        expect(activeAt(inOffice, d('2026-12-01'))).toBe(true);
        expect(activeAt(left, d('2026-04-01'))).toBe(true);      // encore en poste à cette date
        expect(activeAt(left, d('2026-07-01'))).toBe(false);     // parti depuis
    });

    it('tendance en pourcentage', () => {
        expect(trend(12, 10)).toBe(20);
        expect(trend(9, 12)).toBe(-25);
        expect(trend(5, 0)).toBeNull(); // pas de base de comparaison
    });

    it('série journalière continue, jours vides à 0', () => {
        const since = d('2026-12-01T00:00:00Z');
        const series = dailySeries(
            [d('2026-12-01T09:00:00Z'), d('2026-12-01T18:00:00Z'), d('2026-12-03T10:00:00Z')],
            since,
            4,
        );
        expect(series).toEqual([
            { date: '2026-12-01', count: 2 },
            { date: '2026-12-02', count: 0 },
            { date: '2026-12-03', count: 1 },
            { date: '2026-12-04', count: 0 },
        ]);
    });
});
