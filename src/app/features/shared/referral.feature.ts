import { Injectable, Logger } from "@nestjs/common";
import { ExchangeRequestStatus, NotificationType, Prisma } from "@prisma/client";
import { v4 as uuidv4 } from 'uuid';
import { AccountRepo } from "src/app/repo/account_repo";
import { ExchangeRequestRepo } from "src/app/repo/exchange_request_repo";
import { NotificationRepo } from "src/app/repo/notification_repo";
import { ApiResponseUtil } from "src/app/utils/api-response.util";
import { GamificationEventType } from "src/core/domain/gamification/gamification.catalog";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { AccountModel } from "src/core/domain/models/account.model";
import { REFERRAL_BONUS_CARDS, SHARE_SMS_DAILY_LIMIT, SHARE_SMS_RECIPIENT_COOLDOWN_HOURS, shareCardSms, generateReferralCode, invitationSms, normalizePhone, normalizeReferralCode, referralLink, emailInvitationKey, invitationEmail, maskRecipient, normalizeEmail } from "src/core/domain/referral/referral";
import { FirebaseService } from "src/core/services/firebase.service";
import { SmsService, toWassoyaNumber } from "src/core/services/sms.service";
import { PrismaService } from "src/prisma.service";
import { GamificationFeature } from "./gamification.feature";

const WEBSITE_URL = process.env.WEBSITE_URL ?? 'https://maaleek.com';
const TRACKINGS = 'business_card_trackings';

/**
 * Parrainage et partage de carte par lien (voir core/domain/referral/referral.ts),
 * et demandes de carte envoyées en attente.
 */
@Injectable()
export class ReferralFeature {
    private readonly logger = new Logger(ReferralFeature.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly accountRepo: AccountRepo,
        private readonly exchangeRequestRepo: ExchangeRequestRepo,
        private readonly notificationRepo: NotificationRepo,
        private readonly firebaseService: FirebaseService,
        private readonly gamification: GamificationFeature,
        private readonly sms: SmsService,
    ) {}

    private static displayName(a: { user: { civility?: string | null; name: string; surname: string } }): string {
        return [a.user.civility, a.user.name, a.user.surname].filter(Boolean).join(' ');
    }

    /** Code de parrainage du compte, créé à la première demande (unicité garantie en base). */
    async ensureCode(accountId: string): Promise<string> {
        const current = await this.prisma.account.findUnique({ where: { id: accountId }, select: { referral_code: true } });
        if (current?.referral_code) return current.referral_code;
        for (let attempt = 0; attempt < 6; attempt++) {
            try {
                const code = generateReferralCode();
                await this.prisma.account.update({ where: { id: accountId }, data: { referral_code: code } });
                return code;
            } catch (e) {
                if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
            }
        }
        throw new Error('Impossible de générer un code de parrainage unique');
    }

    // ── Espace « Parrainage » ───────────────────────────────────────────────

    async overview(accountDtm: AccountDtm) {
        try {
            const code = await this.ensureCode(accountDtm.id);
            const rows = await this.prisma.referral.findMany({
                where: { referrer_id: accountDtm.id },
                orderBy: { created_at: 'desc' },
                take: 50,
                include: { referee: { select: { user: { select: { civility: true, name: true, surname: true, picture: true } } } } },
            });
            const joined = rows.filter(r => r.status === 'joined');
            return ApiResponseUtil.ok({
                code,
                link: referralLink(WEBSITE_URL, code),
                bonus_per_referral: REFERRAL_BONUS_CARDS,
                stats: {
                    invited: rows.length,
                    joined: joined.length,
                    cards_earned: joined.reduce((s, r) => s + r.bonus_cards, 0),
                },
                referrals: rows.map(r => ({
                    id: r.id,
                    status: r.status,
                    // Numéro masqué : seuls les 2 derniers chiffres restent visibles.
                    phone: maskRecipient(r),
                    channel: r.channel,
                    name: r.referee ? ReferralFeature.displayName(r.referee) : null,
                    picture: r.referee?.user.picture ?? null,
                    created_at: r.created_at,
                    joined_at: r.joined_at,
                })),
            }, '', 'Parrainage .');
        } catch (e) {
            this.logger.error('overview', e as Error);
            return ApiResponseUtil.error('Erreur interne', 'Impossible de charger votre parrainage .', 'internal_error');
        }
    }

