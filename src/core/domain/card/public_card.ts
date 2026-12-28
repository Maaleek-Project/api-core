import { normalizeCardDesign, normalizeUrl } from './card_design';

/**
 * Carte de visite publique, affichée sur le site (https://maaleek.com/r/CODE)
 * quand un utilisateur partage sa carte par SMS ou par lien.
 *
 * Ne contient que ce qui est imprimé sur la carte : aucun identifiant interne,
 * aucune donnée de compte.
 */

/** Code de partage : même alphabet que les codes de parrainage (pas de 0/O ni 1/I/L). */
export const SHARE_CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;

/** Stockage des médias (logos), utilisé quand la base contient un chemin relatif. */
export const DEFAULT_MEDIA_BASE_URL = 'https://pub-7cecaf3a6cda41fb88396be35028a71e.r2.dev';

export interface PublicCardCompany {
    name: string;
    slogan: string;
    logo: string | null;
    back_logo: string | null;
    /** Couleurs CSS (#rrggbb) : principale (verso, bandes), fond et texte du recto, accent. */
    primary_color: string;
    background_color: string;
    text_color: string;
    accent_color: string;
    template: string;
    font: string;
    paper: string;
    logo_icon: string;
    logo_scale: number;
    logo_animation: string;
}

export interface PublicCard {
    code: string;
    full_name: string;
    job: string;
    phone: string;
    phone_href: string;
    second_phone: string;
    second_phone_href: string;
    email: string;
    address: string;
    website: string;
    linkedin: string;
    facebook: string;
    company: PublicCardCompany | null;
}

export interface PublicCardSource {
    code: string;
    civility?: string | null;
    name?: string | null;
    surname?: string | null;
    job?: string | null;
    number?: string | null;
    secondary_number?: string | null;
    email?: string | null;
    /** Liste ordonnée `[linkedin, portfolio, facebook]`. */
    social_networks?: string[] | null;
    country_code?: string | null;
    company?: {
        name: string;
        slogan?: string | null;
        address?: string | null;
        logo?: string | null;
        back_logo?: string | null;
        website?: string | null;
        linkedin?: string | null;
        front_background_color?: string | null;
        front_text_color?: string | null;
        back_background_color?: string | null;
        card_design?: unknown;
        locked?: boolean | null;
    } | null;
}

const clean = (v: string | null | undefined) => (v ?? '').trim();

/** Chemin de média → URL absolue (les URL déjà absolues sont conservées). */
export function mediaUrl(path: string | null | undefined, base: string): string | null {
    const p = clean(path);
    if (!p) return null;
    if (/^https?:\/\//i.test(p)) return p;
    return `${base.replace(/\/+$/, '')}/${p.replace(/^\/+/, '')}`;
}

/** Couleur Flutter `0xAARRGGBB` (ou `#RRGGBB`) → `#rrggbb`, sinon la valeur par défaut. */
export function cssColor(value: string | null | undefined, fallback: string): string {
    let hex = clean(value).toLowerCase().replace(/^#/, '').replace(/^0x/, '');
    if (/^[0-9a-f]{8}$/.test(hex)) hex = hex.slice(2);
    return /^[0-9a-f]{6}$/.test(hex) ? `#${hex}` : fallback;
}

/** Numéro local sans l'indicatif, s'il a été saisi avec. */
function localDigits(number: string, countryCode: string): string {
    const digits = number.replace(/\D/g, '');
    const cc = countryCode.replace(/\D/g, '');
    return cc && digits.startsWith(cc) && digits.length - cc.length >= 8 ? digits.slice(cc.length) : digits;
}

/** Affichage par paires (comme l'application) et lien `tel:` international. */
export function phoneParts(number: string | null | undefined, countryCode: string | null | undefined): { label: string; href: string } {
    const raw = clean(number);
    if (!raw) return { label: '', href: '' };
    if (raw.startsWith('+')) return { label: raw, href: `tel:${raw.replace(/[^\d+]/g, '')}` };
    const local = localDigits(raw, clean(countryCode));
    const label = local.replace(/(\d{2})(?=\d)/g, '$1 ');
    const cc = clean(countryCode).replace(/\D/g, '');
    return { label, href: `tel:${cc ? `+${cc}` : ''}${local}` };
}

export function toPublicCard(src: PublicCardSource, mediaBase: string = DEFAULT_MEDIA_BASE_URL): PublicCard {
    const [linkedin = '', portfolio = '', facebook = ''] = (src.social_networks ?? []).map(s => clean(s));
    const phone = phoneParts(src.number, src.country_code);
    const second = phoneParts(src.secondary_number, src.country_code);
    // Une entreprise suspendue ne prête plus sa charte : la carte s'affiche au style Maaleek.
    const c = src.company && !src.company.locked ? src.company : null;

    let company: PublicCardCompany | null = null;
    if (c) {
        const design = normalizeCardDesign(c.card_design);
        company = {
            name: clean(c.name),
            slogan: clean(c.slogan),
            logo: mediaUrl(c.logo, mediaBase),
            back_logo: mediaUrl(c.back_logo, mediaBase),
            primary_color: cssColor(c.back_background_color, '#0b1f3a'),
            background_color: cssColor(c.front_background_color, '#ffffff'),
            text_color: cssColor(c.front_text_color, '#111827'),
            accent_color: cssColor(design.accent_color, '#c9a227'),
            template: design.template,
            font: design.font,
            paper: design.paper,
            logo_icon: design.logo_icon,
            logo_scale: design.logo_scale,
            logo_animation: design.logo_animation,
        };
    }

    return {
        code: src.code,
        full_name: [src.civility, src.name, src.surname].map(clean).filter(Boolean).join(' '),
        job: clean(src.job),
        phone: phone.label,
        phone_href: phone.href,
        second_phone: second.label,
        second_phone_href: second.href,
        email: clean(src.email),
        address: c ? clean(c.address) : '',
        // Les liens personnels priment sur ceux de l'entreprise (comme dans l'application).
        website: normalizeUrl(portfolio) || (c ? normalizeUrl(c.website) : ''),
        linkedin: normalizeUrl(linkedin) || (c ? normalizeUrl(c.linkedin) : ''),
        facebook: normalizeUrl(facebook),
        company,
    };
}

/**
 * Limite simple par clé (adresse IP) sur une fenêtre glissante, en mémoire :
 * empêche de parcourir les codes de partage en masse.
 */
export class RateWindow {
    private readonly hits = new Map<string, number[]>();

    constructor(private readonly max: number, private readonly windowMs: number) {}

    allow(key: string, now: number = Date.now()): boolean {
        const since = now - this.windowMs;
        const recent = (this.hits.get(key) ?? []).filter(t => t > since);
        if (recent.length >= this.max) {
            this.hits.set(key, recent);
            return false;
        }
        recent.push(now);
        this.hits.set(key, recent);
        if (this.hits.size > 10_000) this.prune(since);
        return true;
    }

    private prune(since: number): void {
        for (const [key, times] of this.hits) {
            if (!times.some(t => t > since)) this.hits.delete(key);
        }
    }
}
