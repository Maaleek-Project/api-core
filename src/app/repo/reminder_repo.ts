import { Injectable } from "@nestjs/common";
import { GamificationEventType } from "src/core/domain/gamification/gamification.catalog";
import { PrismaService } from "src/prisma.service";

/**
 * Relances : prises de contact lancées depuis l'app (appel, SMS, e-mail, WhatsApp…).
 * Source : événements `reminder_sent` (au plus un par contact et par semaine, cf. dedupe_key).
 */
@Injectable()
export class ReminderRepo {

    constructor(private readonly prisma: PrismaService) {}

    /** Dates des relances, regroupées par compte. */
    async datesByAccounts(account_ids: string[]): Promise<Map<string, Date[]>> {
        const result = new Map<string, Date[]>();
        if (account_ids.length === 0) return result;
        const rows = await this.prisma.gamificationEvent.findMany({
            where: { type: GamificationEventType.REMINDER_SENT, account_id: { in: [...new Set(account_ids)] } },
            select: { account_id: true, created_at: true },
        });
        for (const r of rows) {
            const list = result.get(r.account_id) ?? [];
            list.push(r.created_at);
            result.set(r.account_id, list);
        }
        return result;
    }

    /** Nombre de relances sur [from, to[ (bornes optionnelles), toute la plateforme. */
    async count(from?: Date, to?: Date): Promise<number> {
        return this.prisma.gamificationEvent.count({
            where: {
                type: GamificationEventType.REMINDER_SENT,
                ...(from || to ? { created_at: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
            },
        });
    }
}
