import { compareVersions, parseVersion, updateStatus } from './app_version';

describe('app_version', () => {
    it('lit les numéros de version', () => {
        expect(parseVersion('1.1.2+6')).toEqual([1, 1, 2]);
        expect(parseVersion('v2.0')).toEqual([2, 0]);
        expect(parseVersion('1.0.0-beta')).toEqual([1, 0, 0]);
        expect(parseVersion('')).toBeNull();
        expect(parseVersion('abc')).toBeNull();
    });

    it('compare numériquement (1.10 > 1.9)', () => {
        expect(compareVersions([1, 10], [1, 9])).toBeGreaterThan(0);
        expect(compareVersions([1, 2], [1, 2, 0])).toBe(0);
        expect(compareVersions([1, 1, 2], [1, 1, 3])).toBeLessThan(0);
    });

    it('détermine la mise à jour à proposer', () => {
        expect(updateStatus('1.0.0', '1.1.2', '1.1.0')).toBe('required');
        expect(updateStatus('1.1.0', '1.1.2', '1.1.0')).toBe('available');
        expect(updateStatus('1.1.2', '1.1.2', '1.0.0')).toBe('none');
        expect(updateStatus('1.2.0', '1.1.2', '1.0.0')).toBe('none');
        expect(updateStatus('???', '9.0.0', '9.0.0')).toBe('none');
        expect(updateStatus('1.0.0', '', '')).toBe('none');
    });
});
