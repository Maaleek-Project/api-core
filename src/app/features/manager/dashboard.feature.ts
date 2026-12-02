import { ReminderRepo } from "src/app/repo/reminder_repo";
import { ShareRepo } from "src/app/repo/share_repo";
import { sharesDuring } from "src/core/domain/insights/insights.util";
import { Injectable } from "@nestjs/common";
import { activeAt, dailySeries, trend } from "src/core/domain/insights/insights.util";
import { CompanyRepo } from "src/app/repo/company_repo";
import { DashboardRepo } from "src/app/repo/dashboard_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";

const DAY = 86400000;

export type ActivityType = 'employee_joined' | 'employee_left' | 'ad_created' | 'ad_deleted';

/** Tableau de bord de l'espace entreprise. */
@Injectable()
export class DashboardFeature {

    constructor(
        private readonly reminderRepo: ReminderRepo,
        private readonly shareRepo: ShareRepo,
        private readonly companyRepo: CompanyRepo,
        private readonly repo: DashboardRepo,
    ) {}

    private async company(accountDtm: AccountDtm) {
        return this.companyRepo.findByAccount(accountDtm.id);
    }

    private static notFound<T>(): ApiResponse<T> {
        return ApiResponseUtil.error('', 'Company not found .', 'not_found') as ApiResponse<T>;
    }

    private static internal<T>(): ApiResponse<T> {
        return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error') as ApiResponse<T>;
    }

    async kpis(accountDtm: AccountDtm) {
        try {
            const company = await this.company(accountDtm);
            if (company == null) return DashboardFeature.notFound();

            const now = new Date();
            const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
            const [workers, ads, viewsByAd, recentViews] = await Promise.all([
                this.repo.workers(company.id),
                this.repo.advertisings(company.id),
                this.repo.viewsByAdvertising(company.id),
                this.repo.viewDates(company.id, new Date(now.getTime() - 60 * DAY)),
            ]);

            const active = workers.filter(w => w.state === 'in_office').length;
            const activeMonthAgo = workers.filter(w => activeAt(w, new Date(now.getTime() - 30 * DAY))).length;

            const visibleAds = ads.filter(a => !a.is_deleted);
            const liveAds = visibleAds.filter(a => a.is_active && a.expires_at != null && a.expires_at > now);

            const totalViews = [...viewsByAd.values()].reduce((s, n) => s + n, 0);
            const cut = now.getTime() - 30 * DAY;
            const viewsLast30 = recentViews.filter(d => d.getTime() >= cut).length;
            const viewsPrev30 = recentViews.length - viewsLast30;

            // Relances des employés pendant leur présence : 30 derniers jours vs les 30 précédents.
            const accountIds = workers.map(w => w.account_id);
            const [reminderDates, shareDates] = await Promise.all([
                this.reminderRepo.datesByAccounts(accountIds),
                this.shareRepo.datesBySenders(accountIds),
            ]);
            const during = workers.flatMap(w => (reminderDates.get(w.account_id) ?? []).filter(d => sharesDuring([d], w) === 1));
            const totalShares = workers.reduce((sum, w) => sum + sharesDuring(shareDates.get(w.account_id) ?? [], w), 0);
            const remindersLast30 = during.filter(d => d.getTime() >= cut).length;
            const remindersPrev30 = during.filter(d => d.getTime() < cut && d.getTime() >= cut - 30 * DAY).length;

            const top = visibleAds
                .map(a => ({ title: a.title, views: viewsByAd.get(a.id) ?? 0 }))
                .sort((a, b) => b.views - a.views)[0];

            return ApiResponseUtil.ok({
                total_employees: workers.length,
                active_employees: active,
                former_employees: workers.length - active,
                total_ads: visibleAds.length,
                active_ads: liveAds.length,
                total_ad_views: totalViews,
                new_employees_this_month: workers.filter(w => w.created_at >= monthStart).length,
                top_ad: top && top.views > 0 ? top : null,
                total_reminders: during.length,
                total_shares: totalShares,
                reminders_last_30_days: remindersLast30,
                trends: {
                    // Employés actifs aujourd'hui vs il y a 30 jours.
                    active_employees: trend(active, activeMonthAgo),
                    // Vues des 30 derniers jours vs les 30 précédents.
                    ad_views: trend(viewsLast30, viewsPrev30),
                    // Relances des 30 derniers jours vs les 30 précédents.
                    reminders: trend(remindersLast30, remindersPrev30),
                },
            }, '', 'Indicateurs récupérés .');
        } catch (e) {
            return DashboardFeature.internal();
        }
    }

    /** Effectif en poste à la fin de chacun des 12 derniers mois. */
    async employeeGrowth(accountDtm: AccountDtm) {
        try {
            const company = await this.company(accountDtm);
            if (company == null) return DashboardFeature.notFound();
            const workers = await this.repo.workers(company.id);

            const now = new Date();
            const series = Array.from({ length: 12 }, (_, i) => {
                const offset = 11 - i;
                const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
                // Fin du mois (ou maintenant pour le mois en cours).
                const monthEnd = offset === 0
                    ? now
                    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset + 1, 1) - 1);
                return {
                    date: monthStart.toISOString().slice(0, 10),
                    count: workers.filter(w => activeAt(w, monthEnd)).length,
                };
            });
            return ApiResponseUtil.ok(series, '', 'Croissance récupérée .');
        } catch (e) {
            return DashboardFeature.internal();
        }
    }

    /** Vues quotidiennes de toutes les publicités sur les 30 derniers jours. */
    async adViews(accountDtm: AccountDtm, days = 30) {
        try {
            const company = await this.company(accountDtm);
            if (company == null) return DashboardFeature.notFound();
            const since = new Date();
            since.setUTCHours(0, 0, 0, 0);
            since.setUTCDate(since.getUTCDate() - (days - 1));
            const dates = await this.repo.viewDates(company.id, since);
            return ApiResponseUtil.ok(dailySeries(dates, since, days), '', 'Vues récupérées .');
        } catch (e) {
            return DashboardFeature.internal();
        }
    }

    /** Activité récente : arrivées, départs, publicités créées ou supprimées. */
    async activity(accountDtm: AccountDtm, limit = 8) {
        try {
            const company = await this.company(accountDtm);
            if (company == null) return DashboardFeature.notFound();
            const [workers, ads] = await Promise.all([this.repo.workers(company.id), this.repo.advertisings(company.id)]);

            const fullName = (w: (typeof workers)[number]) =>
                [w.account.user.civility, w.account.user.name, w.account.user.surname].filter(Boolean).join(' ');

            const events: { type: ActivityType; label: string; date: Date }[] = [
                ...workers.map(w => ({ type: 'employee_joined' as const, label: `Nouvel employé : ${fullName(w)}`, date: w.created_at })),
                ...workers
                    .filter(w => w.state === 'out_of_service')
                    .map(w => ({ type: 'employee_left' as const, label: `Employé retiré : ${fullName(w)}`, date: w.updated_at })),
                ...ads.map(a => ({ type: 'ad_created' as const, label: `Publicité créée : « ${a.title} »`, date: a.created_at })),
                ...ads
                    .filter(a => a.is_deleted)
                    .map(a => ({ type: 'ad_deleted' as const, label: `Publicité supprimée : « ${a.title} »`, date: a.updated_at })),
            ];

            events.sort((a, b) => b.date.getTime() - a.date.getTime());
            return ApiResponseUtil.ok(events.slice(0, limit), '', 'Activité récupérée .');
        } catch (e) {
            return DashboardFeature.internal();
        }
    }
}
