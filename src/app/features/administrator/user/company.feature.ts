import { appointedManagerSms, generateTempPassword } from "src/core/domain/auth/temp_password";
import { Injectable } from "@nestjs/common";
import { CompanyRepo } from "src/app/repo/company_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { CompanyDtm } from "src/core/domain/dtms/company.dtm";
import { ResourceRepo } from "src/app/repo/resource_repo";
import { CreateCompanyContext } from "src/app/context/company.context";
import { AccountRepo } from "src/app/repo/account_repo";
import { CompanyModel } from "src/core/domain/models/company.model";
import { AccountModel } from "src/core/domain/models/account.model";
import { UserRepo } from "src/app/repo/user_repo";
import { v4 as uuidv4 } from 'uuid';
import { isRealFcmToken } from "src/core/domain/network/company_move";
import { UserModel } from "src/core/domain/models/user.model";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { EntityModel } from "src/core/domain/models/entity.model";
import { PrismaService } from "src/prisma.service";
import { NotificationRepo } from "src/app/repo/notification_repo";
import { FirebaseService } from "src/core/services/firebase.service";
import { NotificationType } from "@prisma/client";
import { NotificationModel } from "src/core/domain/models/notification.model";
import { ShareRepo } from "src/app/repo/share_repo";
import { ReminderRepo } from "src/app/repo/reminder_repo";
import { SmsService } from "src/core/services/sms.service";
import { managerEligibility, newManagerSms } from "src/core/domain/company/manager_onboarding";
import { CountryModel } from "src/core/domain/models/country.model";

@Injectable()
export class CompanyFeature {

    constructor(
        private readonly prisma: PrismaService,
        private readonly companyRepo: CompanyRepo,
        private readonly resourceRepo: ResourceRepo,
        private readonly accountRepo: AccountRepo,
        private readonly userRepo: UserRepo,
        private readonly authentificationService: AuthentificationService,
        private readonly notificationRepo: NotificationRepo,
        private readonly firebaseService: FirebaseService,
        private readonly shareRepo: ShareRepo,
        private readonly smsService: SmsService,
        private readonly reminderRepo: ReminderRepo,
    ) {}

    async listing(): Promise<ApiResponse<CompanyDtm[]>> {
        const companies = await this.companyRepo.findAllCompanies();
        // Une seule requête pour les partages de tous les employés (actuels et anciens).
        const accountIds = companies.flatMap(c => c.worker?.map(w => w.account.id) ?? []);
        const [shares, reminders, cardCounts] = await Promise.all([
            this.shareRepo.datesBySenders(accountIds),
            this.reminderRepo.datesByAccounts(accountIds),
            this.prisma.businessCard.groupBy({ by: ['company_id'], where: { company_id: { not: null } }, _count: { _all: true } }),
        ]);
        const cards = new Map(cardCounts.map(c => [c.company_id, c._count._all]));
        return ApiResponseUtil.ok(companies.map(company => {
            const dtm = CompanyDtm.fromCompanyDtm(company, shares, reminders);
            dtm.cards = cards.get(company.id) ?? 0;
            // Champs modifiables depuis la console (fiche entreprise).
            Object.assign(dtm, { slogan: (company as any).slogan ?? null, website: (company as any).website ?? null, linkedin: (company as any).linkedin ?? null });
            return dtm;
        }), '', 'Companies listed 🎉 .');
    }

    /** Compte Maaleek correspondant à un numéro (même logique que la connexion). */
    private async resolveAccount(number: string, country_id: string): Promise<AccountModel | null> {
        const login = number.replace(/\s+/g, '');
        let account = await this.accountRepo.fetchByLogin(login, country_id);
        if (account == null) {
            const user = await this.userRepo.findByNumber(login);
            if (user?.email) account = await this.accountRepo.fetchByIdentifiant(user.email);
        }
        return account;
    }

