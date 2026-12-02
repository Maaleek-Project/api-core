import { Injectable } from "@nestjs/common";
import { ShareRepo } from "src/app/repo/share_repo";
import { ReminderRepo } from "src/app/repo/reminder_repo";
import { AdvertisingViewRepo } from "src/app/repo/advertising_view_repo";
import { ApiResponseUtil } from "src/app/utils/api-response.util";
import { chartWindow, ChartFilter } from "src/core/domain/insights/chart_window";
import { dailySeries, trend } from "src/core/domain/insights/insights.util";
import { PrismaService } from "src/prisma.service";

const DAY = 86400000;

/**
 * Tableau de bord de la console d'administration.
 * Les indicateurs financiers (solde, abonnements) ne sont pas branchés : paiements non implémentés.
 */
@Injectable()
export class AdminDashboardFeature {

    constructor(
        private readonly prisma: PrismaService,
        private readonly shareRepo: ShareRepo,
        private readonly advertisingViewRepo: AdvertisingViewRepo,
        private readonly reminderRepo: ReminderRepo,
    ) {}

    /** Totaux + variation des créations sur 30 jours glissants vs les 30 précédents. */
    async stats() {
        try {
            const now = new Date();
            const last30 = new Date(now.getTime() - 30 * DAY);
            const prev30 = new Date(now.getTime() - 60 * DAY);
            const customers = { entity: { code: 'Customer' } };
            const period = (from: Date, to: Date) => ({ created_at: { gte: from, lt: to } });

            const last7 = new Date(now.getTime() - 7 * DAY);
            const liveAds = { is_deleted: false, is_active: true, moderation: 'approved', expires_at: { gt: now } };
            const ads = { is_deleted: false };

            const [users, usersNew, usersPrev, companies, companiesNew, companiesPrev, shares, sharesNew, sharesPrev,
                   activeAds, adsNew, adsPrev, users7, companies7, ads7, pendingAds,
                   reminders, remindersNew, remindersPrev] =
                await Promise.all([
                    this.prisma.account.count({ where: customers }),
                    this.prisma.account.count({ where: { ...customers, ...period(last30, now) } }),
                    this.prisma.account.count({ where: { ...customers, ...period(prev30, last30) } }),
                    this.prisma.company.count(),
                    this.prisma.company.count({ where: period(last30, now) }),
                    this.prisma.company.count({ where: period(prev30, last30) }),
                    this.shareRepo.count(),
                    this.shareRepo.count(last30, now),
                    this.shareRepo.count(prev30, last30),
                    this.prisma.advertising.count({ where: liveAds }),
                    this.prisma.advertising.count({ where: { ...ads, ...period(last30, now) } }),
                    this.prisma.advertising.count({ where: { ...ads, ...period(prev30, last30) } }),
                    this.prisma.account.count({ where: { ...customers, ...period(last7, now) } }),
                    this.prisma.company.count({ where: period(last7, now) }),
                    this.prisma.advertising.count({ where: { ...ads, ...period(last7, now) } }),
                    this.prisma.advertising.count({ where: { is_deleted: false, moderation: 'pending' } }),
                    this.reminderRepo.count(),
                    this.reminderRepo.count(last30, now),
                    this.reminderRepo.count(prev30, last30),
                ]);

            const kpi = (value: number, current: number, previous: number) =>
                ({ value, last_30_days: current, trend_percent: trend(current, previous) });

            return ApiResponseUtil.ok({
                users: kpi(users, usersNew, usersPrev),
                companies: kpi(companies, companiesNew, companiesPrev),
                card_shares: kpi(shares, sharesNew, sharesPrev),
                // Stories en cours de diffusion ; la variation porte sur les publications.
                active_ads: kpi(activeAds, adsNew, adsPrev),
                // Prises de contact lancées depuis l'app (appel, SMS, e-mail…).
                reminders: kpi(reminders, remindersNew, remindersPrev),
                last_7_days: { users: users7, companies: companies7, ads: ads7 },
                pending_ads: pendingAds,
            }, '', 'Indicateurs 🎉 .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de charger les indicateurs .', 'internal_error');
        }
    }

    /** Partages de cartes par jour sur la fenêtre demandée. */
    async sharesChart(filter: ChartFilter, from?: string, to?: string) {
        const window = chartWindow(filter, new Date(), from, to);
        if (window == null) {
            return ApiResponseUtil.error('Période invalide', 'Choisissez une date de début et de fin valides (366 jours maximum) .', 'bad_request');
        }
        try {
            const dates = await this.shareRepo.datesBetween(window.since, window.until);
            return ApiResponseUtil.ok(dailySeries(dates, window.since, window.days), '', 'Partages par jour 🎉 .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de charger les partages .', 'internal_error');
        }
    }

    /** Utilisateurs inscrits sur les `days` derniers jours (100 au plus, plus récents d'abord). */
    async newUsers(days = 7) {
        try {
            const since = new Date(Date.now() - Math.min(Math.max(days, 1), 90) * DAY);
            const accounts = await this.prisma.account.findMany({
                where: { entity: { code: 'Customer' }, created_at: { gte: since } },
                orderBy: { created_at: 'desc' },
                take: 100,
                include: { user: true, country: true },
            });
            return ApiResponseUtil.ok(accounts.map(a => ({
                id: a.id,
                civility: a.user.civility,
                name: a.user.name,
                surname: a.user.surname,
                email: a.user.email ?? '',
                number: `+${a.country.code} ${a.user.number}`,
                country: a.country.alias,
                registered_in_app: a.register_in_app,
                locked: a.locked,
                created_at: a.created_at,
            })), '', 'Nouveaux utilisateurs 🎉 .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de charger les nouveaux utilisateurs .', 'internal_error');
        }
    }

    /** Dernières publicités publiées, toutes entreprises confondues. */
    async latestAds(limit = 6) {
        try {
            const ads = await this.prisma.advertising.findMany({
                where: { is_deleted: false },
                orderBy: { created_at: 'desc' },
                take: limit,
                include: { company: { select: { id: true, name: true, logo: true } } },
            });
            const stats = await this.advertisingViewRepo.statsByAdvertisings(ads.map(a => a.id));
            return ApiResponseUtil.ok(ads.map(a => ({
                id: a.id,
                title: a.title,
                description: a.description,
                type: a.type,
                link: a.link ?? '',
                is_active: a.is_active,
                moderation: a.moderation,
                company: a.company,
                views: stats.get(a.id)?.views ?? 0,
                unique_views: stats.get(a.id)?.unique ?? 0,
                created_at: a.created_at,
                expires_at: a.expires_at,
            })), '', 'Dernières publicités 🎉 .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de charger les publicités .', 'internal_error');
        }
    }
}
