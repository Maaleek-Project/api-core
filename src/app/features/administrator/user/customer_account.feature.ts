import { Injectable } from "@nestjs/common";
import { randomInt } from "crypto";
import { ApiResponseUtil } from "src/app/utils/api-response.util";
import { isRealFcmToken } from "src/core/domain/network/company_move";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { SmsService } from "src/core/services/sms.service";
import { PrismaService } from "src/prisma.service";

/** Champs modifiables par l'administration sur un compte client. */
export interface CustomerAccountPatch {
    civility?: string;
    name?: string;
    surname?: string;
    email?: string | null;
    number?: string;
    birthdate?: string | null;
    language?: 'fr' | 'en';
    card_job?: string | null;
    card_number?: string;
    card_secondary_number?: string | null;
    card_email?: string | null;
    linkedin?: string;
    portfolio?: string;
    facebook?: string;
}

type Changes = Record<string, { before: unknown; after: unknown }>;

/**
 * Accès de l'administration au compte d'un client : consultation complète,
 * correction du profil et de la carte, réinitialisation du mot de passe.
 * Chaque intervention est tracée dans `admin_audit_logs`.
 */
@Injectable()
export class CustomerAccountFeature {

    constructor(
        private readonly prisma: PrismaService,
        private readonly auth: AuthentificationService,
        private readonly sms: SmsService,
    ) {}

    async detail(accountId: string) {
        const account = await this.prisma.account.findUnique({
            where: { id: accountId },
            include: {
                user: { include: { businessCard: { include: { company: { select: { id: true, name: true } } } } } },
                country: true,
                worker: { where: { state: 'in_office' }, include: { company: { select: { id: true, name: true } } } },
                company: { select: { id: true, name: true } },
            },
        });
        if (!account) return ApiResponseUtil.error('Introuvable', 'Utilisateur introuvable .', 'not_found');

        const card = account.user.businessCard[0] ?? null;
        const [contacts, views, lastEvent, audit] = await Promise.all([
            this.prisma.contactRelation.count({ where: { owner_id: account.id } }),
            card ? this.prisma.businessCardView.count({ where: { business_card_id: card.id } }) : Promise.resolve(0),
            this.prisma.gamificationEvent.findFirst({ where: { account_id: account.id }, orderBy: { created_at: 'desc' }, select: { created_at: true } }),
            this.prisma.adminAuditLog.findMany({ where: { account_id: account.id }, orderBy: { created_at: 'desc' }, take: 20 }),
        ]);
        const admins = await this.prisma.account.findMany({
            where: { id: { in: [...new Set(audit.map(a => a.admin_id))] } },
            select: { id: true, user: { select: { name: true, surname: true } } },
        });
        const adminName = (id: string) => {
            const a = admins.find(x => x.id === id);
            return a ? `${a.user.surname} ${a.user.name}`.trim() : 'Administrateur';
        };

        return ApiResponseUtil.ok({
            account_id: account.id,
            civility: account.user.civility,
            name: account.user.name,
            surname: account.user.surname,
            email: account.user.email,
            number: account.user.number,
            birthdate: account.user.birthdate,
            picture: account.user.picture,
            country: { id: account.country.id, code: account.country.code, libelle: account.country.libelle },
            language: account.language,
            locked: account.locked,
            register_in_app: account.register_in_app,
            push_enabled: isRealFcmToken(account.fcm_token),
            created_at: account.created_at,
            last_activity: lastEvent?.created_at ?? null,
            company: account.worker[0]?.company ?? account.company[0] ?? null,
            role: account.company.length ? 'manager' : account.worker.length ? 'employee' : 'individual',
            card: card ? {
                job: card.job,
                number: card.number,
                secondary_number: card.secondary_number ?? '',
                email: card.email,
                linkedin: card.social_networks[0] ?? '',
                portfolio: card.social_networks[1] ?? '',
                facebook: card.social_networks[2] ?? '',
                company: card.company?.name ?? null,
            } : null,
            stats: { contacts, card_views: views },
            audit: audit.map(a => ({ id: a.id, action: a.action, changes: a.changes, admin: adminName(a.admin_id), created_at: a.created_at })),
        }, '', 'Compte client .');
    }

