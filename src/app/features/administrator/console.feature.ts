import { Injectable, Logger } from "@nestjs/common";
import { NotificationType } from "@prisma/client";
import { v4 as uuidv4 } from 'uuid';
import { NotificationRepo } from "src/app/repo/notification_repo";
import { ApiResponseUtil } from "src/app/utils/api-response.util";
import { storyExpiry } from "src/core/domain/advertising/advertising.policy";
import { isRealFcmToken } from "src/core/domain/network/company_move";
import { personalize, Recipient } from "src/core/domain/notifications/personalize";
import { AccountModel } from "src/core/domain/models/account.model";
import { FirebaseService } from "src/core/services/firebase.service";
import { PlatformSettingsPatch, PlatformSettingsService } from "src/core/services/platform_settings.service";
import { SmsService, brandSms, smsSegments, toWassoyaNumber } from "src/core/services/sms.service";
import { PrismaService } from "src/prisma.service";

export type BroadcastAudience = 'all' | 'managers' | 'country' | 'employees' | 'targets';

export interface BroadcastInput {
    title: string;
    message: string;
    audience: BroadcastAudience;
    country_id?: string;
    /** audience « targets » : utilisateurs choisis un à un. */
    account_ids?: string[];
    /** audience « targets » : entreprises choisies (gérant + employés, ou gérant seul). */
    company_ids?: string[];
    company_scope?: 'all' | 'managers';
}

/** Destinataire d'une diffusion, avec de quoi personnaliser le texte. */
type Target = { id: string; fcm_token: string; phone?: string } & Recipient;

export interface SmsCampaignInput extends Omit<BroadcastInput, 'title' | 'message' | 'audience'> {
    name: string;
    content: string;
    audience: BroadcastAudience | 'numbers';
    numbers?: string[];
}

/** Numéros envoyés à Wassoya par requête de campagne. */
const SMS_CAMPAIGN_CHUNK = 1000;

/**
 * Console d'administration : réglages de la plateforme, validation des publicités,
 * notifications envoyées aux utilisateurs.
 */
@Injectable()
export class ConsoleFeature {
    private readonly logger = new Logger(ConsoleFeature.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly settings: PlatformSettingsService,
        private readonly notificationRepo: NotificationRepo,
        private readonly firebaseService: FirebaseService,
        private readonly smsService: SmsService,
    ) {}

    // ── Réglages ────────────────────────────────────────────────

    async getSettings() {
        return ApiResponseUtil.ok(await this.settings.get(), '', 'Réglages de la plateforme .');
    }

    async updateSettings(patch: PlatformSettingsPatch) {
        try {
            if (patch.maintenance_message != null && !patch.maintenance_message.trim()) {
                return ApiResponseUtil.error('Message requis', 'Le message de maintenance ne peut pas être vide .', 'bad_request');
            }
            const saved = await this.settings.update(patch);
            return ApiResponseUtil.ok(saved, 'Réglages enregistrés', 'Les réglages de la plateforme ont été mis à jour .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible d\'enregistrer les réglages .', 'internal_error');
        }
    }

    // ── Validation des publicités ───────────────────────────────

    async moderationQueue(status: 'pending' | 'rejected' = 'pending') {
        const ads = await this.prisma.advertising.findMany({
            where: { moderation: status, is_deleted: false },
            orderBy: { created_at: 'asc' },
            take: 100,
            include: { company: { select: { id: true, name: true, logo: true } } },
        });
        return ApiResponseUtil.ok(ads.map(a => ({
            id: a.id,
            title: a.title,
            description: a.description,
            type: a.type,
            link: a.link ?? '',
            moderation: a.moderation,
            moderation_note: a.moderation_note,
            company: a.company,
            created_at: a.created_at,
        })), '', 'Publicités à valider .');
    }

