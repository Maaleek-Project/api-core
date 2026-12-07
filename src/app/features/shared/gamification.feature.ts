import { Injectable, Logger } from "@nestjs/common";
import { NotificationType } from "@prisma/client";
import { v4 as uuidv4 } from 'uuid';
import { AccountRepo } from "src/app/repo/account_repo";
import { GamificationRepo } from "src/app/repo/gamification_repo";
import { NotificationRepo } from "src/app/repo/notification_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { AccountModel } from "src/core/domain/models/account.model";
import { FirebaseService } from "src/core/services/firebase.service";
import {
    ACTIVE_WEEK_EVENTS,
    BADGES,
    CONTACT_MILESTONE_TITLES,
    GamificationEventType,
    GamificationStats,
    LEVELS,
    STREAK_MILESTONES,
    WEEKLY_MISSIONS,
    weekKey,
    weekStart,
} from "src/core/domain/gamification/gamification.catalog";

/** Réponse de `GET main/progress` — écran « Mon parcours MAALEEK ». */
export interface ProgressDtm {
    level: { index: number; title: string; current_threshold: number; next_threshold: number | null; progress: number };
    stats: { contacts: number; shares: number; received: number; reminders: number; replies: number; reactivations: number; card_views: number };
    next_goal: { code: string; target: number; remaining: number } | null;
    badges: { code: string; family: string; unlocked: boolean; unlocked_at: Date | null }[];
    missions: { week_start: string; completed: boolean; items: { code: string; target: number; progress: number; done: boolean; bonus: boolean }[] };
    streak: { weeks: number; active_this_week: boolean };
}

@Injectable()
export class GamificationFeature {

    private readonly logger = new Logger(GamificationFeature.name);

    constructor(
        private readonly repo: GamificationRepo,
        private readonly accountRepo: AccountRepo,
        private readonly notificationRepo: NotificationRepo,
        private readonly firebaseService: FirebaseService,
    ) {}

    // ── Enregistrement des événements ────────────────────────────────────────

    /**
     * Enregistre une action utile et déclenche les récompenses éventuelles.
     * Ne lève jamais d'erreur : la gamification ne doit pas faire échouer
     * l'action métier (partage, échange…).
     */
    /**
     * @param period  Suffixe de déduplication (ex : clé de semaine) pour les
     *                actions répétables : une relance compte une fois par
     *                contact ET par semaine.
     */
    async track(accountId: string, type: GamificationEventType, subjectId?: string, source?: string, period?: string): Promise<void> {
        try {
            const base = subjectId ? `${type}:${accountId}:${subjectId}` : `${type}:${accountId}`;
            const dedupeKey = period ? `${base}:${period}` : base;
            const isNew = await this.repo.record({ account_id: accountId, type, subject_id: subjectId, source, dedupe_key: dedupeKey });
            if (!isNew) return; // déjà compté : aucune récompense en double

            const account = await this.accountRepo.findById(accountId);
            if (account == null) return;

            if (ACTIVE_WEEK_EVENTS.includes(type)) {
                await this.checkWeeklyMissions(account);
                await this.checkStreak(account);
            }
            await this.checkBadges(account);
        } catch (e) {
            this.logger.error(`track(${type}) a échoué pour ${accountId}`, e as Error);
        }
    }

    private async checkWeeklyMissions(account: AccountModel): Promise<void> {
        const since = weekStart(new Date());
        for (const mission of WEEKLY_MISSIONS) {
            const progress = await this.repo.countDistinctSubjects(account.id, mission.event, since);
            // Feedback au moment exact où la mission est atteinte.
            if (progress === mission.target) {
                await this.notify(account, `✅ Mission accomplie`, mission.feedback);
            }
        }
        if (await this.allMissionsDone(account.id, since)) {
            const isNew = await this.repo.record({
                account_id: account.id,
                type: GamificationEventType.WEEKLY_GOAL_COMPLETED,
                dedupe_key: `${GamificationEventType.WEEKLY_GOAL_COMPLETED}:${account.id}:${weekKey(new Date())}`,
            });
            if (isNew) await this.notify(account, '🏅 Semaine réussie !', 'Toutes vos missions de la semaine sont terminées. Votre réseau avance !');
        }
    }

