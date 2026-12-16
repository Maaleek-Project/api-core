import { quarterOf, sharePeriods } from './periods';

describe('sharePeriods', () => {
  const now = new Date('2026-12-16T10:00:00Z');
  const p = sharePeriods(now);

  it('trimestre en cours et précédent sur la même durée', () => {
    expect(quarterOf(now)).toBe(4);
    expect(p.quarter.label).toBe('T4 2026');
    expect(p.quarter.current.from.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(p.quarter.previous.from.toISOString()).toBe('2026-07-01T00:00:00.000Z');
    expect(p.quarter.previous.to.toISOString()).toBe('2026-09-15T10:00:00.000Z');
  });

  it("année en cours comparée à la même période de l'an dernier", () => {
    expect(p.year.current.from.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(p.year.previous.to.toISOString()).toBe('2025-12-16T10:00:00.000Z');
  });

  it('T1 : le trimestre précédent est le T4 de l\'année passée', () => {
    const jan = sharePeriods(new Date('2026-02-10T00:00:00Z'));
    expect(jan.quarter.previous.from.toISOString()).toBe('2025-10-01T00:00:00.000Z');
    expect(jan.quarters.filter(q => q.future).map(q => q.label)).toEqual(['T2', 'T3', 'T4']);
  });
});
