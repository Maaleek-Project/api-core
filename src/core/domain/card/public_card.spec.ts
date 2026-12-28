import { RateWindow, cssColor, mediaUrl, phoneParts, toPublicCard } from './public_card';

describe('carte publique (lien de partage)', () => {
    const base = 'https://media.test';

    it('convertit les couleurs Flutter en CSS', () => {
        expect(cssColor('0xff0b1f3a', '#000000')).toBe('#0b1f3a');
        expect(cssColor('#C9A227', '#000000')).toBe('#c9a227');
        expect(cssColor('rouge', '#123456')).toBe('#123456');
    });

    it('rend les médias absolus', () => {
        expect(mediaUrl('maaleek/companies/logos/a.png', base)).toBe('https://media.test/maaleek/companies/logos/a.png');
        expect(mediaUrl('https://cdn.x/a.png', base)).toBe('https://cdn.x/a.png');
        expect(mediaUrl('  ', base)).toBeNull();
    });

    it('formate le numéro par paires avec un lien international', () => {
        expect(phoneParts('0708459210', '225')).toEqual({ label: '07 08 45 92 10', href: 'tel:+2250708459210' });
        expect(phoneParts('2250708459210', '+225')).toEqual({ label: '07 08 45 92 10', href: 'tel:+2250708459210' });
        expect(phoneParts('', '225')).toEqual({ label: '', href: '' });
    });

    it('carte individuelle : style Maaleek, liens personnels', () => {
        const card = toPublicCard({
            code: 'ABC234', civility: 'M.', name: 'Koné', surname: 'Awa', job: 'Designer',
            number: '0708459210', email: 'awa@x.ci', country_code: '225',
            social_networks: ['linkedin.com/in/awa', '', 'facebook.com/awa'],
        }, base);
        expect(card.full_name).toBe('M. Koné Awa');
        expect(card.company).toBeNull();
        expect(card.address).toBe('');
        expect(card.linkedin).toBe('https://linkedin.com/in/awa');
        expect(card.website).toBe('');
        expect(card.facebook).toBe('https://facebook.com/awa');
    });

    it('carte d\'entreprise : charte, logo absolu, liens de l\'entreprise par défaut', () => {
        const card = toPublicCard({
            code: 'ABC234', name: 'Awa', surname: 'Koné', number: '0708459210', country_code: '225',
            social_networks: [],
            company: {
                name: 'Baticorp', slogan: 'Bâtir', address: 'Plateau', logo: 'logos/b.png', back_logo: null,
                website: 'baticorp.ci', linkedin: '', back_background_color: '0xff064e3b',
                front_background_color: '0xfffbfaf6', front_text_color: '0xff0f2a22',
                card_design: { template: 'executive', accent_color: '#d4b483', font: 'lora', paper: 'cotton' },
            },
        }, base);
        expect(card.address).toBe('Plateau');
        expect(card.website).toBe('https://baticorp.ci');
        expect(card.company).toMatchObject({
            name: 'Baticorp', logo: 'https://media.test/logos/b.png', back_logo: null,
            primary_color: '#064e3b', background_color: '#fbfaf6', text_color: '#0f2a22', accent_color: '#d4b483',
            template: 'executive', font: 'lora', paper: 'cotton',
        });
    });

    it('n\'expose aucune donnée interne', () => {
        const card = toPublicCard({ code: 'ABC234', name: 'A', number: '0700000000', company: null });
        expect(Object.keys(card).sort()).toEqual([
            'address', 'code', 'company', 'email', 'facebook', 'full_name', 'job', 'linkedin',
            'phone', 'phone_href', 'second_phone', 'second_phone_href', 'website',
        ]);
    });

    it('entreprise suspendue : la charte n\'est plus appliquée', () => {
        const card = toPublicCard({ code: 'ABC234', name: 'A', company: { name: 'X', locked: true } }, base);
        expect(card.company).toBeNull();
    });

    it('limite les consultations par adresse', () => {
        const w = new RateWindow(2, 1000);
        expect(w.allow('ip', 0)).toBe(true);
        expect(w.allow('ip', 10)).toBe(true);
        expect(w.allow('ip', 20)).toBe(false);
        expect(w.allow('autre', 20)).toBe(true);
        expect(w.allow('ip', 1500)).toBe(true);
    });
});