    /** Notifie un palier de série quand la semaine courante devient active. */
    private async checkStreak(account: AccountModel): Promise<void> {
        const since = weekStart(new Date());
        const activeThisWeek = (await Promise.all(ACTIVE_WEEK_EVENTS.map(t => this.repo.count(account.id, t, since))))
            .reduce((a, b) => a + b, 0);
        if (activeThisWeek !== 1) return; // seulement à la 1re action utile de la semaine

        const weeks = await this.streakWeeks(account.id);
        const milestone = STREAK_MILESTONES.find(m => m.weeks === weeks);
        if (milestone) await this.notify(account, 'Votre série continue', milestone.message);
    }

    private async checkBadges(account: AccountModel): Promise<void> {
        const stats = await this.stats(account.id);
        const unlocked = new Set((await this.repo.badges(account.id)).map(b => b.code));
        for (const badge of BADGES) {
            if (unlocked.has(badge.code) || !badge.unlockedWhen(stats)) continue;
            if (await this.repo.unlockBadge(account.id, badge.code)) {
                const title = CONTACT_MILESTONE_TITLES[badge.code] ?? `${badge.emoji} Badge « ${badge.title} » débloqué !`;
                await this.notify(account, title, badge.message);
            }
        }
    }

    // ── Calculs ──────────────────────────────────────────────────────────────

    private async stats(accountId: string): Promise<GamificationStats> {
        const [profile, shares, received, contacts, reminders, replies, reactivations, weeklyGoals, streakWeeks] = await Promise.all([
            this.repo.count(accountId, GamificationEventType.PROFILE_CREATED),
            this.repo.countDistinctSubjects(accountId, GamificationEventType.CARD_SHARED),
            this.repo.countDistinctSubjects(accountId, GamificationEventType.CARD_RECEIVED),
            this.repo.countDistinctSubjects(accountId, GamificationEventType.CONTACT_SAVED),
            // Badges « Relation » : contacts DISTINCTS relancés / ayant répondu / réactivés.
            this.repo.countDistinctSubjects(accountId, GamificationEventType.REMINDER_SENT),
            this.repo.countDistinctSubjects(accountId, GamificationEventType.REPLY_CONFIRMED),
            this.repo.countDistinctSubjects(accountId, GamificationEventType.CONTACT_REACTIVATED),
            this.repo.count(accountId, GamificationEventType.WEEKLY_GOAL_COMPLETED),
            this.streakWeeks(accountId),
        ]);
        return { profile: profile > 0, shares, received, contacts, reminders, replies, reactivations, weeklyGoals, streakWeeks };
    }

    private async allMissionsDone(accountId: string, since: Date): Promise<boolean> {
        for (const m of WEEKLY_MISSIONS.filter(x => !x.bonus)) {
            if ((await this.repo.countDistinctSubjects(accountId, m.event, since)) < m.target) return false;
        }
        return true;
    }

    /**
     * Semaines actives consécutives. La semaine en cours ne casse pas la série
     * tant qu'elle n'est pas terminée (aucune culpabilisation, §7).
     */
    private async streakWeeks(accountId: string): Promise<number> {
        const horizon = new Date(weekStart(new Date()).getTime() - 26 * 7 * 86400000);
        const dates = await this.repo.activityDates(accountId, ACTIVE_WEEK_EVENTS, horizon);
        const active = new Set(dates.map(weekKey));

        const cursor = weekStart(new Date());
        if (!active.has(weekKey(cursor))) cursor.setUTCDate(cursor.getUTCDate() - 7);
        let weeks = 0;
        while (active.has(weekKey(cursor))) {
            weeks++;
            cursor.setUTCDate(cursor.getUTCDate() - 7);
        }
        return weeks;
    }

    // ── Écran « Mon parcours » ───────────────────────────────────────────────