    /**
     * Prépare l'envoi de la carte par SMS (le SMS part du téléphone de l'utilisateur).
     * Numéro inconnu de Maaleek : l'invitation est enregistrée pour récompenser le parrain à l'inscription.
     */
    async invite(accountDtm: AccountDtm, input: { number?: string; email?: string; country_id?: string; deliver?: boolean }) {
        try {
            const me = await this.accountRepo.findById(accountDtm.id);
            if (me == null) return ApiResponseUtil.error('Session inactive', 'Merci de vous reconnecter .', 'unauthorized');
            if (input.email !== undefined && input.email !== null && input.email !== '') return this.inviteByEmail(me, input.email);
            if (!input.number) return ApiResponseUtil.error('Destinataire requis', 'Saisissez un numéro ou un email .', 'bad_request');

            const country = input.country_id
                ? await this.prisma.country.findUnique({ where: { id: input.country_id }, select: { id: true, code: true } })
                : null;
            const phone = normalizePhone(input.number, country?.code ?? me.country.code);
            if (phone.length < 8) {
                return ApiResponseUtil.error('Numéro invalide', 'Saisissez un numéro de téléphone complet .', 'bad_request');
            }
            if (phone === normalizePhone(me.user.number, me.country.code)) {
                return ApiResponseUtil.error('Votre propre numéro', 'Saisissez le numéro de la personne à qui envoyer votre carte .', 'conflict');
            }

            const onMaaleek = (await this.prisma.user.count({ where: { number: phone } })) > 0;

            // Envoi par Maaleek : limites vérifiées avant d'enregistrer quoi que ce soit.
            const intl = toWassoyaNumber(`${country?.code ?? me.country.code}${phone}`);
            if (input.deliver) {
                const since = new Date(Date.now() - SHARE_SMS_RECIPIENT_COOLDOWN_HOURS * 3600_000);
                const [sentToday, sameRecipient] = await Promise.all([
                    this.prisma.cardShareSms.count({ where: { account_id: me.id, delivered: true, created_at: { gte: since } } }),
                    this.prisma.cardShareSms.count({ where: { account_id: me.id, phone: intl, delivered: true, created_at: { gte: since } } }),
                ]);
                if (sameRecipient > 0) {
                    return ApiResponseUtil.error('Déjà envoyée', 'Vous avez déjà envoyé votre carte à ce numéro aujourd\'hui .', 'conflict');
                }
                if (sentToday >= SHARE_SMS_DAILY_LIMIT) {
                    return ApiResponseUtil.error('Limite atteinte', `Vous pouvez envoyer ${SHARE_SMS_DAILY_LIMIT} cartes par SMS par jour. Réessayez demain ou partagez votre lien .`, 'conflict');
                }
            }

            if (!onMaaleek) {
                await this.prisma.referral.upsert({
                    where: { referrer_id_phone: { referrer_id: me.id, phone } },
                    update: {},
                    create: { referrer_id: me.id, phone, country_id: country?.id ?? me.country.id },
                });
            }

            const code = await this.ensureCode(me.id);
            const link = referralLink(WEBSITE_URL, code);

            if (input.deliver) {
                const text = shareCardSms({ senderName: `${me.user.surname} ${me.user.name}`, link, code, onMaaleek });
                const delivered = await this.sms.send(intl, text);
                await this.prisma.cardShareSms.create({ data: { account_id: me.id, phone: intl, delivered } });
                if (!delivered) {
                    return ApiResponseUtil.error('SMS non envoyé', 'Le SMS n\'a pas pu être envoyé, réessayez dans un instant .', 'internal_error');
                }
                return ApiResponseUtil.ok({ on_maaleek: onMaaleek, code, link, phone, delivered: true }, 'Carte envoyée',
                    onMaaleek ? 'Votre carte a été envoyée par SMS. Cette personne est déjà sur Maaleek .' : 'Votre carte a été envoyée par SMS .');
            }

            return ApiResponseUtil.ok({
                on_maaleek: onMaaleek,
                code,
                link,
                phone,
                sms: invitationSms({ firstName: me.user.name, link, code, onMaaleek }),
            }, '', onMaaleek ? 'Cette personne est déjà sur Maaleek .' : 'Invitation prête à être envoyée .');
        } catch (e) {
            this.logger.error('invite', e as Error);
            return ApiResponseUtil.error('Erreur interne', 'Impossible de préparer l\'invitation .', 'internal_error');
        }
    }

