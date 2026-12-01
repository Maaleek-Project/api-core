import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { ExchangeRequestStatus } from "@prisma/client";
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

                const name = RelationshipJobs.firstName(r.contact.user);
                const since = r.last_interaction_at ?? r.created_at;
                const days = Math.floor((now.getTime() - since.getTime()) / DAY);
                await this.gamification.notify(
                    owner,
                    '👋 Ne laissez pas le lien s\'effacer !',
                    days >= 2
                        ? `Cela fait ${days} jours depuis votre dernier contact avec ${name}. C'est peut-être le moment de lui écrire.`
                        : `C'est le moment de reprendre contact avec ${name}.`,
                );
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

                const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
                await this.gamification.notify(
                    account,
                    '📊 Votre bilan relationnel',
                    `Cette semaine : ${plural(s.connections, 'nouvelle connexion', 'nouvelles connexions')}, `
                    + `${plural(s.shares, 'carte partagée', 'cartes partagées')} et `
                    + `${plural(s.reminders, 'relance effectuée', 'relances effectuées')}. Votre réseau avance !`,
                );
                sent++;
            }
            this.logger.log(`Bilan hebdomadaire envoyé à ${sent} compte(s).`);
        } catch (e) {
            this.logger.error('weeklyDigest a échoué', e as Error);
        }
    }
}
