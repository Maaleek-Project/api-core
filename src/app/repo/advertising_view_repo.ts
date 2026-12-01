import { Injectable } from "@nestjs/common";
import { AdvertisingViewModel } from "src/core/domain/models/advertising_view.model";
import { IAdvertisingViewRepo } from "src/core/interfaces/i_advertising_view_repo";
import { PrismaService } from "src/prisma.service";

@Injectable()
export class AdvertisingViewRepo implements IAdvertisingViewRepo {

    constructor(private readonly prisma: PrismaService) {}

    async save(view: AdvertisingViewModel): Promise<AdvertisingViewModel> {
        const saved = await this.prisma.advertisingView.create({
            data: {
                id             : view.id,
                advertising_id : view.advertising_id,
                account_id     : view.account_id,
            },
        });
        return this.toView(saved);
    }

    async countByAdvertisingId(advertising_id: string): Promise<number> {
        return this.prisma.advertisingView.count({ where: { advertising_id } });
    }

    /** Vues totales et personnes uniques, par publicité. */
    async statsByAdvertisings(advertising_ids: string[]): Promise<Map<string, { views: number; unique: number }>> {
        const stats = new Map<string, { views: number; unique: number }>();
        if (advertising_ids.length === 0) return stats;
        const rows = await this.prisma.advertisingView.groupBy({
            by: ['advertising_id', 'account_id'],
            where: { advertising_id: { in: advertising_ids } },
            _count: { _all: true },
        });
        for (const r of rows) {
            const s = stats.get(r.advertising_id) ?? { views: 0, unique: 0 };
            s.views += r._count._all;
            s.unique += 1;
            stats.set(r.advertising_id, s);
        }
        return stats;
    }

    /** Dates des vues depuis `since` (agrégation par jour côté appelant). */
    async viewDates(advertising_ids: string[], since: Date): Promise<Date[]> {
        if (advertising_ids.length === 0) return [];
        const rows = await this.prisma.advertisingView.findMany({
            where: { advertising_id: { in: advertising_ids }, viewed_at: { gte: since } },
            select: { viewed_at: true },
        });
        return rows.map(r => r.viewed_at);
    }

    /** Personnes ayant vu une publicité, triées par nombre de vues. */
    async topViewers(advertising_id: string, limit = 50) {
        const rows = await this.prisma.advertisingView.groupBy({
            by: ['account_id'],
            where: { advertising_id },
            _count: { _all: true },
            orderBy: { _count: { account_id: 'desc' } },
            take: limit,
        });
        const accounts = await this.prisma.account.findMany({
            where: { id: { in: rows.map(r => r.account_id) } },
            select: { id: true, country: { select: { code: true } }, user: { select: { civility: true, name: true, surname: true, number: true } } },
        });
        const byId = new Map(accounts.map(a => [a.id, a]));
        return rows.map(r => {
            const a = byId.get(r.account_id);
            return {
                id: r.account_id,
                name: a ? `${a.user.civility} ${a.user.name} ${a.user.surname}`.trim() : 'Utilisateur',
                phone: a ? `+${a.country.code} ${a.user.number}` : undefined,
                view_count: r._count._all,
            };
        });
    }

    /** Publicités (parmi `advertising_ids`) déjà vues par le compte. */
    async viewedIdsByAccount(account_id: string, advertising_ids: string[]): Promise<Set<string>> {
        if (advertising_ids.length === 0) return new Set();
        const rows = await this.prisma.advertisingView.findMany({
            where   : { account_id, advertising_id: { in: advertising_ids } },
            select  : { advertising_id: true },
            distinct: ['advertising_id'],
        });
        return new Set(rows.map(r => r.advertising_id));
    }

    private toView(raw: any): AdvertisingViewModel {
        return {
            id             : raw.id,
            advertising_id : raw.advertising_id,
            account_id     : raw.account_id,
            viewed_at      : raw.viewed_at,
        };
    }
}
