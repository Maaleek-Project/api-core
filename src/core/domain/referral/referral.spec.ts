import { emailInvitationKey, generateReferralCode, invitationEmail, invitationSms, maskRecipient, normalizeEmail, normalizePhone, normalizeReferralCode, referralLink } from './referral';
import { shareCardSms } from './referral';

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

    it("prépare l'invitation par email", () => {
        expect(normalizeEmail('  Awa.K@Gmail.COM ')).toBe('awa.k@gmail.com');
        expect(normalizeEmail('pas-un-email')).toBeNull();
        expect(emailInvitationKey('awa@x.ci')).toBe('mail:awa@x.ci');
        expect(maskRecipient({ phone: 'mail:awa@x.ci', email: 'awa@x.ci' })).toBe('a•••@x.ci');
        expect(maskRecipient({ phone: '0708227817' })).toBe('•••• 17');
        const mail = invitationEmail({ firstName: 'Awa', link: 'https://maaleek.com/r/AB3K9Z', code: 'AB3K9Z', onMaaleek: false });
        expect(mail.subject).toContain('Awa');
        expect(mail.body).toContain('https://maaleek.com/r/AB3K9Z');
        expect(mail.body).toContain('AB3K9Z');
    });
});

describe('shareCardSms', () => {
    it('met le nom de l\'expéditeur en tête et tient dans un SMS', () => {
        const sms = shareCardSms({ senderName: 'Awa  Koné', link: 'https://maaleek.com/r/ABC234', code: 'ABC234', onMaaleek: false });
        expect(sms.startsWith('Awa Koné vous partage')).toBe(true);
        expect(sms).toContain('https://maaleek.com/r/ABC234');
        expect(sms).toContain('ABC234 pour la recevoir');
        expect(sms.length).toBeLessThanOrEqual(160);
    });

    it('sans code pour un destinataire déjà inscrit', () => {
        const sms = shareCardSms({ senderName: 'Awa Koné', link: 'https://maaleek.com/r/ABC234', code: 'ABC234', onMaaleek: true });
        expect(sms).toBe('Awa Koné vous partage sa carte de visite Maaleek : https://maaleek.com/r/ABC234');
    });
});
