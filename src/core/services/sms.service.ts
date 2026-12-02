import { Injectable, Logger } from "@nestjs/common";

/**
 * Envoi de SMS (fournisseur LeTexto, même appel que les codes de vérification).
 * Ne lève jamais d'erreur : retourne `false` si l'envoi a échoué.
 */
@Injectable()
export class SmsService {
    private readonly logger = new Logger(SmsService.name);

    /** @param to indicatif + numéro, sans « + » (ex. 2250700000000). */
    async send(to: string, content: string): Promise<boolean> {
        try {
            const res = await fetch("https://apis.letexto.com/v1/messages/send", {
                method: 'POST',
                headers: {
                    "Authorization": `Bearer ${process.env.SMS_API_KEY}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ from: "Maaleek", to, content }),
            });
            if (!res.ok) this.logger.warn(`SMS non envoyé à ${to} (HTTP ${res.status})`);
            return res.ok;
        } catch (e) {
            this.logger.warn(`SMS non envoyé à ${to} : ${(e as Error).message}`);
            return false;
        }
    }
}
