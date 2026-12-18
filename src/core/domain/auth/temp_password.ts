import { randomInt } from "crypto";

/**
 * Mots de passe provisoires envoyés par SMS (création d'entreprise, mot de passe oublié
 * des espaces business et console). Fonctions pures, testées.
 */

/** Ni 0/O ni 1/I/l : se lit et se recopie sans erreur depuis un SMS. */
const UPPER = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const LOWER = 'abcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';

/** Durée de validité d'un mot de passe provisoire demandé via « mot de passe oublié ». */
export const RESET_PASSWORD_TTL_MS = 60 * 60 * 1000;
/** Délai minimal entre deux demandes pour le même compte (anti-abus, coût SMS). */
export const RESET_PASSWORD_COOLDOWN_MS = 2 * 60 * 1000;

/**
 * Mot de passe aléatoire de 10 caractères au format « Ab3d-Ef5g » + chiffre :
 * majuscules, minuscules et chiffres garantis (générateur cryptographique).
 */
export function generateTempPassword(random: (max: number) => number = (max) => randomInt(0, max)): string {
    const pick = (alphabet: string) => alphabet[random(alphabet.length)];
    const block = () => pick(UPPER) + pick(LOWER) + pick(DIGITS) + pick(LOWER);
    return `${block()}-${block()}${pick(DIGITS)}`;
}

/** « 0708227817 » → « ••• 17 » (numéro affiché sans être divulgué). */
export function maskPhone(countryCode: string, number: string): string {
    const digits = (number ?? '').replace(/\D/g, '');
    return `+${countryCode} ••• ${digits.slice(-2)}`;
}

/** SMS du mot de passe provisoire (espace business). */
export function businessResetSms(p: { company: string; email: string; password: string }): string {
    return `Maaleek Business - ${p.company} : votre nouveau mot de passe est ${p.password} (identifiant ${p.email}). `
        + `Valable 1 h, modifiez-le après connexion. Pas à l'origine de la demande ? Ignorez ce SMS.`;
}

/** SMS du mot de passe provisoire (console d'administration). */
export function consoleResetSms(p: { password: string }): string {
    return `Console Maaleek : votre nouveau mot de passe est ${p.password}. `
        + `Valable 1 h, modifiez-le après connexion. Pas à l'origine de la demande ? Ignorez ce SMS.`;
}

/** SMS d'un utilisateur déjà inscrit désigné gérant d'une nouvelle entreprise. */
export function appointedManagerSms(p: { firstName: string; company: string; email: string; password: string }): string {
    return `Bonjour ${p.firstName}, vous êtes gérant(e) de ${p.company} sur Maaleek Business. `
        + `Connexion : ${p.email}, mot de passe ${p.password}. Pensez à le modifier.`;
}
