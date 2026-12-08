import { Injectable } from "@nestjs/common";
import { ContactRelation } from "@prisma/client";
import { InteractionContext, NotificationPreferencesContext, ReminderContext, ReplyContext, UpdateRelationContext } from "src/app/context/relation.context";
import { GamificationFeature } from "src/app/features/shared/gamification.feature";
import { AccountRepo } from "src/app/repo/account_repo";
import { ContactRelationRepo } from "src/app/repo/contact_relation_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { GamificationEventType, REACTIVATION_DAYS, weekKey } from "src/core/domain/gamification/gamification.catalog";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { PrismaService } from "src/prisma.service";

/** Vue d'une relation renvoyée à l'application. */
export interface RelationDtm {
    /** Identifiant UTILISATEUR du contact (celui que l'app connaît via la carte). */
    contact_user_id: string;
    note: string | null;
    context: string | null;
    reminder_at: Date | null;
    /** Motif de la relance programmée. */
    reminder_reason: string | null;
    last_interaction_at: Date | null;
    /** Dernière réponse à « X vous a répondu ? » (oui ou non). */
    reply_checked_at: Date | null;
}

const DAY = 86400000;

/**
 * Entretien des relations : notes, relances programmées, relances envoyées,
 * réponses confirmées et réactivations (gamification §3, §4, §12).
 */
@Injectable()
export class RelationFeature {

    constructor(
        private readonly prisma: PrismaService,
        private readonly relationRepo: ContactRelationRepo,
        private readonly accountRepo: AccountRepo,
        private readonly gamification: GamificationFeature,
    ) {}

    private static toDtm(r: ContactRelation, contactUserId: string): RelationDtm {
        return {
            contact_user_id: contactUserId,
            note: r.note,
            context: r.context,
            reminder_at: r.reminder_at,
            reminder_reason: r.reminder_reason ?? null,
            last_interaction_at: r.last_interaction_at,
            reply_checked_at: r.reply_checked_at ?? null,
        };
    }

    /** Résout le compte du contact et vérifie que l'utilisateur possède bien sa carte. */
    private async resolveContact(owner: AccountDtm, contactUserId: string) {
        const contact = await this.accountRepo.findByUserId(contactUserId);
        if (contact == null || contact.id === owner.id) return null;
        const receivedAt = await this.relationRepo.cardReceivedAt(owner.id, contact.id);
        if (receivedAt == null) return null;
        return { contact, receivedAt };
    }

    private static notFound<T>(): ApiResponse<T> {
        return ApiResponseUtil.error('Contact introuvable', 'Cette carte ne fait pas partie de votre réseau .', 'not_found') as ApiResponse<T>;
    }

    private static firstName(user: { name: string; surname: string }): string {
        return (user.surname ?? '').trim().split(/\s+/)[0] || user.name;
    }

