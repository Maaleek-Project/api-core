import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "src/prisma.service";

const DAY = 86400000;

/** Comptes utilisateurs de l'application (hors entreprises et administrateurs). */
const CUSTOMERS = Prisma.sql`
    SELECT a.id, a.user_id, a.created_at
    FROM accounts a JOIN entities e ON e.id = a.entity_id
    WHERE e.code = 'Customer'`;

/** Carte « créée » = configurée : 1er événement profile_created, sinon fonction renseignée. */
const CONFIGURED_CARDS = Prisma.sql`
    SELECT c.id AS account_id, COALESCE(ev.first_at, bc.updated_at) AS at, o.price
    FROM business_cards bc
    JOIN (${CUSTOMERS}) c ON c.user_id = bc.user_id
    JOIN offers o ON o.id = bc.offer_id
    LEFT JOIN (
        SELECT account_id, MIN(created_at) AS first_at
        FROM gamification_events WHERE type = 'profile_created' GROUP BY account_id
    ) ev ON ev.account_id = c.id
    WHERE ev.first_at IS NOT NULL OR COALESCE(TRIM(bc.job), '') <> ''`;

export interface GrowthCounts {
    total_users: number;
    new_users_30: number;
    new_users_prev30: number;
    configured_cards: number;
    new_cards_30: number;
    new_cards_prev30: number;
    users_with_contact: number;
    reminders_among_contacts_30: number;
    sharers_30: number;
    invited_30: number;
    retention_cohort: number;
    retention_retained: number;
    explorer_badges: number;
    first_share_users: number;
    receivers: number;
    received_total: number;
    cards_total: number;
    premium_cards: number;
}

/** Statistiques de croissance de la plateforme (requêtes agrégées côté base). */
@Injectable()
export class GrowthRepo {

    constructor(private readonly prisma: PrismaService) {}

    async accountDates(since: Date, until: Date): Promise<Date[]> {
        const rows = await this.prisma.$queryRaw<{ at: Date }[]>`
            SELECT created_at AS at FROM (${CUSTOMERS}) c WHERE created_at >= ${since} AND created_at < ${until}`;
        return rows.map(r => r.at);
    }

    async cardDates(since: Date, until: Date): Promise<Date[]> {
        const rows = await this.prisma.$queryRaw<{ at: Date }[]>`
            SELECT at FROM (${CONFIGURED_CARDS}) k WHERE at >= ${since} AND at < ${until}`;
        return rows.map(r => r.at);
    }

    /** Abonnements aux entreprises (toujours actifs). */
    async followDates(since: Date, until: Date): Promise<Date[]> {
        const rows = await this.prisma.$queryRaw<{ at: Date }[]>`
            SELECT created_at AS at FROM companies_subscribers
            WHERE is_subscribed = true AND created_at >= ${since} AND created_at < ${until}`;
        return rows.map(r => r.at);
    }