    async update(accountId: string, patch: CustomerAccountPatch, adminId: string) {
        try {
            const account = await this.prisma.account.findUnique({
                where: { id: accountId },
                include: { user: { include: { businessCard: true } } },
            });
            if (!account) return ApiResponseUtil.error('Introuvable', 'Utilisateur introuvable .', 'not_found');
            const user = account.user;
            const card = user.businessCard[0] ?? null;
            const changes: Changes = {};
            const diff = (key: string, before: unknown, after: unknown) => {
                const norm = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ?? null);
                if (after !== undefined && norm(before) !== norm(after)) changes[key] = { before: norm(before), after: norm(after) };
            };
            const clean = (v: string | null | undefined) => (v === undefined ? undefined : (v ?? '').trim() || null);

            const userData: Record<string, unknown> = {};
            for (const key of ['civility', 'name', 'surname'] as const) {
                const v = clean(patch[key]);
                if (v !== undefined) {
                    if (!v) return ApiResponseUtil.error('Champ requis', `Le champ « ${key} » ne peut pas être vide .`, 'bad_request');
                    diff(key, user[key], v); userData[key] = v;
                }
            }
            const email = clean(patch.email);
            if (email !== undefined) {
                if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return ApiResponseUtil.error('Email invalide', 'Adresse email invalide .', 'bad_request');
                if (email && await this.prisma.user.findFirst({ where: { email, NOT: { id: user.id } } })) {
                    return ApiResponseUtil.error('Email utilisé', 'Cet email est déjà utilisé par un autre compte .', 'conflict');
                }
                diff('email', user.email, email); userData.email = email;
            }
            const number = clean(patch.number)?.replace(/\s+/g, '');
            if (number !== undefined) {
                if (!number) return ApiResponseUtil.error('Champ requis', 'Le numéro ne peut pas être vide .', 'bad_request');
                if (number !== user.number) {
                    const taken = await this.prisma.user.findFirst({ where: { number, NOT: { id: user.id } } })
                        ?? await this.prisma.account.findFirst({ where: { login: number, country_id: account.country_id, NOT: { id: account.id } } });
                    if (taken) return ApiResponseUtil.error('Numéro utilisé', 'Ce numéro est déjà utilisé par un autre compte .', 'conflict');
                }
                diff('number', user.number, number); userData.number = number;
            }
            if (patch.birthdate !== undefined) {
                const date = patch.birthdate ? new Date(patch.birthdate) : null;
                if (date && isNaN(date.getTime())) return ApiResponseUtil.error('Date invalide', 'Date de naissance invalide .', 'bad_request');
                diff('birthdate', user.birthdate, date); userData.birthdate = date;
            }

            const cardData: Record<string, unknown> = {};
            if (card) {
                const cardNumber = clean(patch.card_number)?.replace(/\s+/g, '');
                if (cardNumber !== undefined && cardNumber && cardNumber !== card.number
                    && await this.prisma.businessCard.findFirst({ where: { number: cardNumber, NOT: { id: card.id } } })) {
                    return ApiResponseUtil.error('Numéro utilisé', 'Ce numéro est déjà utilisé sur une autre carte .', 'conflict');
                }
                const cardEmail = clean(patch.card_email);
                if (cardEmail !== undefined && cardEmail && cardEmail !== card.email
                    && await this.prisma.businessCard.findFirst({ where: { email: cardEmail, NOT: { id: card.id } } })) {
                    return ApiResponseUtil.error('Email utilisé', 'Cet email est déjà utilisé sur une autre carte .', 'conflict');
                }
                if (cardNumber) { diff('card_number', card.number, cardNumber); cardData.number = cardNumber; }
                if (cardEmail !== undefined) { diff('card_email', card.email, cardEmail); cardData.email = cardEmail; }
                if (patch.card_secondary_number !== undefined) {
                    const second = patch.card_secondary_number?.trim() || null;
                    if (second !== (card.secondary_number ?? null)) {
                        diff('card_secondary_number', card.secondary_number ?? '', second ?? '');
                        cardData.secondary_number = second;
                    }
                }
                const job = clean(patch.card_job);
                if (job !== undefined) { diff('card_job', card.job, job); cardData.job = job; }
                if (patch.linkedin !== undefined || patch.portfolio !== undefined || patch.facebook !== undefined) {
                    const before = card.social_networks ?? [];
                    const links = [
                        patch.linkedin ?? before[0] ?? '', patch.portfolio ?? before[1] ?? '', patch.facebook ?? before[2] ?? '',
                    ].map(l => l.trim());
                    ['linkedin', 'portfolio', 'facebook'].forEach((k, i) => diff(k, before[i] ?? '', links[i]));
                    cardData.social_networks = links;
                }
            }

            const accountData: Record<string, unknown> = {};
            if (patch.language && patch.language !== account.language) {
                diff('language', account.language, patch.language); accountData.language = patch.language;
            }
            if (userData.number) accountData.login = userData.number;

            if (Object.keys(changes).length === 0) {
                return ApiResponseUtil.ok({ changed: 0 }, 'Aucune modification', 'Les informations sont déjà à jour .');
            }

            await this.prisma.$transaction([
                ...(Object.keys(userData).length ? [this.prisma.user.update({ where: { id: user.id }, data: userData })] : []),
                ...(card && Object.keys(cardData).length ? [this.prisma.businessCard.update({ where: { id: card.id }, data: cardData })] : []),
                ...(Object.keys(accountData).length ? [this.prisma.account.update({ where: { id: account.id }, data: accountData })] : []),
                this.prisma.adminAuditLog.create({ data: { admin_id: adminId, account_id: account.id, action: 'profile_update', changes: changes as any } }),
            ]);
            const loginNote = changes.number ? ' Le client se connecte désormais avec son nouveau numéro.' : '';
            return ApiResponseUtil.ok({ changed: Object.keys(changes).length }, 'Compte mis à jour', `${Object.keys(changes).length} champ(s) modifié(s) .${loginNote}`);
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de mettre à jour ce compte .', 'internal_error');
        }
    }

    /** Nouveau mot de passe temporaire, envoyé par SMS au client et affiché à l'administrateur. */
    async resetPassword(accountId: string, adminId: string, notify: boolean) {
        try {
            const account = await this.prisma.account.findUnique({ where: { id: accountId }, include: { user: true, country: true } });
            if (!account) return ApiResponseUtil.error('Introuvable', 'Utilisateur introuvable .', 'not_found');

            const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
            const temporary = Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join('');
            await this.prisma.account.update({ where: { id: account.id }, data: { password: await this.auth.hashPassword(temporary) } });

            let smsSent = false;
            if (notify) {
                smsSent = await this.sms.send(
                    `${account.country.code}${account.user.number}`,
                    `Maaleek : votre mot de passe a été réinitialisé par notre équipe. Mot de passe temporaire : ${temporary} . Changez-le depuis Mon compte > Sécurité.`,
                ).catch(() => false);
            }
            await this.prisma.adminAuditLog.create({ data: { admin_id: adminId, account_id: account.id, action: 'password_reset', changes: { sms: smsSent } } });
            return ApiResponseUtil.ok(
                { temporary_password: temporary, sms_sent: smsSent },
                'Mot de passe réinitialisé',
                smsSent ? 'Le mot de passe temporaire a été envoyé par SMS au client .' : 'Communiquez ce mot de passe temporaire au client .',
            );
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de réinitialiser le mot de passe .', 'internal_error');
        }
    }
}
