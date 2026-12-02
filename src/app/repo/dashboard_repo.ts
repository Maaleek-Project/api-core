import { Injectable } from "@nestjs/common";
import { PrismaService } from "src/prisma.service";

/** Lectures brutes pour le tableau de bord d'une entreprise (calculs dans la feature). */
@Injectable()
export class DashboardRepo {

    constructor(private readonly prisma: PrismaService) {}

    /** Employés de l'entreprise (toutes périodes) avec leurs dates d'entrée / sortie. */
    workers(company_id: string) {
        return this.prisma.worker.findMany({
            where: { company_id },
            select: {
                id: true,
                account_id: true,
                state: true,
                created_at: true,
                updated_at: true,
                account: { select: { user: { select: { civility: true, name: true, surname: true } } } },
            },
        });
    }

    /** Publicités de l'entreprise. */
    advertisings(company_id: string) {
        return this.prisma.advertising.findMany({
            where: { company_id },
            select: { id: true, title: true, is_active: true, is_deleted: true, expires_at: true, created_at: true, updated_at: true },
        });
    }

    /** Dates des vues des publicités de l'entreprise depuis `since`. */
    async viewDates(company_id: string, since: Date): Promise<Date[]> {
        const rows = await this.prisma.advertisingView.findMany({
            where: { viewed_at: { gte: since }, advertising: { company_id } },
            select: { viewed_at: true },
        });
        return rows.map(r => r.viewed_at);
    }

    /** Nombre total de vues par publicité de l'entreprise. */
    async viewsByAdvertising(company_id: string): Promise<Map<string, number>> {
        const rows = await this.prisma.advertisingView.groupBy({
            by: ['advertising_id'],
            where: { advertising: { company_id } },
            _count: { _all: true },
        });
        return new Map(rows.map(r => [r.advertising_id, r._count._all]));
    }
}