    async counts(now: Date): Promise<GrowthCounts> {
        const last30 = new Date(now.getTime() - 30 * DAY);
        const prev30 = new Date(now.getTime() - 60 * DAY);
        const cohortFrom = new Date(now.getTime() - 37 * DAY);
        const cohortTo = new Date(now.getTime() - 8 * DAY);
        const accepted = Prisma.sql`SELECT * FROM exchanges_requests WHERE status = 'ACCEPTED'`;

        const [row] = await this.prisma.$queryRaw<Record<keyof GrowthCounts, bigint | number>[]>`
            WITH customers AS (${CUSTOMERS}),
                 accepted AS (${accepted}),
                 cards AS (${CONFIGURED_CARDS})
            SELECT
                (SELECT COUNT(*) FROM customers) AS total_users,
                (SELECT COUNT(*) FROM customers WHERE created_at >= ${last30}) AS new_users_30,
                (SELECT COUNT(*) FROM customers WHERE created_at >= ${prev30} AND created_at < ${last30}) AS new_users_prev30,
                (SELECT COUNT(*) FROM cards) AS configured_cards,
                (SELECT COUNT(*) FROM cards WHERE at >= ${last30}) AS new_cards_30,
                (SELECT COUNT(*) FROM cards WHERE at >= ${prev30} AND at < ${last30}) AS new_cards_prev30,
                (SELECT COUNT(DISTINCT x.recipient_id) FROM accepted x JOIN customers c ON c.id = x.recipient_id) AS users_with_contact,
                (SELECT COUNT(DISTINCT g.account_id) FROM gamification_events g
                    WHERE g.type = 'reminder_sent' AND g.created_at >= ${last30}
                      AND EXISTS (SELECT 1 FROM accepted x WHERE x.recipient_id = g.account_id)) AS reminders_among_contacts_30,
                (SELECT COUNT(DISTINCT x.sender_id) FROM accepted x WHERE x.created_at >= ${last30}) AS sharers_30,
                (SELECT COUNT(*) FROM customers c
                    WHERE c.created_at >= ${last30}
                      AND EXISTS (
                        SELECT 1 FROM accepted x
                        JOIN accounts other ON other.id = CASE WHEN x.sender_id = c.id THEN x.recipient_id ELSE x.sender_id END
                        WHERE (x.sender_id = c.id OR x.recipient_id = c.id)
                          AND x.created_at < c.created_at + INTERVAL '7 days'
                          AND other.created_at < c.created_at)) AS invited_30,
                (SELECT COUNT(*) FROM customers WHERE created_at >= ${cohortFrom} AND created_at < ${cohortTo}) AS retention_cohort,
                (SELECT COUNT(*) FROM customers c
                    WHERE c.created_at >= ${cohortFrom} AND c.created_at < ${cohortTo}
                      AND (EXISTS (SELECT 1 FROM gamification_events g WHERE g.account_id = c.id
                                     AND g.created_at >= c.created_at + INTERVAL '7 days'
                                     AND g.created_at <  c.created_at + INTERVAL '14 days')
                        OR EXISTS (SELECT 1 FROM exchanges_requests x WHERE (x.sender_id = c.id OR x.recipient_id = c.id)
                                     AND x.created_at >= c.created_at + INTERVAL '7 days'
                                     AND x.created_at <  c.created_at + INTERVAL '14 days'))) AS retention_retained,
                (SELECT COUNT(DISTINCT b.account_id) FROM account_badges b JOIN customers c ON c.id = b.account_id
                    WHERE b.code = 'explorer') AS explorer_badges,
                (SELECT COUNT(DISTINCT x.sender_id) FROM accepted x JOIN customers c ON c.id = x.sender_id) AS first_share_users,
                (SELECT COUNT(DISTINCT x.recipient_id) FROM accepted x JOIN customers c ON c.id = x.recipient_id) AS receivers,
                (SELECT COUNT(*) FROM accepted x JOIN customers c ON c.id = x.recipient_id) AS received_total,
                (SELECT COUNT(*) FROM business_cards bc JOIN customers c ON c.user_id = bc.user_id) AS cards_total,
                (SELECT COUNT(*) FROM business_cards bc JOIN customers c ON c.user_id = bc.user_id
                    JOIN offers o ON o.id = bc.offer_id WHERE o.price > 0) AS premium_cards`;

        return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)])) as unknown as GrowthCounts;
    }

    /** Cartes rattachées à chaque entreprise (collaborateurs en poste). */
    async cardsByCompany(): Promise<{ id: string; name: string; logo: string | null; cards: number; employees: number }[]> {
        const rows = await this.prisma.$queryRaw<{ id: string; name: string; logo: string | null; cards: bigint; employees: bigint }[]>`
            SELECT co.id, co.name, co.logo,
                   (SELECT COUNT(*) FROM business_cards bc WHERE bc.company_id = co.id) AS cards,
                   (SELECT COUNT(*) FROM workers w WHERE w.company_id = co.id AND w.state = 'in_office') AS employees
            FROM companies co
            ORDER BY cards DESC, co.name ASC`;
        return rows.map(r => ({ ...r, cards: Number(r.cards), employees: Number(r.employees) }));
    }
}
