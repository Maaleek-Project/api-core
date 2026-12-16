import { createHmac, timingSafeEqual } from 'crypto';

/**
 * QR code d'abonnement à une entreprise, signé :
 * `https://maaleek.com/c/<companyId>.<signature>`.
 *
 * La signature (HMAC-SHA256 tronqué) prouve que le QR a été émis par Maaleek :
 * impossible de fabriquer un QR pour une autre entreprise en changeant l'identifiant.
 */
const SIGNATURE_LENGTH = 16;

export function signCompany(companyId: string, secret: string): string {
    return createHmac('sha256', secret).update(`company:${companyId}`).digest('base64url').slice(0, SIGNATURE_LENGTH);
}

export function verifyCompanySignature(companyId: string, signature: string | null | undefined, secret: string): boolean {
    if (!signature || signature.length !== SIGNATURE_LENGTH) return false;
    const expected = Buffer.from(signCompany(companyId, secret));
    const given = Buffer.from(signature);
    return expected.length === given.length && timingSafeEqual(expected, given);
}

export function companyQrLink(baseUrl: string, companyId: string, secret: string): string {
    return `${baseUrl.replace(/\/$/, '')}/c/${companyId}.${signCompany(companyId, secret)}`;
}

/** Secret de signature : variable dédiée, sinon celle des jetons. */
export function companyQrSecret(): string {
    return process.env.COMPANY_QR_SECRET || process.env.JWT_SECRET || 'maaleek-company-qr';
}