    /** Invitation par email : l'email part de la messagerie de l'utilisateur (comme le SMS). */
    private async inviteByEmail(me: AccountModel, raw: string) {
        const email = normalizeEmail(raw);
        if (!email) return ApiResponseUtil.error('Email invalide', 'Saisissez une adresse email valide .', 'bad_request');
        if (email === normalizeEmail(me.user.email)) {
            return ApiResponseUtil.error('Votre propre email', 'Saisissez l\'email de la personne à qui envoyer votre carte .', 'conflict');
        }
        const onMaaleek = (await this.prisma.user.count({ where: { email: { equals: email, mode: 'insensitive' } } })) > 0;
        if (!onMaaleek) {
            await this.prisma.referral.upsert({
                where: { referrer_id_phone: { referrer_id: me.id, phone: emailInvitationKey(email) } },
                update: {},
                create: { referrer_id: me.id, phone: emailInvitationKey(email), email, channel: 'email', country_id: me.country.id },
            });
        }
        const code = await this.ensureCode(me.id);
        const link = referralLink(WEBSITE_URL, code);
        const mail = invitationEmail({ firstName: me.user.name, link, code, onMaaleek });
        return ApiResponseUtil.ok({
            on_maaleek: onMaaleek,
            code,
            link,
            email,
            subject: mail.subject,
            body: mail.body,
        }, '', onMaaleek ? 'Cette personne est déjà sur Maaleek .' : 'Invitation prête à être envoyée .');
    }

    /** Lien ouvert par un utilisateur déjà inscrit : il reçoit directement la carte du partageur. */
    async claim(accountDtm: AccountDtm, rawCode: string) {
        try {
            const code = normalizeReferralCode(rawCode);
            if (!code) return ApiResponseUtil.error('Code invalide', 'Ce lien de partage n\'est pas valide .', 'not_found');

            const [me, owner] = await Promise.all([
                this.accountRepo.findById(accountDtm.id),
                this.prisma.account.findUnique({ where: { referral_code: code }, select: { id: true } })
                    .then(a => (a ? this.accountRepo.findById(a.id) : null)),
            ]);
            if (me == null) return ApiResponseUtil.error('Session inactive', 'Merci de vous reconnecter .', 'unauthorized');
            if (owner == null) return ApiResponseUtil.error('Lien expiré', 'Ce lien de partage ne correspond à aucun utilisateur .', 'not_found');
            if (owner.id === me.id) return ApiResponseUtil.error('Votre propre carte', 'Ce lien est celui de votre carte : partagez-le à vos contacts .', 'conflict');

            const delivered = await this.deliverCard(owner, me, { charge: 1, source: 'link' });
            const name = ReferralFeature.displayName(owner);
            if (delivered) {
                await this.notify(owner, '🔗 Carte récupérée', `${ReferralFeature.displayName(me)} a ajouté votre carte via votre lien de partage .`);
            }
            return ApiResponseUtil.ok(
                { owner_user_id: owner.user.id, already: !delivered },
                delivered ? '🤝 Nouvelle carte !' : 'Carte déjà reçue',
                delivered ? `La carte de ${name} a été ajoutée à votre réseau .` : `La carte de ${name} fait déjà partie de votre réseau .`,
            );
        } catch (e) {
            this.logger.error('claim', e as Error);
            return ApiResponseUtil.error('Erreur interne', 'Impossible de récupérer cette carte .', 'internal_error');
        }
    }

