import { Injectable, Logger } from "@nestjs/common";

/** Wassoya limite le contenu d'un SMS à 400 caractères. */
const MAX_CONTENT = 400;

/**
 * Numéro au format international attendu par Wassoya : chiffres uniquement,
 * sans « + » ni « 00 » (ex. « +225 07 00 00 00 00 » → « 2250700000000 »).
 */
export function toWassoyaNumber(raw: string): string {
    const digits = (raw ?? '').replace(/\D/g, '');
    return digits.startsWith('00') ? digits.slice(2) : digits;
}

export interface SmsBalance {
    balance: number;
    currency: string;
}

export interface SmsCampaignResult {
    ok: boolean;
    campaignId?: string;
    totalRecipients?: number;
    /** Montant débité en XOF. */
    totalCost?: number;
    /** Code HTTP renvoyé par Wassoya (402 : solde insuffisant). */
    status?: number;
    error?: string;
}

/** Nom de l'application, exigé dans chaque SMS par l'opérateur pour l'expéditeur « maaleek ». */
export const SMS_BRAND = 'maaleek';
const BRAND_PATTERN = new RegExp(SMS_BRAND, 'gi');

function clip(content: string): string {
    return content.length > MAX_CONTENT ? `${content.slice(0, MAX_CONTENT - 1)}…` : content;
}

/**
 * Texte réellement envoyé : il contient toujours « maaleek » (en minuscules), sinon
 * l'opérateur bloque l'expéditeur. Les mentions existantes sont mises en minuscules ;
 * à défaut, le texte est préfixé par « maaleek : ». Coupé à 400 caractères sans perdre le nom.
 */
export function brandSms(content: string): string {
    const text = (content ?? '').trim().replace(BRAND_PATTERN, SMS_BRAND);
    const clipped = clip(text);
    return clipped.includes(SMS_BRAND) ? clipped : clip(`${SMS_BRAND} : ${text}`);
}

/** Nombre de segments facturés pour un SMS (GSM-7 : 160 / 153 ; Unicode : 70 / 67). */
export function smsSegments(content: string): number {
    const text = content ?? '';
    if (!text.length) return 0;
    const gsm = /^[\n\r A-Za-z0-9@£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà^{}\\\[~\]|€]*$/.test(text);
    const [single, multi] = gsm ? [160, 153] : [70, 67];
    return text.length <= single ? 1 : Math.ceil(text.length / multi);
}

/**
 * Envoi de SMS via Wassoya — codes de vérification, partage de carte,
 * campagnes et notifications console.
 * Doc : https://wassoya.com/docs#tag/sms/POST/sms/messages
 *
 * Variables d'environnement :
 * - `SMS_API_KEY`  clé API Wassoya (obligatoire) ;
 * - `SMS_SENDER`   expéditeur approuvé (défaut « maaleek ») ;
 * - `SMS_API_URL`  URL de l'API (défaut https://api.wassoya.com).
 *
 * Ne lève jamais d'erreur : les échecs sont journalisés et signalés par le retour.
 */
@Injectable()
export class SmsService {
    private readonly logger = new Logger(SmsService.name);

    private get baseUrl(): string {
        return (process.env.SMS_API_URL || 'https://api.wassoya.com').replace(/\/+$/, '');
    }

    private get sender(): string {
        return process.env.SMS_SENDER || 'maaleek';
    }

    private async call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ status: number; body: any }> {
        const apiKey = process.env.SMS_API_KEY;
        if (!apiKey) throw new Error('SMS_API_KEY manquante');
        const res = await fetch(`${this.baseUrl}${path}`, {
            method,
            headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(20000),
        });
        const json = await res.json().catch(() => null);
        return { status: res.status, body: json };
    }

    /** @param to numéro international (indicatif + numéro, avec ou sans « + »). */
    async send(to: string, content: string): Promise<boolean> {
        const number = toWassoyaNumber(to);
        if (number.length < 8) {
            this.logger.warn(`SMS non envoyé : numéro invalide (${to}).`);
            return false;
        }
        try {
            const res = await this.call('POST', '/sms/messages', { from: this.sender, to: number, content: brandSms(content) });
            if (res.status >= 400 || res.body?.success === false) {
                this.logger.warn(`SMS non envoyé à ${number} (HTTP ${res.status}) : ${res.body?.error ?? 'réponse inattendue'}`);
                return false;
            }
            return true;
        } catch (e) {
            this.logger.warn(`SMS non envoyé à ${number} : ${(e as Error).message}`);
            return false;
        }
    }

    /** Solde du portefeuille Wassoya, ou null s'il est indisponible. */
    async balance(): Promise<SmsBalance | null> {
        try {
            const res = await this.call('GET', '/balance');
            const data = res.body?.data;
            if (res.status >= 400 || typeof data?.balance !== 'number') {
                this.logger.warn(`Solde SMS indisponible (HTTP ${res.status}) : ${res.body?.error ?? ''}`);
                return null;
            }
            return { balance: data.balance, currency: data.currency ?? 'XOF' };
        } catch (e) {
            this.logger.warn(`Solde SMS indisponible : ${(e as Error).message}`);
            return null;
        }
    }

    /** Même SMS à plusieurs numéros (POST /sms/campaigns), débité en une fois. */
    async campaign(name: string, numbers: string[], content: string): Promise<SmsCampaignResult> {
        const to = [...new Set(numbers.map(toWassoyaNumber).filter(n => n.length >= 8))];
        if (to.length === 0) return { ok: false, error: 'Aucun numéro valide' };
        try {
            const res = await this.call('POST', '/sms/campaigns', {
                from: this.sender, to, content: brandSms(content), campaignName: name.slice(0, 120),
            });
            const data = res.body?.data;
            if (res.status >= 400 || res.body?.success === false) {
                this.logger.warn(`Campagne SMS « ${name} » refusée (HTTP ${res.status}) : ${res.body?.error ?? ''}`);
                return { ok: false, status: res.status, error: res.body?.error ?? `HTTP ${res.status}` };
            }
            return {
                ok: true, status: res.status, campaignId: data?.campaignId,
                totalRecipients: data?.totalRecipients ?? to.length, totalCost: data?.totalCost,
            };
        } catch (e) {
            this.logger.warn(`Campagne SMS « ${name} » : ${(e as Error).message}`);
            return { ok: false, error: (e as Error).message };
        }
    }
}
