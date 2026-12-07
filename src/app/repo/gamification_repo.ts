import { Injectable } from "@nestjs/common";
import { PrismaService } from "src/prisma.service";

@Injectable()
export class GamificationRepo {

    constructor(private readonly prisma: PrismaService) {}

    /**
     * Enregistre un événement. Renvoie `false` s'il existait déjà
     * (même `dedupe_key`) : l'action n'est alors pas recomptée.
     */
    async record(event: { account_id: string; type: string; subject_id?: string | null; source?: string; dedupe_key: string }): Promise<boolean> {
        const result = await this.prisma.gamificationEvent.createMany({
            data: [{
                account_id: event.account_id,
                type: event.type,
                subject_id: event.subject_id ?? null,
                source: event.source ?? null,
                dedupe_key: event.dedupe_key,
            }],
            skipDuplicates: true,
        });
        return result.count > 0;
    }

    /** Ouvertures de MA carte par d'autres utilisateurs (vues de carte). */
    async cardViews(account_id: string): Promise<number> {
        const account = await this.prisma.account.findUnique({ where: { id: account_id }, select: { user_id: true } });
        if (!account) return 0;
        return this.prisma.businessCardView.count({
            where: { business_card: { user_id: account.user_id }, viewer_id: { not: account_id } },
        });
    }

    async count(account_id: string, type: string, since?: Date): Promise<number> {
        return this.prisma.gamificationEvent.count({
            where: { account_id, type, ...(since ? { created_at: { gte: since } } : {}) },
        });
    }

    /** Nombre de sujets (contacts) distincts pour un type d'événement. */
    async countDistinctSubjects(account_id: string, type: string, since?: Date, until?: Date): Promise<number> {
        const created_at = since || until ? { ...(since ? { gte: since } : {}), ...(until ? { lt: until } : {}) } : undefined;
        const rows = await this.prisma.gamificationEvent.findMany({
            where: { account_id, type, subject_id: { not: null }, ...(created_at ? { created_at } : {}) },
            select: { subject_id: true },
            distinct: ['subject_id'],
        });
        return rows.length;
    }

    /** Dates des événements « actifs » depuis `since` (calcul des séries). */
    async activityDates(account_id: string, types: string[], since: Date): Promise<Date[]> {
        const rows = await this.prisma.gamificationEvent.findMany({
            where: { account_id, type: { in: types }, created_at: { gte: since } },
            select: { created_at: true },
        });
        return rows.map(r => r.created_at);
    }

    async badges(account_id: string): Promise<{ code: string; unlocked_at: Date }[]> {
        return this.prisma.accountBadge.findMany({
            where: { account_id },
            select: { code: true, unlocked_at: true },
            orderBy: { unlocked_at: 'asc' },
        });
    }

    /** Débloque un badge. Renvoie `false` s'il l'était déjà. */
    async unlockBadge(account_id: string, code: string): Promise<boolean> {
        const result = await this.prisma.accountBadge.createMany({
            data: [{ account_id, code }],
            skipDuplicates: true,
        });
        return result.count > 0;
    }
}
