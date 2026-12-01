/**
 * Rattrapage de la gamification à partir de l'historique existant.
 *
 * - Crée les événements à partir des échanges ACCEPTED (date d'origine conservée).
 * - Crée « profile_created » pour les cartes déjà configurées (job + email).
 * - Attribue les badges correspondants, SANS notification ni push.
 *
 * Idempotent : peut être relancé sans risque (clés de déduplication).
 * Usage : npm run gamification:backfill
 */
import { ExchangeRequestStatus, PrismaClient } from '@prisma/client';
import { BADGES, GamificationEventType, GamificationStats } from '../../src/core/domain/gamification/gamification.catalog';

const prisma = new PrismaClient();

type EventRow = { account_id: string; type: string; subject_id: string | null; source: string; dedupe_key: string; created_at: Date };

function event(account_id: string, type: GamificationEventType, subject_id: string | null, created_at: Date): EventRow {
    const dedupe_key = subject_id ? `${type}:${account_id}:${subject_id}` : `${type}:${account_id}`;
    return { account_id, type, subject_id, source: 'backfill', dedupe_key, created_at };
}

async function main() {
    const events: EventRow[] = [];

    // 1. Échanges acceptés : partage pour le titulaire, réception + contact pour le destinataire.
    const exchanges = await prisma.exchangeRequest.findMany({
        where: { status: ExchangeRequestStatus.ACCEPTED },
        select: { sender_id: true, recipient_id: true, updated_at: true },
    });
    for (const x of exchanges) {
        events.push(event(x.sender_id, GamificationEventType.CARD_SHARED, x.recipient_id, x.updated_at));
        events.push(event(x.recipient_id, GamificationEventType.CARD_RECEIVED, x.sender_id, x.updated_at));
        events.push(event(x.recipient_id, GamificationEventType.CONTACT_SAVED, x.sender_id, x.updated_at));
    }

    // 2. Cartes déjà configurées → badge « Identité ».
    const accounts = await prisma.account.findMany({
        where: { user: { businessCard: { some: { job: { not: null }, email: { not: null } } } } },
        select: { id: true, user: { select: { businessCard: { select: { updated_at: true }, take: 1 } } } },
    });
    for (const a of accounts) {
        events.push(event(a.id, GamificationEventType.PROFILE_CREATED, null, a.user.businessCard[0]?.updated_at ?? new Date()));
    }

    const created = await prisma.gamificationEvent.createMany({ data: events, skipDuplicates: true });
    console.log(`✔ ${created.count} événement(s) créé(s) sur ${events.length} (doublons ignorés).`);

    // 3. Badges (silencieux).
    const accountIds = [...new Set(events.map(e => e.account_id))];
    let badgeCount = 0;
    for (const account_id of accountIds) {
        const distinct = async (type: string) =>
            (await prisma.gamificationEvent.findMany({
                where: { account_id, type, subject_id: { not: null } },
                select: { subject_id: true },
                distinct: ['subject_id'],
            })).length;

        const stats: GamificationStats = {
            profile: (await prisma.gamificationEvent.count({ where: { account_id, type: GamificationEventType.PROFILE_CREATED } })) > 0,
            shares: await distinct(GamificationEventType.CARD_SHARED),
            received: await distinct(GamificationEventType.CARD_RECEIVED),
            contacts: await distinct(GamificationEventType.CONTACT_SAVED),
            reminders: 0,
            replies: 0,
            reactivations: 0,
            // Les récompenses hebdomadaires et de série ne sont pas rétroactives.
            weeklyGoals: 0,
            streakWeeks: 0,
        };

        const codes = BADGES.filter(b => b.unlockedWhen(stats)).map(b => ({ account_id, code: b.code }));
        if (codes.length) {
            const res = await prisma.accountBadge.createMany({ data: codes, skipDuplicates: true });
            badgeCount += res.count;
        }
    }
    console.log(`✔ ${badgeCount} badge(s) attribué(s) à ${accountIds.length} compte(s).`);
}

main()
    .catch(e => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
