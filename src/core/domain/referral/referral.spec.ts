import { generateReferralCode, invitationSms, normalizePhone, normalizeReferralCode, referralLink } from './referral';

describe('referral', () => {
    it('génère des codes lisibles de 6 caractères', () => {
        for (let i = 0; i < 200; i++) {
            const code = generateReferralCode();
            expect(code).toMatch(/^[A-HJ-KM-NP-Z2-9]{6}$/);
            expect(normalizeReferralCode(code)).toBe(code);
        }
    });

    it('normalise un code saisi à la main', () => {
        expect(normalizeReferralCode(' ab3k-9z ')).toBe('AB3K9Z');
        expect(normalizeReferralCode('AB3K9')).toBeNull();
        expect(normalizeReferralCode('ABO1IL')).toBeNull(); // caractères ambigus exclus
    });

    it('ramène un numéro à sa forme locale', () => {
        expect(normalizePhone('+225 07 08 22 78 17', '225')).toBe('0708227817');
        expect(normalizePhone('002250708227817', '225')).toBe('0708227817');
        expect(normalizePhone('07 08 22 78 17', '225')).toBe('0708227817');
        expect(normalizePhone('225', '225')).toBe('225');
    });

    it('rédige le lien et le SMS', () => {
        const link = referralLink('https://maaleek.com/', 'AB3K9Z');
        expect(link).toBe('https://maaleek.com/r/AB3K9Z');
        const sms = invitationSms({ firstName: 'Awa', link, code: 'AB3K9Z', onMaaleek: false });
        expect(sms).toContain(link);
        expect(sms).toContain('mon code AB3K9Z');
        expect(invitationSms({ firstName: 'Awa', link, code: 'AB3K9Z', onMaaleek: true })).not.toContain('code');
    });
});