    /**
     * Après une inscription : retrouve le parrain (code saisi, sinon invitation SMS reçue sur ce numéro),
     * offre REFERRAL_BONUS_CARDS cartes au parrain et la carte du parrain au filleul.
     * Ne lève jamais d'erreur : l'inscription reste valide quoi qu'il arrive.
     */
    async onSignUp(newAccountId: string, rawCode?: string | null): Promise<void> {
        try {
            const referee = await this.accountRepo.findById(newAccountId);
            if (referee == null) return;
            const phone = normalizePhone(referee.user.number, referee.country.code);

            const code = normalizeReferralCode(rawCode);
            let referrerId: string | null = null;
            if (code) {
                referrerId = (await this.prisma.account.findUnique({ where: { referral_code: code }, select: { id: true } }))?.id ?? null;
            }
            if (!referrerId) {
                // Pas de code : invitation la plus récente envoyée à ce numéro.
                const invitation = await this.prisma.referral.findFirst({
                    where: { phone, status: 'invited', OR: [{ country_id: null }, { country_id: referee.country.id }] },
                    orderBy: { created_at: 'desc' },
                });
                referrerId = invitation?.referrer_id ?? null;
            }
            let invitedKey = phone;
            const email = normalizeEmail(referee.user.email);
            if (!referrerId && email) {
                // Invitation reçue par email.
                const invitation = await this.prisma.referral.findFirst({
                    where: { email, status: 'invited' },
                    orderBy: { created_at: 'desc' },
                });
                referrerId = invitation?.referrer_id ?? null;
                if (invitation) invitedKey = invitation.phone;
            }
            if (!referrerId || referrerId === referee.id) return;

            const referrer = await this.accountRepo.findById(referrerId);
            if (referrer == null) return;

            // Un seul parrain par filleul (referee_id unique) : pas de double récompense.
            try {
                await this.prisma.referral.upsert({
                    where: { referrer_id_phone: { referrer_id: referrer.id, phone: invitedKey } },
                    update: { referee_id: referee.id, status: 'joined', joined_at: new Date(), bonus_cards: REFERRAL_BONUS_CARDS },
                    create: {
                        referrer_id: referrer.id, phone, country_id: referee.country.id, referee_id: referee.id,
                        status: 'joined', joined_at: new Date(), bonus_cards: REFERRAL_BONUS_CARDS,
                    },
                });
            } catch (e) {
                if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return;
                throw e;
            }

            await this.deliverCard(referrer, referee, { charge: 0, source: 'referral' });
            if (referrer.document_id) {
                await this.firebaseService.increment(TRACKINGS, referrer.document_id, { business_card: REFERRAL_BONUS_CARDS });
            }

            await this.notify(
                referrer,
                '🎁 Parrainage réussi !',
                `${ReferralFeature.displayName(referee)} a rejoint Maaleek grâce à vous : +${REFERRAL_BONUS_CARDS} cartes ajoutées à votre stock .`,
            );
            await this.notify(
                referee,
                '💌 Votre première carte',
                `La carte de ${ReferralFeature.displayName(referrer)}, qui vous a invité, est déjà dans votre réseau .`,
            );
        } catch (e) {
            this.logger.warn(`Parrainage non appliqué (${newAccountId}) : ${(e as Error).message}`);
        }
    }

    // ── Demandes de carte envoyées ──────────────────────────────────────────

