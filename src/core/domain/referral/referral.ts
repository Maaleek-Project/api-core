/**
 * Parrainage (fonctions pures, testées).
 *
 * - Chaque utilisateur a un code de parrainage (6 caractères, sans caractères ambigus).
 * - Il partage sa carte par SMS avec un lien contenant ce code.
 * - Filleul non inscrit : à son inscription, le parrain gagne REFERRAL_BONUS_CARDS cartes
 *   et le filleul reçoit automatiquement la carte du parrain.
 * - Destinataire déjà inscrit : en ouvrant le lien, il reçoit directement la carte.
 */

export const REFERRAL_BONUS_CARDS = 10;
export const REFERRAL_CODE_LENGTH = 6;

/** Ni 0/O ni 1/I/L : le code se lit et se recopie sans erreur. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateReferralCode(random: () => number = Math.random): string {
    let code = '';
    for (let i = 0; i < REFERRAL_CODE_LENGTH; i++) code += ALPHABET[Math.floor(random() * ALPHABET.length)];
    return code;
}

/** Code saisi ou lu dans un lien → forme canonique, ou null s'il est invalide. */
export function normalizeReferralCode(raw?: string | null): string | null {
    const code = (raw ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== REFERRAL_CODE_LENGTH) return null;
    return [...code].every(c => ALPHABET.includes(c)) ? code : null;
}

/**
 * Numéro local comparable à l'identifiant de connexion (chiffres seuls, sans indicatif).
 * « +225 07 08 22 78 17 », « 002250708227817 » et « 0708227817 » donnent « 0708227817 ».
 */
export function normalizePhone(raw: string, countryCode?: string | null): string {
    let digits = (raw ?? '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    const cc = (countryCode ?? '').replace(/\D/g, '');
    if (cc && digits.startsWith(cc) && digits.length - cc.length >= 8) digits = digits.slice(cc.length);
    return digits;
}

export function referralLink(baseUrl: string, code: string): string {
    return `${baseUrl.replace(/\/$/, '')}/r/${code}`;
}

/** Texte du SMS d'invitation (envoyé depuis le téléphone de l'utilisateur). */
export function invitationSms(input: { firstName: string; link: string; code: string; onMaaleek: boolean }): string {
    return input.onMaaleek
        ? `Bonjour, voici ma carte de visite sur Maaleek : ${input.link} — ${input.firstName}`
        : `Bonjour, je vous partage ma carte de visite Maaleek : ${input.link} `
          + `Inscrivez-vous avec mon code ${input.code} pour la recevoir automatiquement. — ${input.firstName}`;
}

/** SMS de partage envoyés par Maaleek : au plus N par utilisateur sur 24 h… */
export const SHARE_SMS_DAILY_LIMIT = 10;
/** … et un seul par destinataire sur 24 h. */
export const SHARE_SMS_RECIPIENT_COOLDOWN_HOURS = 24;

/**
 * SMS de partage envoyé par Maaleek (expéditeur « maaleek ») au nom de l'utilisateur :
 * le nom de l'expéditeur figure en tête, le texte tient dans un seul SMS autant que possible.
 */
export function shareCardSms(input: { senderName: string; link: string; code: string; onMaaleek: boolean }): string {
    const name = input.senderName.trim().replace(/\s+/g, ' ').slice(0, 40) || 'Un contact';
    return input.onMaaleek
        ? `${name} vous partage sa carte de visite Maaleek : ${input.link}`
        : `${name} vous partage sa carte de visite Maaleek : ${input.link} Inscrivez-vous avec le code ${input.code} pour la recevoir.`;
}

/** Email : forme canonique (minuscules, sans espaces), ou null s'il est invalide. */
export function normalizeEmail(raw?: string | null): string | null {
    const email = (raw ?? '').trim().toLowerCase();
    return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null;
}

/**
 * Clé d'une invitation par email dans la colonne `phone` (unique par parrain).
 * Préfixée pour ne jamais être confondue avec un numéro.
 */
export function emailInvitationKey(email: string): string {
    return `mail:${email}`;
}

/** Destinataire masqué pour l'affichage : « •••• 17 » ou « a•••@gmail.com ». */
export function maskRecipient(input: { phone: string; email?: string | null }): string {
    if (input.email) {
        const [user, domain] = input.email.split('@');
        return `${user.slice(0, 1)}•••@${domain}`;
    }
    return input.phone.length > 2 ? `•••• ${input.phone.slice(-2)}` : input.phone;
}

/** Email d'invitation (envoyé depuis la messagerie de l'utilisateur). */
export function invitationEmail(input: { firstName: string; link: string; code: string; onMaaleek: boolean }): { subject: string; body: string } {
    const subject = `${input.firstName} vous partage sa carte de visite Maaleek`;
    const body = input.onMaaleek
        ? `Bonjour,\n\nVoici ma carte de visite sur Maaleek : ${input.link}\n\nOuvrez ce lien depuis votre téléphone pour l'ajouter à vos contacts.\n\n${input.firstName}`
        : `Bonjour,\n\nJe vous partage ma carte de visite Maaleek : ${input.link}\n\n`
          + `Inscrivez-vous gratuitement avec mon code ${input.code} pour la recevoir automatiquement dans vos contacts.\n\n${input.firstName}`;
    return { subject, body };
}
