import { Injectable } from "@nestjs/common";
import { ExchangeRequestStatus } from "@prisma/client";
import { PrismaService } from "src/prisma.service";

/**
 * Partages de cartes de visite.
 * Un échange ACCEPTED (sender → recipient) signifie que la carte du `sender`
 * a été transmise au `recipient` : c'est un partage effectué par le sender.
 */
@Injectable()
export class ShareRepo {

    constructor(private readonly prisma: PrismaService) {}

    /** Dates des partages, regroupées par compte émetteur. */
    async datesBySenders(account_ids: string[]): Promise<Map<string, Date[]>> {
        const result = new Map<string, Date[]>();
        if (account_ids.length === 0) return result;
        const rows = await this.prisma.exchangeRequest.findMany({
            where: { status: ExchangeRequestStatus.ACCEPTED, sender_id: { in: [...new Set(account_ids)] } },
            select: { sender_id: true, created_at: true },
        });
        for (const r of rows) {
            const list = result.get(r.sender_id) ?? [];
            list.push(r.created_at);
            result.set(r.sender_id, list);
        }
        return result;
    }

    /** Nombre de partages sur la période [from, to[ (bornes optionnelles). */
    async count(from?: Date, to?: Date): Promise<number> {
        return this.prisma.exchangeRequest.count({
            where: {
                status: ExchangeRequestStatus.ACCEPTED,
                ...(from || to ? { created_at: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
            },
        });
    }

    /** Dates de tous les partages sur la période [from, to[. */
    async datesBetween(from: Date, to: Date): Promise<Date[]> {
        const rows = await this.prisma.exchangeRequest.findMany({
            where: { status: ExchangeRequestStatus.ACCEPTED, created_at: { gte: from, lt: to } },
            select: { created_at: true },
        });
        return rows.map(r => r.created_at);
    }
}