    /**
     * Étape 1 de la création : le gérant est-il déjà inscrit sur Maaleek ?
     * S'il l'est, il sera simplement rattaché ; sinon son compte sera créé.
     */
    async lookupManager(country_id: string, number: string) {
        try {
            if (!country_id || !number?.trim()) {
                return ApiResponseUtil.error('', 'Indiquez le pays et le numéro du gérant .', 'bad_request');
            }
            const account = await this.resolveAccount(number, country_id);
            if (account == null) {
                // Numéro pris par un utilisateur sans compte exploitable : création impossible.
                const user = await this.userRepo.findByNumber(number.replace(/\s+/g, ''));
                return ApiResponseUtil.ok({
                    exists: false,
                    eligible: user == null,
                    reason: user == null ? null : 'Ce numéro est déjà utilisé .',
                    manager: null,
                }, '', user == null ? 'Gérant à créer .' : 'Numéro déjà utilisé .');
            }
            const managed = await this.companyRepo.findByAccount(account.id);
            const check = managerEligibility(account, managed?.name);
            const u = account.user;
            return ApiResponseUtil.ok({
                exists: true,
                eligible: check.eligible,
                reason: check.eligible ? null : check.reason,
                manager: { civility: u.civility, name: u.name, surname: u.surname, email: u.email ?? '', number: u.number },
            }, '', 'Utilisateur Maaleek trouvé .');
        } catch (e) {
            return ApiResponseUtil.error('', 'Recherche du gérant impossible .', 'internal_error');
        }
    }

    async createCompany(context: CreateCompanyContext): Promise<ApiResponse<CompanyDtm & { manager_status: 'existing' | 'created'; sms_sent: boolean | null }>> {
        try {
            const country = await this.resourceRepo.findCountry(context.country_id);

            if (country == null) {
                return ApiResponseUtil.error('', 'Country not found .', 'not_found');
            }

            const find_email_or_number: CompanyModel | null = await this.companyRepo.findByNumerOrEmail(context.company_number, context.company_email);

            if (find_email_or_number != null) {
                return ApiResponseUtil.error('', 'Company email or number is already used .', 'conflict');
            }

            const number = context.manager_number.replace(/\s+/g, '');
            // Mot de passe propre à chaque entreprise, communiqué au gérant par SMS uniquement.
            const plainPassword = generateTempPassword();
            const password = await this.authentificationService.hashPassword(plainPassword);

            // 1. Gérant déjà inscrit : il est simplement rattaché à l'entreprise.
            const existing = await this.resolveAccount(number, context.country_id);
            let manager: AccountModel;
            let newUser: UserModel | null = null;

            if (existing != null) {
                const managed = await this.companyRepo.findByAccount(existing.id);
                const check = managerEligibility(existing, managed?.name);
                if (!check.eligible) {
                    return ApiResponseUtil.error('Gérant indisponible', check.reason, 'conflict');
                }
                manager = existing;
            } else {
                // 2. Gérant non inscrit : création de son compte (même logique que la création d'utilisateur).
                const missing = !context.manager_name?.trim() || !context.manager_surname?.trim()
                    || !context.manager_civility || !context.manager_email?.trim();
                if (missing) {
                    return ApiResponseUtil.error('Informations manquantes', 'Ce gérant n\'est pas encore inscrit : renseignez sa civilité, son nom, son prénom et son email .', 'bad_request');
                }
                if (await this.userRepo.findByNumber(number) != null) {
                    return ApiResponseUtil.error('', 'This number is already used .', 'conflict');
                }
                if (await this.userRepo.findByEmail(context.manager_email!.trim()) != null) {
                    return ApiResponseUtil.error('', 'Manager email is already used .', 'conflict');
                }
                const entity: EntityModel = await this.resourceRepo.findEntityByCode("Customer") as EntityModel;
                newUser = { id: uuidv4(), civility: context.manager_civility!, name: context.manager_name!.trim(), surname: context.manager_surname!.trim(), number, email: context.manager_email!.trim() };
                manager = { id: uuidv4(), login: number, password, user: newUser, country: country as CountryModel, entity, fcm_token: `${number}@fcm`, document_id: `${number}@doc` };
            }

            const newCompany: CompanyModel = { id: uuidv4(), name: context.company_name, number: context.company_number, email: context.company_email, account: manager, password, address: context.company_address };

            const saved_company = await this.prisma.$transaction(async (tx) => {
                if (newUser != null) {
                    const savedUser = await this.userRepo.save(newUser, tx);
                    manager.user = savedUser;
                    manager = await this.accountRepo.save(manager, tx);
                    newCompany.account = manager;
                }
                return this.companyRepo.save(newCompany, tx);
            }, { timeout: 20000 });

            // Fire-and-forget : ne bloque pas la réponse
            this.broadcastNewCompany(saved_company).catch(() => {});

            let sms_sent: boolean;
            if (newUser != null) {
                sms_sent = await this.smsService.send(`${country.code}${number}`, newManagerSms({
                    firstName: newUser.name,
                    company: saved_company.name,
                    number,
                    companyEmail: saved_company.email,
                    password: plainPassword,
                }));
            } else {
                // Gérant déjà inscrit : son compte garde son mot de passe ; celui de l'espace
                // entreprise lui est envoyé par SMS.
                sms_sent = await this.smsService.send(`${manager.country.code}${manager.user.number}`, appointedManagerSms({
                    firstName: manager.user.name,
                    company: saved_company.name,
                    email: saved_company.email,
                    password: plainPassword,
                }));
                this.notifyAppointedManager(manager, saved_company).catch(() => {});
            }

            return ApiResponseUtil.ok(
                { ...CompanyDtm.fromCompanyDtm(saved_company), manager_status: newUser ? 'created' : 'existing', sms_sent },
                '',
                newUser ? 'Company created, manager account created 🎉 .' : 'Company created, existing user appointed manager 🎉 .',
            );

        } catch (e) {
            console.error(e);
            return ApiResponseUtil.error('', "Failed to create company .", "internal_error");
        }
    }