    async moderate(id: string, decision: 'approve' | 'reject', note?: string) {
        try {
            const ad = await this.prisma.advertising.findUnique({
                where: { id },
                include: { company: { include: { account: { select: { id: true, fcm_token: true } } } } },
            });
            if (ad == null || ad.is_deleted) {
                return ApiResponseUtil.error('', 'Publicité introuvable .', 'not_found');
            }
            if (decision === 'reject' && !note?.trim()) {
                return ApiResponseUtil.error('Motif requis', 'Indiquez le motif du refus : il sera transmis à l\'entreprise .', 'bad_request');
            }

            const approved = decision === 'approve';
            await this.prisma.advertising.update({
                where: { id },
                data: approved
                    // La diffusion de 24 h démarre à la validation.
                    ? { moderation: 'approved', moderation_note: null, is_active: true, expires_at: storyExpiry() }
                    : { moderation: 'rejected', moderation_note: note!.trim(), is_active: false },
            });

            const title = approved ? '✅ Publicité validée' : '❌ Publicité refusée';
            const message = approved
                ? `« ${ad.title} » est maintenant diffusée pendant 24 h .`
                : `« ${ad.title} » n'a pas été validée : ${note!.trim()}`;
            await this.deliver([ad.company.account], title, message);

            return ApiResponseUtil.ok({ id, moderation: approved ? 'approved' : 'rejected' }, title, approved ? 'La publicité est diffusée .' : 'L\'entreprise a été informée du refus .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de traiter cette publicité .', 'internal_error');
        }
    }

    // ── Notifications ───────────────────────────────────────────