    /** Cartes que j'ai demandées (scan) et dont le titulaire n'a pas encore répondu. */
    async sentRequests(accountDtm: AccountDtm) {
        try {
            const rows = await this.prisma.exchangeRequest.findMany({
                where: { recipient_id: accountDtm.id, status: ExchangeRequestStatus.WAITING },
                orderBy: { created_at: 'desc' },
                include: {
                    sender: {
                        select: {
                            user: {
                                select: {
                                    id: true, civility: true, name: true, surname: true, picture: true,
                                    businessCard: { select: { job: true, company: { select: { name: true } } } },
                                },
                            },
                        },
                    },
                },
            });
            return ApiResponseUtil.ok(rows.map(r => {
                const card = r.sender.user.businessCard[0];
                return {
                    id: r.id,
                    created_at: r.created_at,
                    owner: {
                        user_id: r.sender.user.id,
                        civility: r.sender.user.civility,
                        name: r.sender.user.name,
                        surname: r.sender.user.surname,
                        picture: r.sender.user.picture,
                    },
                    job: card?.job ?? '',
                    company: card?.company?.name ?? '',
                };
            }), '', 'Demandes envoyées .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de charger vos demandes .', 'internal_error');
        }
    }

    async cancelRequest(accountDtm: AccountDtm, id: string) {
        try {
            const res = await this.prisma.exchangeRequest.deleteMany({
                where: { id, recipient_id: accountDtm.id, status: ExchangeRequestStatus.WAITING },
            });
            if (res.count === 0) return ApiResponseUtil.error('Demande introuvable', 'Cette demande a déjà reçu une réponse ou n\'existe plus .', 'not_found');
            await this.firebaseService.deleteWhere('exchange_requests', 'exchange.exchange_id', id);
            return ApiResponseUtil.ok({ id }, 'Demande annulée', 'Votre demande de carte a été annulée .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible d\'annuler cette demande .', 'internal_error');
        }
    }

    // ── Outils ──────────────────────────────────────────────────────────────

    /**
     * Ajoute la carte de `owner` au réseau de `receiver` (échange accepté).
     * `charge` : cartes retirées du stock du titulaire (0 pour un cadeau de parrainage).
     * Retourne false si la carte était déjà dans son réseau.
     */
    private async deliverCard(owner: AccountModel, receiver: AccountModel, opts: { charge: number; source: string }): Promise<boolean> {
        const existing = await this.exchangeRequestRepo.findRequest(owner, receiver);
        if (existing?.status === ExchangeRequestStatus.ACCEPTED) return false;

        await this.exchangeRequestRepo.save({
            id: existing?.id ?? uuidv4(),
            sender: owner,
            recipient: receiver,
            status: ExchangeRequestStatus.ACCEPTED,
        });
        // Une demande scannée restée en attente n'a plus lieu d'être.
        if (existing) await this.firebaseService.deleteWhere('exchange_requests', 'exchange.exchange_id', existing.id);

        if (receiver.document_id) await this.firebaseService.increment(TRACKINGS, receiver.document_id, { business_card_received: 1 });
        if (owner.document_id && opts.charge) await this.firebaseService.increment(TRACKINGS, owner.document_id, { business_card: -opts.charge });

        await this.gamification.track(receiver.id, GamificationEventType.CARD_RECEIVED, owner.id, opts.source);
        await this.gamification.track(receiver.id, GamificationEventType.CONTACT_SAVED, owner.id, opts.source);
        await this.gamification.track(owner.id, GamificationEventType.CARD_SHARED, receiver.id, opts.source);
        return true;
    }

    private async notify(account: AccountModel, title: string, message: string): Promise<void> {
        await this.notificationRepo.save({ id: uuidv4(), account, title, message, type: NotificationType.APPROVAL });
        if (account.fcm_token && !/@fcm(\.com)?$/.test(account.fcm_token)) {
            await this.firebaseService.toPush(account.fcm_token, title, message).catch(() => null);
        }
    }
}