    async list(owner: AccountDtm): Promise<ApiResponse<RelationDtm[]>> {
        try {
            const relations = await this.relationRepo.findAllByOwner(owner.id);
            return ApiResponseUtil.ok(relations.map(r => RelationFeature.toDtm(r, r.contact.user_id)), '', 'Relations listées .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /** Note et contexte de rencontre. */
    async update(owner: AccountDtm, contactUserId: string, context: UpdateRelationContext): Promise<ApiResponse<RelationDtm>> {
        try {
            const resolved = await this.resolveContact(owner, contactUserId);
            if (resolved == null) return RelationFeature.notFound();

            const previous = await this.relationRepo.find(owner.id, resolved.contact.id);
            const clean = (v?: string) => (v === undefined ? undefined : v.trim() || null);
            const saved = await this.relationRepo.upsert(owner.id, resolved.contact.id, {
                note: clean(context.note),
                context: clean(context.context),
            });

            const hadContext = !!(previous?.note || previous?.context);
            if (!hadContext && (saved.note || saved.context)) {
                await this.gamification.track(owner.id, GamificationEventType.NOTE_ADDED, resolved.contact.id, 'relation');
            }
            return ApiResponseUtil.ok(RelationFeature.toDtm(saved, contactUserId), 'Note enregistrée', 'Vous gardez une trace utile de vos rencontres .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /** Programmer (ou annuler) une relance. */
    async setReminder(owner: AccountDtm, contactUserId: string, context: ReminderContext): Promise<ApiResponse<RelationDtm>> {
        try {
            const resolved = await this.resolveContact(owner, contactUserId);
            if (resolved == null) return RelationFeature.notFound();

            const date = context.reminder_at ? new Date(context.reminder_at) : null;
            if (date && date.getTime() < Date.now() - 60000) {
                return ApiResponseUtil.error('Date invalide', 'La date de relance doit être dans le futur .', 'conflict') as ApiResponse<RelationDtm>;
            }
            const reason = date ? (context.reason ?? '').trim().slice(0, 120) || null : null;
            const saved = await this.relationRepo.upsert(owner.id, resolved.contact.id, {
                reminder_at: date,
                reminder_reason: reason,
                reminder_notified: false,
            });
            const name = RelationFeature.firstName(resolved.contact.user);
            return date
                ? ApiResponseUtil.ok(
                    RelationFeature.toDtm(saved, contactUserId),
                    '⏰ Le bon moment approche !',
                    reason
                        ? `Relance de ${name} programmée (${reason}). MAALEEK vous le rappellera.`
                        : `Vous avez prévu de reprendre contact avec ${name}. MAALEEK vous le rappellera.`,
                )
                : ApiResponseUtil.ok(RelationFeature.toDtm(saved, contactUserId), 'Relance annulée', 'La relance a bien été annulée .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /**
     * Relance effectivement envoyée (appel, SMS, e-mail… lancé depuis l'app).
     * Une relation sans interaction depuis REACTIVATION_DAYS est « réactivée ».
     */
    async interaction(owner: AccountDtm, contactUserId: string, context: InteractionContext): Promise<ApiResponse<RelationDtm>> {
        try {
            const resolved = await this.resolveContact(owner, contactUserId);
            if (resolved == null) return RelationFeature.notFound();

            const now = new Date();
            const previous = await this.relationRepo.find(owner.id, resolved.contact.id);
            const lastContact = previous?.last_interaction_at ?? resolved.receivedAt;
            const dormant = now.getTime() - lastContact.getTime() > REACTIVATION_DAYS * DAY;

            // Une relance arrivée (ou presque) à échéance est considérée comme faite.
            const reminderDone = previous?.reminder_at != null && previous.reminder_at.getTime() <= now.getTime() + DAY;

            const saved = await this.relationRepo.upsert(owner.id, resolved.contact.id, {
                last_interaction_at: now,
                ...(reminderDone ? { reminder_at: null, reminder_reason: null, reminder_notified: false } : {}),
            });

            const contactId = resolved.contact.id;
            await this.gamification.track(owner.id, GamificationEventType.REMINDER_SENT, contactId, context.channel, weekKey(now));
            if (dormant) {
                await this.gamification.track(owner.id, GamificationEventType.CONTACT_REACTIVATED, contactId, context.channel, now.toISOString().slice(0, 10));
            }

            return ApiResponseUtil.ok(
                RelationFeature.toDtm(saved, contactUserId),
                dormant ? '🔥 Relation ravivée !' : '💬 Vous avez repris contact',
                dormant
                    ? 'Reprendre contact après un long silence, c\'est ainsi que les relations durent.'
                    : 'C\'est ainsi que les relations avancent.',
            );
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /**
     * « X vous a répondu ? » — posée après une relance envoyée (30 j) ou quand
     * la relance programmée arrive à échéance.
     * - Oui : réponse déclarée (§3), relance terminée.
     * - Non : relance terminée ; l'application propose de la reprogrammer.
     * Dans les deux cas la question disparaît (accueil ET fiche de la carte).
     */
    async confirmReply(owner: AccountDtm, contactUserId: string, context?: ReplyContext): Promise<ApiResponse<RelationDtm>> {
        try {
            const resolved = await this.resolveContact(owner, contactUserId);
            if (resolved == null) return RelationFeature.notFound();

            const replied = context?.replied !== false;
            const now = new Date();
            const relation = await this.relationRepo.find(owner.id, resolved.contact.id);
            const recent = !!relation?.last_interaction_at && now.getTime() - relation.last_interaction_at.getTime() <= 30 * DAY;
            const due = relation?.reminder_at != null && relation.reminder_at.getTime() <= now.getTime() + DAY;
            if (!relation || (!recent && !due)) {
                return ApiResponseUtil.error('Aucune relance récente', "Relancez d'abord ce contact depuis MAALEEK pour pouvoir confirmer sa réponse .", 'conflict') as ApiResponse<RelationDtm>;
            }

            const saved = await this.relationRepo.upsert(owner.id, resolved.contact.id, {
                reply_checked_at: now,
                // La relance échue est terminée (elle quitte l'accueil et la fiche).
                ...(due ? { reminder_at: null, reminder_reason: null, reminder_notified: false } : {}),
            });

            if (replied) {
                await this.gamification.track(owner.id, GamificationEventType.REPLY_CONFIRMED, resolved.contact.id, 'declared', weekKey(now));
                return ApiResponseUtil.ok(RelationFeature.toDtm(saved, contactUserId), '🤝 Relation active', 'Vos efforts font vivre votre réseau !');
            }
            return ApiResponseUtil.ok(RelationFeature.toDtm(saved, contactUserId), "C'est noté", 'Pas encore de réponse : vous pouvez reprogrammer une relance .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    // ── Préférences de notifications ─────────────────────────────────────────

    async preferences(owner: AccountDtm): Promise<ApiResponse<{ weekly_digest: boolean; reminders: boolean; birthdays: boolean }>> {
        const a = await this.prisma.account.findUnique({
            where: { id: owner.id },
            select: { notify_weekly_digest: true, notify_reminders: true, notify_birthdays: true },
        });
        return ApiResponseUtil.ok(
            { weekly_digest: a?.notify_weekly_digest ?? true, reminders: a?.notify_reminders ?? true, birthdays: a?.notify_birthdays ?? true },
            '',
            'Préférences récupérées .',
        );
    }

    async updatePreferences(owner: AccountDtm, context: NotificationPreferencesContext) {
        await this.prisma.account.update({
            where: { id: owner.id },
            data: {
                ...(context.weekly_digest !== undefined ? { notify_weekly_digest: context.weekly_digest } : {}),
                ...(context.reminders !== undefined ? { notify_reminders: context.reminders } : {}),
                ...(context.birthdays !== undefined ? { notify_birthdays: context.birthdays } : {}),
            },
        });
        return this.preferences(owner);
    }
}