    /** Notification groupée (push + centre de notifications de l'app). */
    async broadcast(input: BroadcastInput, sentBy: string) {
        try {
            const title = input.title?.trim();
            const message = input.message?.trim();
            if (!title || !message) {
                return ApiResponseUtil.error('Champs manquants', 'Renseignez le titre et le message .', 'bad_request');
            }
            if (input.audience === 'country' && !input.country_id) {
                return ApiResponseUtil.error('Pays requis', 'Choisissez le pays ciblé .', 'bad_request');
            }

            if (input.audience === 'targets' && !input.account_ids?.length && !input.company_ids?.length) {
                return ApiResponseUtil.error('Destinataires requis', 'Choisissez au moins un utilisateur ou une entreprise .', 'bad_request');
            }

            const accounts = await this.resolveAudience(input);
            if (accounts.length === 0) {
                return ApiResponseUtil.error('Aucun destinataire', 'Personne ne correspond à cette cible .', 'bad_request');
            }

            const record = await this.prisma.adminBroadcast.create({
                data: {
                    title, message, audience: input.audience, country_id: input.country_id ?? null,
                    account_id: input.audience === 'targets' && accounts.length === 1 ? accounts[0].id : null,
                    channel: 'push', recipients: accounts.length, sent_by: sentBy,
                },
            });

            // Envoi en arrière-plan : la console n'attend pas les milliers de push.
            this.deliver(accounts, title, message)
                .then(delivered => this.prisma.adminBroadcast.update({ where: { id: record.id }, data: { delivered } }))
                .catch(e => this.logger.warn(`Diffusion ${record.id} : ${(e as Error).message}`));

            return ApiResponseUtil.ok({ ...record }, 'Notification envoyée', `Envoi en cours vers ${accounts.length} destinataire(s) .`);
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible d\'envoyer la notification .', 'internal_error');
        }
    }

    /** Notification à un utilisateur précis, par push ou par SMS. */
    async notifyOne(input: { account_id: string; channel: 'push' | 'sms'; title: string; message: string }, sentBy: string) {
        try {
            const title = input.title?.trim();
            const message = input.message?.trim();
            if (!title || !message) {
                return ApiResponseUtil.error('Champs manquants', 'Renseignez le titre et le message .', 'bad_request');
            }
            const account = await this.prisma.account.findUnique({
                where: { id: input.account_id },
                include: { user: true, country: true },
            });
            if (account == null) {
                return ApiResponseUtil.error('', 'Utilisateur introuvable .', 'not_found');
            }

            let delivered = 0;
            if (input.channel === 'sms') {
                const who = { firstName: account.user.surname, lastName: account.user.name };
                const ok = await this.smsService.send(`${account.country.code}${account.user.number}`, `${personalize(title, who)} — ${personalize(message, who)}`);
                if (!ok) return ApiResponseUtil.error('SMS non envoyé', 'Le fournisseur SMS n\'a pas accepté le message, réessayez plus tard .', 'internal_error');
                delivered = 1;
            } else {
                delivered = await this.deliver([{ id: account.id, fcm_token: account.fcm_token, firstName: account.user.surname, lastName: account.user.name }], title, message);
            }

            await this.prisma.adminBroadcast.create({
                data: { title, message, audience: 'direct', account_id: account.id, channel: input.channel, recipients: 1, delivered, sent_by: sentBy },
            });
            const pushNote = input.channel === 'push' && delivered === 0
                ? ' Elle apparaîtra dans ses notifications (pas de push : application non installée ou notifications désactivées).'
                : '';
            return ApiResponseUtil.ok({ delivered }, 'Notification envoyée', `Message transmis à ${account.user.name} .${pushNote}`);
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible d\'envoyer la notification .', 'internal_error');
        }
    }

    async broadcastHistory() {
        const rows = await this.prisma.adminBroadcast.findMany({ orderBy: { created_at: 'desc' }, take: 50 });
        return ApiResponseUtil.ok(rows, '', 'Historique des notifications .');
    }

    // ── SMS (Wassoya) ───────────────────────────────────────────

    /** Solde du portefeuille SMS. */
    async smsBalance() {
        const balance = await this.smsService.balance();
        if (balance == null) {
            return ApiResponseUtil.error('Solde indisponible', 'Le fournisseur SMS ne répond pas, réessayez plus tard .', 'internal_error');
        }
        return ApiResponseUtil.ok(balance, '', 'Solde SMS .');
    }

    /** Numéros visés par une campagne (dédoublonnés, format international). */
    private async smsRecipients(input: SmsCampaignInput): Promise<{ numbers: string[]; invalid: number }> {
        if (input.audience === 'numbers') {
            const raw = (input.numbers ?? []).map(n => n.trim()).filter(Boolean);
            const valid = raw.map(toWassoyaNumber).filter(n => n.length >= 10 && n.length <= 15);
            return { numbers: [...new Set(valid)], invalid: raw.length - valid.length };
        }
        const targets = await this.resolveAudience({ ...input, title: input.name, message: input.content, audience: input.audience as BroadcastAudience });
        const numbers = targets.map(t => t.phone ?? '').filter(n => n.length >= 10);
        return { numbers: [...new Set(numbers)], invalid: targets.length - numbers.length };
    }

    private smsAudienceError(input: SmsCampaignInput) {
        if (input.audience === 'country' && !input.country_id) {
            return ApiResponseUtil.error('Pays requis', 'Choisissez le pays ciblé .', 'bad_request');
        }
        if (input.audience === 'targets' && !input.account_ids?.length && !input.company_ids?.length) {
            return ApiResponseUtil.error('Destinataires requis', 'Choisissez au moins un utilisateur ou une entreprise .', 'bad_request');
        }
        if (input.audience === 'numbers' && !input.numbers?.length) {
            return ApiResponseUtil.error('Numéros requis', 'Collez au moins un numéro au format international (+225…) .', 'bad_request');
        }
        return null;
    }

    /** Estimation avant envoi : destinataires, segments, solde. */
    async smsEstimate(input: SmsCampaignInput) {
        try {
            const invalid = this.smsAudienceError(input);
            if (invalid) return invalid;
            const [{ numbers, invalid: skipped }, balance] = await Promise.all([this.smsRecipients(input), this.smsService.balance()]);
            const segments = smsSegments(brandSms(input.content ?? ''));
            return ApiResponseUtil.ok({
                recipients: numbers.length, skipped, segments,
                total_segments: numbers.length * segments,
                balance: balance?.balance ?? null, currency: balance?.currency ?? 'XOF',
            }, '', 'Estimation de la campagne .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Estimation impossible .', 'internal_error');
        }
    }

    /** Envoie une campagne SMS via Wassoya et l'enregistre dans l'historique. */
    async smsCampaign(input: SmsCampaignInput, sentBy: string) {
        try {
            const name = input.name?.trim();
            const content = input.content?.trim();
            if (!name || !content) {
                return ApiResponseUtil.error('Champs manquants', 'Renseignez le nom de la campagne et le message .', 'bad_request');
            }
            const invalid = this.smsAudienceError(input);
            if (invalid) return invalid;

            const { numbers } = await this.smsRecipients(input);
            if (numbers.length === 0) {
                return ApiResponseUtil.error('Aucun destinataire', 'Aucun numéro valide ne correspond à cette cible .', 'bad_request');
            }

            const chunks: string[][] = [];
            for (let i = 0; i < numbers.length; i += SMS_CAMPAIGN_CHUNK) chunks.push(numbers.slice(i, i + SMS_CAMPAIGN_CHUNK));
            let sent = 0, cost = 0, error: string | undefined, paymentRequired = false;
            const ids: string[] = [];
            for (const [i, chunk] of chunks.entries()) {
                const label = chunks.length > 1 ? `${name} (${i + 1}/${chunks.length})` : name;
                const result = await this.smsService.campaign(label, chunk, content);
                if (!result.ok) {
                    error = result.error;
                    paymentRequired = result.status === 402;
                    break;
                }
                sent += result.totalRecipients ?? chunk.length;
                cost += result.totalCost ?? 0;
                if (result.campaignId) ids.push(result.campaignId);
            }

            const record = await this.prisma.smsCampaign.create({
                data: {
                    name, content: brandSms(content), audience: input.audience, country_id: input.country_id ?? null,
                    recipients: sent, segments: smsSegments(brandSms(content)), cost: sent ? cost : null,
                    status: sent > 0 ? 'SUBMITTED' : 'FAILED', provider_id: ids.join(',') || null,
                    error: error ?? null, sent_by: sentBy,
                },
            });

            if (sent === 0) {
                return paymentRequired
                    ? ApiResponseUtil.error('Solde insuffisant', 'Le solde SMS ne couvre pas cette campagne : rechargez le compte Wassoya .', 'payment_required')
                    : ApiResponseUtil.error('Campagne refusée', `Le fournisseur SMS a refusé l'envoi${error ? ` : ${error}` : ''} .`, 'bad_request');
            }
            const partial = sent < numbers.length ? ` (${numbers.length - sent} non envoyés : ${paymentRequired ? 'solde insuffisant' : error ?? 'erreur'})` : '';
            return ApiResponseUtil.ok(record, 'Campagne envoyée', `${sent} SMS envoyés${cost ? ` pour ${cost} XOF` : ''}${partial} .`);
        } catch (e) {
            this.logger.error('smsCampaign', e as Error);
            return ApiResponseUtil.error('Erreur interne', 'Impossible d\'envoyer la campagne .', 'internal_error');
        }
    }

    async smsCampaigns() {
        const rows = await this.prisma.smsCampaign.findMany({ orderBy: { created_at: 'desc' }, take: 50 });
        return ApiResponseUtil.ok(rows, '', 'Historique des campagnes SMS .');
    }

    /** Recherche de destinataires (utilisateurs et entreprises) pour une notification ciblée. */
    async searchRecipients(query: string) {
        const q = (query ?? '').trim();
        if (q.length < 2) return ApiResponseUtil.ok({ users: [], companies: [] }, '', '');
        const contains = { contains: q, mode: 'insensitive' as const };
        const [users, companies] = await Promise.all([
            this.prisma.account.findMany({
                where: {
                    locked: false,
                    entity: { code: 'Customer' },
                    OR: [{ login: { contains: q } }, { user: { OR: [{ name: contains }, { surname: contains }, { email: contains }, { number: { contains: q } }] } }],
                },
                select: {
                    id: true, fcm_token: true,
                    user: { select: { civility: true, name: true, surname: true, number: true, picture: true } },
                    worker: { where: { state: 'in_office' }, select: { company: { select: { name: true } } }, take: 1 },
                },
                take: 15,
            }),
            this.prisma.company.findMany({
                where: { OR: [{ name: contains }, { email: contains }, { number: { contains: q } }] },
                select: { id: true, name: true, logo: true, _count: { select: { worker: { where: { state: 'in_office' } } } } },
                take: 10,
            }),
        ]);
        return ApiResponseUtil.ok({
            users: users.map(a => ({
                account_id: a.id,
                name: `${a.user.surname} ${a.user.name}`.trim(),
                phone: a.user.number,
                picture: a.user.picture,
                company: a.worker[0]?.company.name ?? null,
                reachable: isRealFcmToken(a.fcm_token),
            })),
            companies: companies.map(c => ({ company_id: c.id, name: c.name, logo: c.logo, employees: c._count.worker })),
        }, '', '');
    }

    /** Comptes visés par une diffusion, avec prénom / nom / entreprise pour la personnalisation. */
    private async resolveAudience(input: BroadcastInput): Promise<Target[]> {
        const select = {
            id: true, fcm_token: true,
            user: { select: { name: true, surname: true, number: true } },
            country: { select: { code: true } },
            company: { select: { name: true }, take: 1 },
            worker: { where: { state: 'in_office' }, select: { company: { select: { name: true } } }, take: 1 },
        };
        const toTarget = (a: any): Target => ({
            id: a.id,
            fcm_token: a.fcm_token,
            phone: a.user?.number ? toWassoyaNumber(`${a.country?.code ?? ''}${a.user.number}`) : undefined,
            firstName: a.user?.surname,
            lastName: a.user?.name,
            company: a.worker?.[0]?.company.name ?? a.company?.[0]?.name ?? null,
        });

        let where: any;
        switch (input.audience) {
            case 'managers':
                where = { locked: false, company: { some: {} } };
                break;
            case 'employees':
                where = { locked: false, worker: { some: { state: 'in_office' } } };
                break;
            case 'targets': {
                const companyIds = input.company_ids ?? [];
                const viaCompany = companyIds.length === 0 ? [] : input.company_scope === 'managers'
                    ? [{ company: { some: { id: { in: companyIds } } } }]
                    : [
                        { company: { some: { id: { in: companyIds } } } },
                        { worker: { some: { state: 'in_office', company_id: { in: companyIds } } } },
                    ];
                where = { locked: false, OR: [...(input.account_ids?.length ? [{ id: { in: input.account_ids } }] : []), ...viaCompany] };
                break;
            }
            default:
                where = { locked: false, entity: { code: 'Customer' }, ...(input.audience === 'country' ? { country_id: input.country_id } : {}) };
        }
        const rows = await this.prisma.account.findMany({ where, select });
        return rows.map(toTarget);
    }

    /** Enregistre la notification dans l'app et envoie les push. Retourne le nombre de push acceptés. */
    /** Les variables {prenom}, {nom}, {entreprise} sont remplacées pour chaque destinataire. */
    private async deliver(accounts: ({ id: string; fcm_token: string } & Recipient)[], title: string, message: string): Promise<number> {
        const textFor = (a: Recipient) => ({ title: personalize(title, a), message: personalize(message, a) });
        await this.notificationRepo.saveMany(accounts.map(a => ({
            id: uuidv4(),
            account: { id: a.id } as AccountModel,
            ...textFor(a),
            type: NotificationType.OTHER,
        })));
        let delivered = 0;
        const targets = accounts.filter(a => isRealFcmToken(a.fcm_token));
        for (let i = 0; i < targets.length; i += 200) {
            const results = await Promise.allSettled(
                targets.slice(i, i + 200).map(a => {
                    const text = textFor(a);
                    return this.firebaseService.toPush(a.fcm_token, text.title, text.message);
                }),
            );
            // toPush renvoie null quand FCM refuse le message (jeton périmé…).
            delivered += results.filter(r => r.status === 'fulfilled' && r.value != null).length;
        }
        return delivered;
    }
}
