/**
 * Design de la carte de visite entreprise (espace business).
 *
 * Les couleurs « historiques » (front/back background/text) restent stockées
 * dans leurs colonnes pour la compatibilité avec l'application mobile ; tout le
 * reste du design (gabarit, accent, typo, papier, logo, pub 5 s) vit dans la
 * colonne JSON `card_design`, normalisée ici.
 */

export const CARD_TEMPLATES = ['classic', 'minimal', 'executive', 'creative'] as const;
export const CARD_FONTS = ['poppins', 'montserrat', 'playfair', 'lora', 'inter', 'space_grotesk'] as const;
export const CARD_PAPERS = ['matte', 'grain', 'cotton', 'kraft', 'metallic', 'softtouch'] as const;
export const LOGO_ANIMATIONS = ['static', 'shine', 'pulse', 'float', 'tilt', 'halo'] as const;
export const LOGO_ICONS = ['none', 'briefcase', 'building', 'rocket', 'leaf', 'diamond', 'globe'] as const;

export type CardTemplate = (typeof CARD_TEMPLATES)[number];
export type CardFont = (typeof CARD_FONTS)[number];
export type CardPaper = (typeof CARD_PAPERS)[number];
export type LogoAnimation = (typeof LOGO_ANIMATIONS)[number];
export type LogoIcon = (typeof LOGO_ICONS)[number];

export const LOGO_SCALE_MIN = 60;
export const LOGO_SCALE_MAX = 140;
export const PROMO_DURATION_SECONDS = 5;

export interface CardPromo {
    enabled: boolean;
    title: string;
    message: string;
    cta_label: string;
    cta_url: string;
}

export interface CardDesign {
    template: CardTemplate;
    accent_color: string;     // 0xffRRGGBB
    font: CardFont;
    paper: CardPaper;
    logo_icon: LogoIcon;      // pictogramme utilisé quand aucun logo n'est importé
    logo_scale: number;       // en %
    logo_animation: LogoAnimation;
    promo: CardPromo;
}

export const DEFAULT_CARD_DESIGN: CardDesign = {
    template: 'classic',
    accent_color: '0xffc9a227',
    font: 'poppins',
    paper: 'matte',
    logo_icon: 'briefcase',
    logo_scale: 100,
    logo_animation: 'static',
    promo: { enabled: false, title: '', message: '', cta_label: '', cta_url: '' },
};

function pick<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
    return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function text(value: unknown, max: number): string {
    return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/**
 * Normalise une couleur vers le format Flutter `0xffRRGGBB`.
 * Accepte `#RRGGBB`, `RRGGBB`, `0xRRGGBB`, `0xAARRGGBB`. Retourne null si invalide.
 */
export function toFlutterColor(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    let hex = value.trim().toLowerCase().replace(/^#/, '').replace(/^0x/, '');
    if (/^[0-9a-f]{6}$/.test(hex)) hex = `ff${hex}`;
    if (!/^[0-9a-f]{8}$/.test(hex)) return null;
    return `0x${hex}`;
}

/** Couleur de texte lisible (noir ou blanc) sur un fond donné. */
export function contrastOn(color: string): string {
    const hex = (toFlutterColor(color) ?? '0xffffffff').slice(4);
    const [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(c => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance > 0.45 ? '0xff111111' : '0xffffffff';
}

/** URL http(s) propre, ou chaîne vide. Ajoute https:// si le schéma manque. */
export function normalizeUrl(value: unknown, max = 255): string {
    const raw = text(value, max);
    if (!raw) return '';
    const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
        const url = new URL(withScheme);
        return url.hostname.includes('.') ? url.toString().replace(/\/$/, '') : '';
    } catch {
        return '';
    }
}

/** Fusionne une valeur brute (BDD ou requête) avec les valeurs par défaut. */
export function normalizeCardDesign(raw: unknown): CardDesign {
    const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
    const promo = (src.promo && typeof src.promo === 'object' ? src.promo : {}) as Record<string, any>;
    const scale = Number(src.logo_scale);
    const d = DEFAULT_CARD_DESIGN;

    const normalizedPromo: CardPromo = {
        enabled: promo.enabled === true,
        title: text(promo.title, 60),
        message: text(promo.message, 160),
        cta_label: text(promo.cta_label, 30),
        cta_url: normalizeUrl(promo.cta_url),
    };
    // Une pub sans contenu ne peut pas être active.
    if (!normalizedPromo.title && !normalizedPromo.message) normalizedPromo.enabled = false;

    return {
        template: pick(CARD_TEMPLATES, src.template, d.template),
        accent_color: toFlutterColor(src.accent_color) ?? d.accent_color,
        font: pick(CARD_FONTS, src.font, d.font),
        paper: pick(CARD_PAPERS, src.paper, d.paper),
        logo_icon: pick(LOGO_ICONS, src.logo_icon, d.logo_icon),
        logo_scale: Number.isFinite(scale)
            ? Math.round(Math.min(LOGO_SCALE_MAX, Math.max(LOGO_SCALE_MIN, scale)))
            : d.logo_scale,
        logo_animation: pick(LOGO_ANIMATIONS, src.logo_animation, d.logo_animation),
        promo: normalizedPromo,
    };
}
