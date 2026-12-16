import { Injectable, Logger } from '@nestjs/common';
import * as QRCode from 'qrcode';
import { companyQrLink, companyQrSecret } from '../domain/company/company_qr';

const WEBSITE_URL = process.env.WEBSITE_URL ?? 'https://maaleek.com';

/**
 * QR code d'entreprise : lien signé + logo de l'entreprise au centre.
 * Rendu en SVG autonome (logo intégré en data URI) : s'affiche dans une <img>,
 * se télécharge et s'imprime sans dépendre d'un autre domaine.
 */
@Injectable()
export class CompanyQrService {
    private readonly logger = new Logger(CompanyQrService.name);

    link(companyId: string): string {
        return companyQrLink(WEBSITE_URL, companyId, companyQrSecret());
    }

    async svg(company: { id: string; name: string; logo?: string | null }): Promise<{ link: string; svg: string }> {
        const link = this.link(company.id);
        // Correction d'erreur maximale (H, ~30 %) : le logo central ne gêne pas la lecture.
        const raw: string = await QRCode.toString(link, {
            type: 'svg',
            errorCorrectionLevel: 'H',
            margin: 2,
            color: { dark: '#0f172a', light: '#ffffff' },
        });
        const size = Number(raw.match(/viewBox="0 0 (\d+) \d+"/)?.[1] ?? 0);
        const logo = await this.logoDataUri(company.logo);
        if (!size || !logo) return { link, svg: raw };

        // Zone du logo : 22 % du côté, sur un fond blanc arrondi (zone calme autour du logo).
        const box = size * 0.22;
        const pad = size * 0.025;
        const x = (size - box) / 2;
        const overlay =
            `<rect x="${x - pad}" y="${x - pad}" width="${box + 2 * pad}" height="${box + 2 * pad}" rx="${pad * 1.6}" fill="#ffffff"/>` +
            `<image href="${logo}" x="${x}" y="${x}" width="${box}" height="${box}" preserveAspectRatio="xMidYMid meet"/>`;
        return { link, svg: raw.replace('</svg>', `${overlay}</svg>`) };
    }

    /** Logo de l'entreprise en data URI (chemin relatif → hébergement des fichiers). */
    private async logoDataUri(logo?: string | null): Promise<string | null> {
        const path = logo?.trim();
        if (!path) return null;
        const url = /^https?:\/\//.test(path) ? path : `${(process.env.R2_PUBLIC_DOMAIN ?? '').replace(/\/$/, '')}/${path.replace(/^\/+/, '')}`;
        if (!/^https?:\/\//.test(url)) return null;
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
            if (!res.ok) return null;
            const type = res.headers.get('content-type') ?? 'image/png';
            if (!type.startsWith('image/')) return null;
            const bytes = Buffer.from(await res.arrayBuffer());
            if (bytes.length > 2_000_000) return null;
            return `data:${type};base64,${bytes.toString('base64')}`;
        } catch (e) {
            this.logger.warn(`Logo non intégré au QR (${url}) : ${(e as Error).message}`);
            return null;
        }
    }
}