    async progress(accountId: string): Promise<ApiResponse<ProgressDtm>> {
        try {
            const [stats, cardViews] = await Promise.all([this.stats(accountId), this.repo.cardViews(accountId)]);
            const since = weekStart(new Date());
            const badges = await this.repo.badges(accountId);
            const unlockedAt = new Map(badges.map(b => [b.code, b.unlocked_at]));

            const current = [...LEVELS].reverse().find(l => stats.contacts >= l.threshold)!;
            const next = LEVELS.find(l => l.threshold > stats.contacts) ?? null;
            const progress = next == null
                ? 1
                : (stats.contacts - current.threshold) / (next.threshold - current.threshold);

            const items = await Promise.all(WEEKLY_MISSIONS.map(async m => {
                const value = Math.min(await this.repo.countDistinctSubjects(accountId, m.event, since), m.target);
                return { code: m.code, target: m.target, progress: value, done: value >= m.target, bonus: m.bonus === true };
            }));

            const activeThisWeek = (await Promise.all(ACTIVE_WEEK_EVENTS.map(t => this.repo.count(accountId, t, since))))
                .some(c => c > 0);

            return ApiResponseUtil.ok<ProgressDtm>({
                level: {
                    index: current.index,
                    title: current.title,
                    current_threshold: current.threshold,
                    next_threshold: next?.threshold ?? null,
                    progress: Math.round(progress * 100) / 100,
                },
                stats: {
                    contacts: stats.contacts,
                    shares: stats.shares,
                    received: stats.received,
                    reminders: stats.reminders,
                    replies: stats.replies,
                    reactivations: stats.reactivations,
                    card_views: cardViews,
                },
                next_goal: next ? { code: 'contacts', target: next.threshold, remaining: next.threshold - stats.contacts } : null,
                badges: BADGES.map(b => ({
                    code: b.code,
                    family: b.family,
                    unlocked: unlockedAt.has(b.code),
                    unlocked_at: unlockedAt.get(b.code) ?? null,
                })),
                missions: { week_start: weekKey(new Date()), completed: items.filter(i => !i.bonus).every(i => i.done), items },
                streak: { weeks: stats.streakWeeks, active_this_week: activeThisWeek },
            }, '', 'Progression récupérée 🎉 .');
        } catch (e) {
            this.logger.error(`progress a échoué pour ${accountId}`, e as Error);
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /** Activité de la semaine en cours (bilan du vendredi). */
    /** Activité d'une semaine (par défaut la semaine en cours ; `weeksAgo` = 1 pour la précédente). */
    async weeklySummary(accountId: string, weeksAgo = 0): Promise<{ connections: number; shares: number; reminders: number }> {
        const current = weekStart(new Date());
        const since = new Date(current.getTime() - weeksAgo * 7 * 86400000);
        const until = weeksAgo > 0 ? new Date(since.getTime() + 7 * 86400000) : undefined;
        const [connections, shares, reminders] = await Promise.all([
            this.repo.countDistinctSubjects(accountId, GamificationEventType.CONTACT_SAVED, since, until),
            this.repo.countDistinctSubjects(accountId, GamificationEventType.CARD_SHARED, since, until),
            this.repo.countDistinctSubjects(accountId, GamificationEventType.REMINDER_SENT, since, until),
        ]);
        return { connections, shares, reminders };
    }

    /** Semaines actives consécutives (bilan du vendredi). */
    async streak(accountId: string): Promise<number> {
        return this.streakWeeks(accountId);
    }

    /** Marqueur d'idempotence (ex : ne pas envoyer deux fois le même bilan). */
    async markOnce(accountId: string, key: string): Promise<boolean> {
        return this.repo.record({ account_id: accountId, type: 'system', dedupe_key: `system:${key}:${accountId}` });
    }

    // ── Notifications ────────────────────────────────────────────────────────

    async notify(account: AccountModel, title: string, message: string, type: NotificationType = NotificationType.ACHIEVEMENT): Promise<void> {
        await this.notificationRepo.save({
            id: uuidv4(),
            account,
            title,
            message,
            type,
        });
        if (account.fcm_token) {
            await this.firebaseService.toPush(account.fcm_token, title, message);
        }
    }
}
