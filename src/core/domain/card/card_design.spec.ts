import { contrastOn, normalizeCardDesign, normalizeUrl, toFlutterColor, DEFAULT_CARD_DESIGN } from './card_design';

describe('card_design', () => {
    it('normalise les couleurs vers 0xffRRGGBB', () => {
        expect(toFlutterColor('#1A2B3C')).toBe('0xff1a2b3c');
        expect(toFlutterColor('0xff000000')).toBe('0xff000000');
        expect(toFlutterColor('abc')).toBeNull();
    });

    it('choisit un texte lisible selon le fond', () => {
        expect(contrastOn('#ffffff')).toBe('0xff111111');
        expect(contrastOn('#0b1f3a')).toBe('0xffffffff');
    });

    it('nettoie les URLs', () => {
        expect(normalizeUrl('maaleek.app')).toBe('https://maaleek.app');
        expect(normalizeUrl('pas une url')).toBe('');
        expect(normalizeUrl('')).toBe('');
    });

    it('retombe sur les valeurs par défaut et borne la taille du logo', () => {
        expect(normalizeCardDesign(null)).toEqual(DEFAULT_CARD_DESIGN);
        const d = normalizeCardDesign({ template: 'executive', paper: 'nope', logo_scale: 999 });
        expect(d.template).toBe('executive');
        expect(d.paper).toBe('matte');
        expect(d.logo_scale).toBe(140);
    });

    it('désactive une pub vide', () => {
        const d = normalizeCardDesign({ promo: { enabled: true, title: ' ', message: '' } });
        expect(d.promo.enabled).toBe(false);
    });
});
