import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { ExchangeRequestStatus, NotificationType } from "@prisma/client";
import { fullName, reminderNotification, weeklyDigestNotification } from "src/core/domain/relations/relation_messages";
import { GamificationFeature } from "src/app/features/shared/gamification.feature";
import { AccountRepo } from "src/app/repo/account_repo";
import { ContactRelationRepo } from "src/app/repo/contact_relation_repo";
import { ACTIVE_WEEK_EVENTS, weekKey, weekStart } from "src/core/domain/gamification/gamification.catalog";
import { JobLockService } from "src/core/services/job_lock.service";
import { PrismaService } from "src/prisma.service";

const TZ = 'Africa/Abidjan';
const DAY = 86400000;

/**
 * Notifications planifiées qui créent l'habitude (ROMA §4) :
 * relances arrivées à échéance, anniversaires, bilan du vendredi.
 *
 * Règles :
 * - uniquement fondées sur l'activité réelle (jamais de faux rappel) ;
 * - respect des préférences de l'utilisateur ;
 * - idempotentes (aucun doublon, même avec plusieurs instances) ;
 * - exécutées sur UN SEUL réplica Kubernetes (verrou PostgreSQL, JobLockService).
 */
@Injectable()
export class RelationshipJobs {

    private readonly logger = new Logger(RelationshipJobs.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly relationRepo: ContactRelationRepo,
        private readonly accountRepo: AccountRepo,
        private readonly gamification: GamificationFeature,
        private readonly jobLock: JobLockService,
    ) {}

    private static firstName(user?: { name: string; surname: string } | null): string {
        if (!user) return 'votre contact';
        return (user.surname ?? '').trim().split(/\s+/)[0] || user.name;
    }

    /** Relances programmées arrivées à échéance — tous les jours à 9 h. */
    @Cron('0 9 * * *', { name: 'due-reminders', timeZone: TZ })
    async dueReminders(): Promise<void> {
        await this.jobLock.runExclusive('maaleek:due-reminders', () => this.runDueReminders());
    }

    private async runDueReminders(): Promise<void> {
        try {
            const now = new Date();
            const due = await this.relationRepo.claimDueReminders(now);
            for (const r of due) {
                if (!r.owner.notify_reminders) continue;
                const owner = await this.accountRepo.findById(r.owner.id);
                if (owner == null) continue;

                const since = r.last_interaction_at ?? r.created_at;
                // Qui, et pourquoi : la notification se suffit à elle-même.
                const { title, message } = reminderNotification({
                    contact: fullName(r.contact.user),
                    reason: r.reminder_reason,
                    context: r.context,
                    note: r.note,
                    daysSinceLastContact: Math.floor((now.getTime() - since.getTime()) / DAY),
                });
                await this.gamification.notify(owner, title, message, NotificationType.REMINDER);
            }
            if (due.length) this.logger.log(`${due.length} relance(s) notifiée(s).`);
        } catch (e) {
            this.logger.error('dueReminders a échoué', e as Error);
        }
    }

    /** Anniversaires des contacts — tous les jours à 8 h. */
    @Cron('0 8 * * *', { name: 'birthdays', timeZone: TZ })
    async birthdays(): Promise<void> {
        await this.jobLock.runExclusive('maaleek:birthdays', () => this.runBirthdays());
    }

    private async runBirthdays(): Promise<void> {
        try {
            const today = new Date();
            const year = today.getUTCFullYear();
            const celebrants = await this.prisma.$queryRaw<{ id: string; name: string; surname: string }[]>`
                SELECT id, name, surname FROM users
                WHERE birthdate IS NOT NULL
                  AND EXTRACT(MONTH FROM birthdate) = ${today.getUTCMonth() + 1}
                  AND EXTRACT(DAY FROM birthdate) = ${today.getUTCDate()}`;

            for (const user of celebrants) {
                const account = await this.accountRepo.findByUserId(user.id);
                if (account == null) continue;

                // Seules les personnes qui possèdent sa carte sont prévenues.
                const holders = await this.prisma.exchangeRequest.findMany({
                    where: { sender_id: account.id, status: ExchangeRequestStatus.ACCEPTED, recipient: { notify_birthdays: true } },
                    select: { recipient_id: true },
                    distinct: ['recipient_id'],
                });
                const name = RelationshipJobs.firstName(user);
                for (const h of holders) {
                    if (!(await this.gamification.markOnce(h.recipient_id, `birthday:${year}:${account.id}`))) continue;
                    const holder = await this.accountRepo.findById(h.recipient_id);
                    if (holder == null) continue;
                    await this.gamification.notify(
                        holder,
                        '🎂 Une occasion de faire plaisir !',
                        `C'est l'anniversaire de ${name}. Un petit message peut entretenir une belle relation.`,
                    );
                }
            }
        } catch (e) {
            this.logger.error('birthdays a échoué', e as Error);
        }
    }

    /** Bilan relationnel — le vendredi à 17 h. */
    @Cron('0 17 * * 5', { name: 'weekly-digest', timeZone: TZ })
    async weeklyDigest(): Promise<void> {
        await this.jobLock.runExclusive('maaleek:weekly-digest', () => this.runWeeklyDigest());
    }

    private async runWeeklyDigest(): Promise<void> {
        try {
            const since = weekStart(new Date());
            const week = weekKey(new Date());
            // Uniquement les comptes ayant eu une activité réelle cette semaine.
            const active = await this.prisma.gamificationEvent.findMany({
                where: {
                    created_at: { gte: since },
                    type: { in: ACTIVE_WEEK_EVENTS },
                    account: { notify_weekly_digest: true },
                },
                select: { account_id: true },
                distinct: ['account_id'],
            });

            let sent = 0;
            for (const { account_id } of active) {
                const s = await this.gamification.weeklySummary(account_id);
                if (s.connections + s.shares + s.reminders === 0) continue;
                if (!(await this.gamification.markOnce(account_id, `digest:${week}`))) continue;
                const account = await this.accountRepo.findById(account_id);
                if (account == null) continue;

                const now = new Date();
                const [previous, streakWeeks, upcoming] = await Promise.all([
                    this.gamification.weeklySummary(account_id, 1),
                    this.gamification.streak(account_id),
                    this.relationRepo.upcomingReminders(account_id, now, new Date(now.getTime() + 7 * DAY)),
                ]);
                const { title, message } = weeklyDigestNotification({
                    week: s,
                    previous,
                    streakWeeks,
                    upcoming: upcoming.map(u => ({ contact: fullName(u.contact.user), reason: u.reminder_reason })),
                });
                await this.gamification.notify(account, title, message, NotificationType.DIGEST);
                sent++;
            }
            this.logger.log(`Bilan hebdomadaire envoyé à ${sent} compte(s).`);
        } catch (e) {
            this.logger.error('weeklyDigest a échoué', e as Error);
        }
    }
}