    /** Prévient un utilisateur déjà inscrit qu'il gère désormais l'entreprise. */
    private async notifyAppointedManager(manager: AccountModel, company: CompanyModel): Promise<void> {
        const title = '🏢 Vous êtes gérant(e)';
        const message = `Vous gérez désormais ${company.name} sur Maaleek Business. Connectez-vous à l'espace entreprise avec ${company.email} .`;
        await this.notificationRepo.saveMany([{ id: uuidv4(), account: { id: manager.id } as AccountModel, title, message, type: NotificationType.OTHER }]);
        if (manager.fcm_token && !/@fcm(\.com)?$/.test(manager.fcm_token)) {
            await this.firebaseService.toPush(manager.fcm_token, title, message);
        }
    }

    private async broadcastNewCompany(company: CompanyModel): Promise<void> {
        const accounts = await this.accountRepo.findAllFcmTokens();
        if (accounts.length === 0) return;

        const title   = '🏢 Nouvelle entreprise sur Maaleek';
        const message = `${company.name} vient de rejoindre la plateforme !`;

        // 1. Persistance en un seul appel DB (createMany)
        const notifications: NotificationModel[] = accounts.map(account => ({
            id       : uuidv4(),
            account  : { id: account.id } as AccountModel,
            title,
            message,
            type     : NotificationType.OTHER,
        }));
        await this.notificationRepo.saveMany(notifications);

        // 2. Push FCM en parallèle — les échecs individuels sont ignorés
        await Promise.allSettled(
            accounts.map(({ fcm_token }) =>
                this.firebaseService.toPush(fcm_token, title, message)
            )
        );
    }

    async toogleLock(company_id: string): Promise<ApiResponse<CompanyDtm>> {
        const company = await this.companyRepo.findCompany(company_id);
        if (company == null) {
            return ApiResponseUtil.error('Company not found', 'This company does not exist. Please try again with a different company .', 'not_found');
        }

        company.locked = !company.locked;
        await this.companyRepo.save(company);

        return ApiResponseUtil.ok(CompanyDtm.fromCompanyDtm(company), company.locked ? 'Company unlocked' : 'Company locked', 'This company was ' + (company.locked ? 'locked' : 'unlocked') + ' successfully .');
    }

    // ── Administration : modification / suppression d'une entreprise ──

