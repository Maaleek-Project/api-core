import { randomInt } from "crypto";

export class SharedUtil {

    /**
     * Code de vérification aléatoire (générateur cryptographique).
     * `OTP_FIXED_CODE` (ex. « 1234 ») force un code fixe pour les tests ou la
     * revue des stores — ne jamais le définir en production.
     */
    static generateOtp(length: number): string {
        const fixed = process.env.OTP_FIXED_CODE?.trim();
        if (fixed && /^\d+$/.test(fixed)) return fixed.padStart(length, '0').slice(-length);
        let otp = '';
        for (let i = 0; i < length; i++) {
            otp += randomInt(0, 10).toString();
        }
        return otp;
    }

    static isTimeUp(last_date : Date, time : number) : boolean {
        const now : Date = new Date();
        const diff = now.getTime() - last_date.getTime();
        return  diff > time * 1000 * 60;
    }

    static addDaysToNow(days: number): Date {
        return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }

}