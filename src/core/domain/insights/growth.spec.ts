import { bucketKeys, granularityFor, rate, ratio, series } from './growth';

describe('growth', () => {
    it('calcule taux et ratios sans diviser par zéro', () => {
        expect(rate(1, 3)).toBe(33.3);
        expect(rate(5, 0)).toBeNull();
        expect(ratio(3, 2)).toBe(1.5);
        expect(ratio(1, 0)).toBeNull();
    });

    it('passe en mois au-delà de 92 jours', () => {
        expect(granularityFor(30)).toBe('day');
        expect(granularityFor(365)).toBe('month');
    });

    it('produit une série continue', () => {
        const since = new Date('2026-11-28T00:00:00Z');
        const until = new Date('2026-12-01T00:00:00Z');
        const keys = bucketKeys(since, until, 'day');
        expect(keys).toEqual(['2026-11-28', '2026-11-29', '2026-11-30']);
        const dates = [new Date('2026-11-28T10:00:00Z'), new Date('2026-11-30T09:00:00Z'), new Date('2026-11-30T20:00:00Z')];
        expect(series(dates, keys, 'day')).toEqual([1, 0, 2]);
    });

    it('regroupe par mois', () => {
        const keys = bucketKeys(new Date('2026-10-15T00:00:00Z'), new Date('2026-12-02T00:00:00Z'), 'month');
        expect(keys).toEqual(['2026-10', '2026-11', '2026-12']);
    });
});