    /** Correction des informations d'une entreprise (champs optionnels), tracée au journal. */
    async updateCompany(companyId: string, patch: UpdateCompanyAdminInput, adminId: string) {
        try {
            const company = await this.prisma.company.findUnique({ where: { id: companyId } });
            if (!company) return ApiResponseUtil.error('Introuvable', 'Entreprise introuvable .', 'not_found');

            const clean = (v?: string | null) => (v === undefined ? undefined : (v ?? '').trim());
            const data: Record<string, string | null> = {};
            const changes: Record<string, { before: unknown; after: unknown }> = {};
            const set = (key: keyof UpdateCompanyAdminInput, required: boolean) => {
                const v = clean(patch[key]);
                if (v === undefined) return null;
                if (required && !v) return `Le champ « ${key} » ne peut pas être vide .`;
                const value = v || null;
                if ((company as any)[key] !== value) {
                    changes[key] = { before: (company as any)[key] ?? null, after: value };
                    data[key] = value;
                }
                return null;
            };
            for (const [key, required] of [['name', true], ['email', true], ['number', true], ['address', true], ['slogan', false], ['website', false], ['linkedin', false]] as const) {
                const error = set(key, required);
                if (error) return ApiResponseUtil.error('Champ requis', error, 'bad_request');
            }
            if (data.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) {
                return ApiResponseUtil.error('Email invalide', 'Adresse email invalide .', 'bad_request');
            }
            if (data.email && await this.prisma.company.findFirst({ where: { email: data.email, NOT: { id: companyId } } })) {
                return ApiResponseUtil.error('Email utilisé', 'Cet email est déjà utilisé par une autre entreprise .', 'conflict');
            }
            if (data.number && await this.prisma.company.findFirst({ where: { number: data.number, NOT: { id: companyId } } })) {
                return ApiResponseUtil.error('Numéro utilisé', 'Ce numéro est déjà utilisé par une autre entreprise .', 'conflict');
            }
            if (Object.keys(data).length === 0) {
                return ApiResponseUtil.ok({ changed: 0 }, 'Aucune modification', 'Les informations sont déjà à jour .');
            }
            if (data.slogan === null) data.slogan = 'Avec vous et partout ailleurs 💡 .';

            await this.prisma.$transaction([
                this.prisma.company.update({ where: { id: companyId }, data }),
                this.prisma.adminAuditLog.create({ data: { admin_id: adminId, account_id: company.owner_id, action: 'company_update', changes: { company: company.name, ...changes } as any } }),
            ]);
            return ApiResponseUtil.ok({ changed: Object.keys(changes).length }, 'Entreprise mise à jour', `${Object.keys(changes).length} champ(s) modifié(s) .`);
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de modifier cette entreprise .', 'internal_error');
        }
    }

    /**
     * Suppression définitive d'une entreprise. Les employés gardent leur compte et leur carte :
     * celle-ci repasse en carte personnelle (sinon la suppression en cascade l'effacerait).
     * Publicités, abonnés et rattachements sont supprimés avec l'entreprise.
     */
    async deleteCompany(companyId: string, adminId: string, confirmName: string) {
        try {
            const company = await this.prisma.company.findUnique({
                where: { id: companyId },
                include: { worker: { select: { account_id: true } }, _count: { select: { businessCard: true, advertising: true, subscribers: true } } },
            });
            if (!company) return ApiResponseUtil.error('Introuvable', 'Entreprise introuvable .', 'not_found');
            if ((confirmName ?? '').trim().toLowerCase() !== company.name.trim().toLowerCase()) {
                return ApiResponseUtil.error('Confirmation incorrecte', 'Saisissez exactement le nom de l\'entreprise pour confirmer la suppression .', 'bad_request');
            }

            await this.prisma.$transaction([
                // Les cartes des employés survivent à l'entreprise.
                this.prisma.businessCard.updateMany({ where: { company_id: companyId }, data: { company_id: null } }),
                this.prisma.company.delete({ where: { id: companyId } }),
                this.prisma.adminAuditLog.create({
                    data: {
                        admin_id: adminId, account_id: company.owner_id, action: 'company_delete',
                        changes: { company: company.name, employees: company.worker.length, cards: company._count.businessCard, ads: company._count.advertising, subscribers: company._count.subscribers },
                    },
                }),
            ]);

            // Les anciens employés sont prévenus (leur carte reste active, au design Maaleek).
            const employees = await this.prisma.account.findMany({
                where: { id: { in: company.worker.map(w => w.account_id) } },
                select: { id: true, fcm_token: true },
            });
            const title = 'Entreprise retirée';
            const message = `${company.name} n'est plus sur Maaleek. Votre carte reste active avec le design Maaleek .`;
            await this.notificationRepo.saveMany(employees.map(a => ({ id: uuidv4(), account: { id: a.id } as AccountModel, title, message, type: NotificationType.OTHER }))).catch(() => null);
            await Promise.allSettled(employees.filter(a => isRealFcmToken(a.fcm_token)).map(a => this.firebaseService.toPush(a.fcm_token, title, message)));

            return ApiResponseUtil.ok({ id: companyId }, 'Entreprise supprimée', `${company.name} a été supprimée. ${company.worker.length} employé(s) conservent leur carte personnelle .`);
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de supprimer cette entreprise .', 'internal_error');
        }
    }
}

export interface UpdateCompanyAdminInput {
    name?: string;
    email?: string;
    number?: string;
    address?: string;
    slogan?: string | null;
    website?: string | null;
    linkedin?: string | null;
}
