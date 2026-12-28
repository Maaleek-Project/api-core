import { Injectable } from "@nestjs/common";
import { ForgotPasswordContext, InitiatedContext, ResetPasswordContext, SignInContext, SignInWebContext, SignUpContext, ValidateCodeContext } from "src/app/context/authentification.context";
import { OtpRepo } from "src/app/repo/otp_repo";
import { AccountRepo } from "src/app/repo/account_repo";
import { SharedUtil } from "src/app/utils/shared.util";
import { OtpModel } from "src/core/domain/models/otp.model";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { UserOrCodeDtm } from "src/core/domain/dtms/user_or_code.dtm";
import { OtpDtm } from "src/core/domain/dtms/otp.dtm";
import { UserDtm } from "src/core/domain/dtms/user.dtm";
import { ResourceRepo } from "src/app/repo/resource_repo";
import { CountryModel } from "src/core/domain/models/country.model";
import { AccountModel } from "src/core/domain/models/account.model";
import { EntityModel } from "src/core/domain/models/entity.model";
import { UserModel } from "src/core/domain/models/user.model";
import { UserRepo } from "src/app/repo/user_repo";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { TokenRepo } from "src/app/repo/token_repo";
import { TOKEN_TYPE, TokenModel } from "src/core/domain/models/token.model";
import { v4 as uuidv4 } from 'uuid';
import { FirebaseService } from "src/core/services/firebase.service";
import { NotificationRepo } from "src/app/repo/notification_repo";
import { NotificationType } from "@prisma/client";
import { CompanyRepo } from "src/app/repo/company_repo";
import { CompanySessionDtm } from "src/core/domain/dtms/company_session.dtm";
import { PrismaService } from "src/prisma.service";
import { PlatformSettingsService } from "src/core/services/platform_settings.service";
import { ReferralFeature } from "./referral.feature";
import { SmsService } from "src/core/services/sms.service";
import { detachedFcmToken, releaseFcmToken } from "src/core/services/fcm_token";
import { RESET_PASSWORD_COOLDOWN_MS, RESET_PASSWORD_TTL_MS, businessResetSms, consoleResetSms, generateTempPassword, maskPhone } from "src/core/domain/auth/temp_password";
import { isRealFcmToken } from "src/core/domain/network/company_move";

/** Type d'OTP dédié à la réinitialisation du mot de passe. */
const RESET_PASSWORD = 'reset_password';

/** Double authentification de la console : code SMS à 6 chiffres, valable 5 min, 5 essais. */
const ADMIN_2FA = 'admin_2fa';
const ADMIN_2FA_TTL_MS = 5 * 60 * 1000;
const ADMIN_2FA_MAX_ATTEMPTS = 5;

@Injectable()
export class AuthentificationFeature {

    constructor(
        private readonly prisma: PrismaService,
        private readonly otpRepo: OtpRepo,
        private readonly accountRepo: AccountRepo,
        private readonly resourceRepo: ResourceRepo,
        private readonly userRepo: UserRepo,
        private readonly tokenRepo: TokenRepo,
        private readonly notificationRepo: NotificationRepo,
        private readonly authentificationService: AuthentificationService,
        private readonly companyRepo: CompanyRepo,
        private readonly firebaseService: FirebaseService,
        private readonly platformSettings: PlatformSettingsService,
        private readonly referral: ReferralFeature,
        private readonly sms: SmsService,
    ) {}

    private async sendSmsCode(phoneNumber: string, code: string, purpose: 'account' | 'reset' | 'admin' = 'account'): Promise<void> {
        const content = purpose === 'reset'
            ? `Votre code de réinitialisation Maaleek est ${code}. Il expire dans 3 minutes. Ne le communiquez à personne.`
            : purpose === 'admin'
            ? `Code de connexion à la console Maaleek : ${code}. Il expire dans 5 minutes. Ne le communiquez à personne.`
            : `Votre code de validation maaleek est ${code}. Il expire dans 3 minutes. Ne le communiquez à personne.`;
        await this.sms.send(phoneNumber, content);
    }

    /** Retrouve un compte par numéro (même logique que la connexion). */
    private async resolveAccount(login: string, country_id: string): Promise<AccountModel | null> {
        let account = await this.accountRepo.fetchByLogin(login, country_id);
        if (account == null) {
            const user = await this.userRepo.findByNumber(login);
            if (user?.email) account = await this.accountRepo.fetchByIdentifiant(user.email);
        }
        return account;
    }

    /** Étape 1 — mot de passe oublié : envoie un code SMS de réinitialisation. */
    async forgotPassword(context: ForgotPasswordContext): Promise<ApiResponse<OtpDtm>> {
        try {
            const country: CountryModel | null = await this.resourceRepo.findCountry(context.country_id);
            if (country == null) {
                return ApiResponseUtil.error('Pays inexistant', 'Désole, le pays selectionné semble ne pas exister, merci de bien vouloir réessayer avec un autre pays .', 'not_found');
            }

            const account = await this.resolveAccount(context.login, context.country_id);
            if (account == null) {
                return ApiResponseUtil.error('Compte inexistant', 'Aucun compte n\'est associé à ce numéro, merci de vérifier votre saisie .', 'not_found');
            }
            if (account.locked) {
                return ApiResponseUtil.error('Compte bloqué', 'Votre compte est bloqué, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
            }

            const code = SharedUtil.generateOtp(4);
            const existing = await this.otpRepo.findAction(RESET_PASSWORD, 'waiting', context.login, context.country_id)
                ?? await this.otpRepo.findAction(RESET_PASSWORD, 'done', context.login, context.country_id);

            let otp: OtpModel;
            if (existing == null) {
                otp = { id: uuidv4(), type: RESET_PASSWORD, value: context.login, country_id: context.country_id, state: 'waiting', attempt: 1, code };
                await this.otpRepo.save(otp);
            } else {
                try {
                    otp = await this.otpRepo.toValidate(existing, code); // limite : 3 envois / jour
                } catch {
                    return ApiResponseUtil.error('Trop de tentatives', 'Vous avez atteint la limite d\'envoi de codes pour aujourd\'hui, merci de réessayer demain .', 'conflict');
                }
                if (otp.state !== 'waiting') {
                    otp.state = 'waiting';
                    otp = await this.otpRepo.save(otp);
                }
            }

            await this.sendSmsCode(`${country.code}${context.login}`, code, 'reset');

            return ApiResponseUtil.ok(OtpDtm.fromOtpDtm(otp), 'Code envoyé', 'Un code de réinitialisation vous a été envoyé par SMS .');
        } catch (e) {
            console.log(e);
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /**
     * Étape 3 — définit le nouveau mot de passe.
     * Exige un code `reset_password` validé (via `auth/validate-code`) depuis moins de 5 minutes.
     */
    async resetPassword(context: ResetPasswordContext): Promise<ApiResponse<string>> {
        try {
            const action = await this.otpRepo.findAction(RESET_PASSWORD, 'done', context.login, context.country_id);
            if (action == null) {
                return ApiResponseUtil.error('Vérification requise', 'Merci de valider le code reçu par SMS avant de définir un nouveau mot de passe .', 'not_found');
            }
            if (SharedUtil.isTimeUp(action.updated_at!, 5)) {
                await this.otpRepo.remove(action);
                return ApiResponseUtil.error('Temps écoulé', 'Le délai de réinitialisation est écoulé, merci de recommencer la procédure .', 'conflict');
            }

            const account = await this.resolveAccount(context.login, context.country_id);
            if (account == null) {
                return ApiResponseUtil.error('Compte inexistant', 'Aucun compte n\'est associé à ce numéro .', 'not_found');
            }
            if (account.locked) {
                return ApiResponseUtil.error('Compte bloqué', 'Votre compte est bloqué, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
            }

            const password = await this.authentificationService.hashPassword(context.password.trim());

            await this.prisma.$transaction(async (tx) => {
                await tx.account.update({ where: { id: account.id }, data: { password } });
                // Ferme les sessions ouvertes : l'ancien mot de passe ne doit plus donner accès.
                await tx.token.deleteMany({ where: { account_id: account.id } });
                await this.otpRepo.remove(action, tx);
                await this.notificationRepo.save({
                    id: uuidv4(),
                    account: account,
                    type: NotificationType.OTHER,
                    title: 'Mot de passe réinitialisé 🔐',
                    message: 'Votre mot de passe a été modifié. Si vous n\'êtes pas à l\'origine de cette action, contactez notre assistance.',
                }, tx);
            });

            return ApiResponseUtil.ok('', 'Mot de passe réinitialisé', 'Votre mot de passe a bien été modifié, vous pouvez vous connecter 🎉 .');
        } catch (e) {
            console.log(e);
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async validateCode(context: ValidateCodeContext): Promise<ApiResponse<OtpDtm>> {
        try {
            const action: OtpModel | null = await this.otpRepo.findAction(context.type, 'waiting', context.value, context.country_id);

            if (action == null) {
                return ApiResponseUtil.error('Aucune action trouvé', 'Vous n\'avez aucune validation en attente pour le moment, merci de reprendre la procédure .', 'not_found');
            }

            const time_up = SharedUtil.isTimeUp(action.updated_at!, 3);

            if (time_up) {
                await this.otpRepo.remove(action);
                return ApiResponseUtil.error('Temps écoulé', 'Le temps de validation est écoulé, merci de réessayer avec un nouveau code .', 'conflict');
            }

            if (action.code != context.code) {
                return ApiResponseUtil.error('Code Incorrect', 'Le code de validation soumis est incorrect, merci de réessayer avec un code valide .', 'conflict');
            }

            action.state = 'done';
            await this.otpRepo.save(action);

            return ApiResponseUtil.ok(OtpDtm.fromOtpDtm(action), 'Code validé', 'Votre code à été validé avec succès, merci de poursuivre votre procédure 🎉 .');

        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async initiated(context: InitiatedContext): Promise<ApiResponse<UserOrCodeDtm>> {
        let otp: OtpModel | null = null;

        try {
            const country: CountryModel | null = await this.resourceRepo.findCountry(context.country_id);

            if (country == null) {
                return ApiResponseUtil.error('Pays inexistant', 'Désole, le pays selectionné semble ne pas exister, merci de bien vouloir réessayer avec un autre pays .', 'not_found');
            }

            const account = await this.accountRepo.fetchByLogin(context.login, context.country_id);

            const find_user = await this.userRepo.findByNumber(context.login);

            console.log('find_user', find_user)

            if(find_user != null && account == null){
                const by_email = await this.accountRepo.fetchByIdentifiant(find_user.email!);
                if(by_email != null){
                    if (by_email.locked) {
                        return ApiResponseUtil.error('Compte bloqué', 'Votre compte est bloqué, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
                    }
                    by_email.status = "processing";
                    await this.accountRepo.save(by_email);

                    return ApiResponseUtil.ok(UserOrCodeDtm.fromUser(UserDtm.fromUserDtm(by_email.user)), 'Mot de passe requis', 'Bien 🎉, entez votre mon de passe .');
                }else{
                    return ApiResponseUtil.error('Conflit utilisateur', 'Désolé, mais votre numéro de téléphone semble ne pas être associé à un compte existant, merci de bien vouloir réessayer avec un autre numéro .', 'conflict');
                }
            }

            if (account == null) {
                if (!(await this.platformSettings.get()).registration_open) {
                    return ApiResponseUtil.error('Inscriptions fermées', 'Les nouvelles inscriptions sont momentanément suspendues, merci de réessayer plus tard .', 'conflict');
                }
                const action = await this.otpRepo.findAction('verified_number', 'waiting', context.login, context.country_id);
                const code = SharedUtil.generateOtp(4);
                const phoneNumber = `${country.code}${context.login}`;

                if (action == null) {
                    otp = { id: uuidv4(), type: 'verified_number', value: context.login, country_id: context.country_id, state: 'waiting', attempt: 1, code };
                    await this.otpRepo.save(otp);
                    await this.sendSmsCode(phoneNumber, code);

                    return ApiResponseUtil.ok(UserOrCodeDtm.fromCode(OtpDtm.fromOtpDtm(otp)), 'Code envoyé', 'Un code vous a été envoyé .');
                } else {
                    otp = await this.otpRepo.toValidate(action, code);
                    await this.sendSmsCode(phoneNumber, code);

                    return ApiResponseUtil.ok(UserOrCodeDtm.fromCode(OtpDtm.fromOtpDtm(otp)), 'Code envoyé', 'Un code vous a été envoyé .');
                }
            } else {
                if (account.locked) {
                    return ApiResponseUtil.error('Compte bloqué', 'Votre compte est bloqué, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
                }

                account.status = "processing";
                await this.accountRepo.save(account);

                return ApiResponseUtil.ok(UserOrCodeDtm.fromUser(UserDtm.fromUserDtm(account.user)), 'Mot de passe requis', 'Bien 🎉, entez votre mon de passe .');
            }

        } catch (e) {
            if (otp) {
                await this.otpRepo.remove(otp);
            }
            console.log(e)
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async signUp(context: SignUpContext): Promise<ApiResponse<AccountDtm>> {
        try {
            if (!(await this.platformSettings.get()).registration_open) {
                return ApiResponseUtil.error('Inscriptions fermées', 'Les nouvelles inscriptions sont momentanément suspendues, merci de réessayer plus tard .', 'conflict');
            }
            
            const entity: EntityModel | null = await this.resourceRepo.findEntityByCode('Customer');
            const country: CountryModel | null = await this.resourceRepo.findCountry(context.country_id);

            if (entity == null) {
                return ApiResponseUtil.error('Erreur interne', 'Une donnée indispensable à votre inscription est introuvable, merci de contactez l\'assistance si cela persiste .', 'not_found');
            }

            const action: OtpModel | null = await this.otpRepo.findAction('verified_number', 'done', context.login, context.country_id);

            if (action == null) {
                return ApiResponseUtil.error('Aucune action trouvé', 'Vous n\'avez aucune validation en attente pour le moment, merci de reprendre la procédure .', 'not_found');
            }

            const time_up = SharedUtil.isTimeUp(action.updated_at!, 5);

            if (time_up) {
                return ApiResponseUtil.error('Temps écoulé', 'Le temps d\'inscription est écoulé, merci de réessayer avec un nouveau code .', 'conflict');
            }

            const user: UserModel = { id: uuidv4(), civility: context.civility, name: context.name.trim(), surname: context.surname.trim(), number: context.login.trim() };
            const password = await this.authentificationService.hashPassword(context.password.trim());
            const accountId = uuidv4();
            const fcmToken = isRealFcmToken(context.fcm_token) ? context.fcm_token : detachedFcmToken(accountId);
            await releaseFcmToken(this.prisma, fcmToken, accountId);
            const account: AccountModel = { id: accountId, login: context.login, password, user, country: country!, entity, status: 'connected', fcm_token: fcmToken , register_in_app : true };

            const documentId = await this.firebaseService.toSave('business_card_trackings', {
                account: account.id,
                business_card: 10,
                business_card_received: 0,
                setup: { profil: false, business_card: false }
            });

            account.document_id = documentId;

            const token = await this.authentificationService.generateToken({
                id: account.id,
                name: account.user.name,
                surname: account.user.surname,
                number: account.user.number,
                entity: account.entity.libelle
            });
            const tokenModel: TokenModel = { id: uuidv4(), token, type: TOKEN_TYPE.app, account_id: account.id, expired_at: SharedUtil.addDaysToNow(1) };

            const saved = await this.prisma.$transaction(async (tx) => {
                const savedUser = await this.userRepo.save(user, tx);
                account.user = savedUser;
                const savedAccount = await this.accountRepo.save(account, tx);
                await this.tokenRepo.save(tokenModel, tx);
                await this.otpRepo.remove(action, tx);
                await this.notificationRepo.save({
                    id: uuidv4(),
                    account: savedAccount,
                    type: NotificationType.WELCOME,
                    title: "Merci d'avoir rejoint maaleek 🎉",
                    message: "Nous sommes ravis de vous compter parmi nous. Ensemble, construisons un réseau solide et inspirant !",
                }, tx);
                return savedAccount;
            },{
                timeout: 20000,
            });

            // Parrainage : carte du parrain offerte au filleul, cartes bonus pour le parrain.
            await this.referral.onSignUp(saved.id, context.referral_code);

            setTimeout(async () => {
                if (isRealFcmToken(account.fcm_token)) {
                    await this.firebaseService.toPush(
                        account.fcm_token,
                        "C'est parti 🚀",
                        "Super nouvelle 🎉 Vous avez déjà 10 cartes de visite prêtes à partager avec vos contacts .",
                    );
                }
            }, 5000);

            return ApiResponseUtil.ok({ ...AccountDtm.fromAccountDtm(saved), token, expired_at: tokenModel.expired_at }, 'Compte créer', 'Bienvenue 🎉, votre compte a été créé avec succès, accéder à votre espace .');

        } catch (e) {
            console.log(e)
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async signIn(context: SignInContext): Promise<ApiResponse<AccountDtm>> {
        let account = await this.accountRepo.fetchByLogin(context.login, context.country_id);

        const find_user = await this.userRepo.findByNumber(context.login);

        if (find_user == null && account == null) {
            return ApiResponseUtil.error('Compte inexistant', 'Votre compte n\'existe pas, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
        }

        if(find_user != null && account == null){
            account = await this.accountRepo.fetchByIdentifiant(find_user.email!);
        }

        if(account == null){
            return ApiResponseUtil.error('Compte inexistant', 'Votre compte n\'existe pas, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
        }

        if (account.locked) {
            return ApiResponseUtil.error('Compte bloqué', 'Votre compte est bloqué, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
        }

        const isValid = await this.authentificationService.comparePassword(context.password, account.password);

        if (!isValid) {
            return ApiResponseUtil.error('Accès réfusé', 'Le mot de passe fourni est incorrect, merci de réessayer avec le bon mot de passe .', 'conflict');
        }

        // Jeton FCM du téléphone utilisé : sans lui, aucune notification push n'arrive
        // (comptes créés depuis la console, changement de téléphone, réinstallation…).
        if (isRealFcmToken(context.fcm_token)) {
            await releaseFcmToken(this.prisma, context.fcm_token, account.id);
            account.fcm_token = context.fcm_token;
        }

        if(!account.register_in_app){
            const documentId = await this.firebaseService.toSave('business_card_trackings', {
                account: account.id,
                business_card: 10,
                business_card_received: 0,
                setup: { profil: false, business_card: false }
            });

            account.document_id = documentId;

            setTimeout(async () => {
                if (isRealFcmToken(account.fcm_token)) {
                    await this.firebaseService.toPush(
                        account.fcm_token,
                        "C'est parti 🚀",
                        "Super nouvelle 🎉 Vous avez déjà 10 cartes de visite prêtes à partager avec vos contacts .",
                    );
                }
            }, 5000);
            account.register_in_app = true;
        }

        const token = await this.authentificationService.generateToken({
            id: account.id,
            name: account.user.name,
            surname: account.user.surname,
            number: account.user.number,
            entity: account.entity.libelle
        });
        const tokenModel: TokenModel = { id: uuidv4(), token, type: TOKEN_TYPE.app, account_id: account.id, expired_at: SharedUtil.addDaysToNow(1) };

        account.status = "connected";

        const saved = await this.prisma.$transaction(async (tx) => {
            await this.tokenRepo.save(tokenModel, tx);
            await this.notificationRepo.save({
                    id: uuidv4(),
                    account: account,
                    type: NotificationType.WELCOME,
                    title: "Merci d'avoir rejoint maaleek 🎉",
                    message: "Nous sommes ravis de vous compter parmi nous. Ensemble, construisons un réseau solide et inspirant !",
                }, tx);
            return this.accountRepo.save(account, tx);
        });

        return ApiResponseUtil.ok({ ...AccountDtm.fromAccountDtm(saved), token, expired_at: tokenModel.expired_at }, 'Session active', 'Bien 🎉, bon retour parmis nous, votre espace n\'attendais que vous.');
    }

    async signInWeb(context: SignInWebContext): Promise<ApiResponse<any>> {
        const account = await this.accountRepo.fetchByIdentifiant(context.login);

        if (account == null) {
            return ApiResponseUtil.error('Compte inexistant', 'Votre compte n\'existe pas, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
        }

        if (account.locked) {
            return ApiResponseUtil.error('Compte bloqué', 'Votre compte est bloqué, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
        }

        let isValid = await this.authentificationService.comparePassword(context.password, account.password);

        // Mot de passe provisoire reçu par SMS (« mot de passe oublié ») : il remplace l'ancien.
        if (!isValid) {
            const pending = await this.prisma.account.findUnique({ where: { id: account.id }, select: { reset_password: true, reset_expires_at: true } });
            if (await this.matchesPending(context.password, pending)) {
                await this.prisma.account.update({ where: { id: account.id }, data: { password: pending!.reset_password!, reset_password: null, reset_expires_at: null } });
                account.password = pending!.reset_password!;
                isValid = true;
            }
        }

        if (!isValid) {
            return ApiResponseUtil.error('Accès réfusé', 'Le mot de passe fourni est incorrect, merci de réessayer avec le bon mot de passe .', 'conflict');
        }

        // Double authentification des administrateurs (activée depuis la console).
        if (account.entity.code === 'Manager' && (await this.platformSettings.get()).admin_two_factor) {
            const code = SharedUtil.generateOtp(6);
            await this.prisma.otp.upsert({
                where: { type_country_id_value: { type: ADMIN_2FA, country_id: account.country.id, value: account.id } },
                update: { code, state: 'waiting', attempt: 0 },
                create: { id: uuidv4(), type: ADMIN_2FA, country_id: account.country.id, value: account.id, code, state: 'waiting', attempt: 0 },
            });
            await this.sendSmsCode(`${account.country.code}${account.user.number}`, code, 'admin');
            const n = account.user.number;
            return ApiResponseUtil.ok(
                { two_factor_required: true, masked_number: `+${account.country.code} ••• ${n.slice(-2)}` },
                'Vérification requise',
                'Un code de connexion vous a été envoyé par SMS .',
            );
        }

        return this.openWebSession(account);
    }

    /** Étape 2 de la connexion console : vérification du code reçu par SMS. */
    async verifyWebTwoFactor(context: { login: string; code: string }): Promise<ApiResponse<any>> {
        const account = await this.accountRepo.fetchByIdentifiant(context.login);
        if (account == null || account.locked) {
            return ApiResponseUtil.error('Accès réfusé', 'Compte introuvable ou bloqué .', 'conflict');
        }
        const where = { type_country_id_value: { type: ADMIN_2FA, country_id: account.country.id, value: account.id } };
        const otp = await this.prisma.otp.findUnique({ where });
        if (otp == null || otp.state !== 'waiting') {
            return ApiResponseUtil.error('Code expiré', 'Reconnectez-vous pour recevoir un nouveau code .', 'conflict');
        }
        if (Date.now() - otp.updated_at.getTime() > ADMIN_2FA_TTL_MS || otp.attempt >= ADMIN_2FA_MAX_ATTEMPTS) {
            await this.prisma.otp.delete({ where });
            return ApiResponseUtil.error('Code expiré', 'Reconnectez-vous pour recevoir un nouveau code .', 'conflict');
        }
        if (otp.code !== (context.code ?? '').trim()) {
            await this.prisma.otp.update({ where, data: { attempt: { increment: 1 } } });
            return ApiResponseUtil.error('Code incorrect', 'Le code saisi est incorrect .', 'conflict');
        }
        await this.prisma.otp.delete({ where });
        return this.openWebSession(account);
    }

    private async openWebSession(account: AccountModel): Promise<ApiResponse<any>> {
        const token = await this.authentificationService.generateToken({
            id: account.id,
            name: account.user.name,
            surname: account.user.surname,
            number: account.user.number,
            entity: account.entity.libelle
        });
        const tokenModel: TokenModel = { id: uuidv4(), token, type: TOKEN_TYPE.app, account_id: account.id, expired_at: SharedUtil.addDaysToNow(1) };

        account.status = "connected";

        const saved = await this.prisma.$transaction(async (tx) => {
            await this.tokenRepo.save(tokenModel, tx);
            return this.accountRepo.save(account, tx);
        },{
                    timeout: 20000,
        });

        return ApiResponseUtil.ok({ ...AccountDtm.fromAccountDtm(saved), token, expired_at: tokenModel.expired_at }, 'Session active', 'Bien 🎉, bon retour parmis nous, votre espace n\'attendais que vous.');
    }

    async signOut(dtm: AccountDtm): Promise<ApiResponse<AccountDtm>> {
        const account = await this.accountRepo.fetchByLogin(dtm.login, dtm.country.id);

        if (account == null) {
            return ApiResponseUtil.error('Compte introuvable', 'Votre compte semble ne pas existé réessayer, et si le problème persiste, merci de bien vouloir contacter notre service pour assistance .', 'not_found');
        }

        if (account.status != 'connected') {
            return ApiResponseUtil.error('Session inactive', 'Vous n\'avez pas de session active jusqu\'a présent, nous ne pouvons donnez suite à votre requête .', 'unauthorized');
        }

        account.status = "unconnected";

        const saved = await this.prisma.$transaction(async (tx) => {
            const updatedAccount = await this.accountRepo.save(account, tx);
            await this.tokenRepo.remove(dtm.id, TOKEN_TYPE.app, tx);
            return updatedAccount;
        });

        return ApiResponseUtil.ok(AccountDtm.fromAccountDtm(saved), 'Session désactivée', 'Bye 👋, vous avez été deconnecté avec succès, au plaisir de vous revoir très bien sur maaleek .');
    }

    async signBusinessEntity(context: SignInWebContext): Promise<ApiResponse<CompanySessionDtm>> {
        const company = await this.companyRepo.findByEmail(context.login);

        if (company == null) {
            return ApiResponseUtil.error('Compte introuvable', 'Votre compte semble ne pas existé réessayer, et si le problème persiste, merci de bien vouloir contacter notre service pour assistance .', 'not_found');
        }

        if (company.locked) {
            return ApiResponseUtil.error('Compte bloqué', 'Votre compte est bloqué, merci de bien vouloir contacter notre service pour une vérification de votre identité .', 'conflict');
        }

        let isValid = await this.authentificationService.comparePassword(context.password, company.password);

        // Mot de passe provisoire reçu par SMS par le gérant : il remplace l'ancien.
        if (!isValid) {
            const pending = await this.prisma.company.findUnique({ where: { id: company.id }, select: { reset_password: true, reset_expires_at: true } });
            if (await this.matchesPending(context.password, pending)) {
                await this.prisma.company.update({ where: { id: company.id }, data: { password: pending!.reset_password!, reset_password: null, reset_expires_at: null } });
                isValid = true;
            }
        }

        if (!isValid) {
            return ApiResponseUtil.error('Accès réfusé', 'Le mot de passe fourni est incorrect, merci de réessayer avec le bon mot de passe .', 'conflict');
        }

        const token = await this.authentificationService.generateToken({
            id: company.account.id,
            name: company.account.user.name,
            surname: company.account.user.surname,
            number: company.account.user.number,
            entity: company.account.entity.libelle
        });
        const tokenModel: TokenModel = { id: uuidv4(), token, type: TOKEN_TYPE.business, account_id: company.account.id, expired_at: SharedUtil.addDaysToNow(1) };

        await this.tokenRepo.save(tokenModel);

        return ApiResponseUtil.ok({ ...CompanySessionDtm.fromCompanySessionDtm(company), token, expired_at: tokenModel.expired_at }, 'Session active', 'Bien 🎉, bon retour parmis nous, votre espace n\'attendais que vous.');
    }

    // ── Mot de passe oublié : espaces business et console ───────────

    /** Le mot de passe saisi correspond-il au mot de passe provisoire encore valable ? */
    private async matchesPending(plain: string, pending?: { reset_password: string | null; reset_expires_at: Date | null } | null): Promise<boolean> {
        if (!pending?.reset_password || !pending.reset_expires_at || pending.reset_expires_at.getTime() < Date.now()) return false;
        return this.authentificationService.comparePassword(plain, pending.reset_password);
    }

    private static readonly RESET_SENT = 'Si un compte correspond, un nouveau mot de passe vient d\'être envoyé par SMS au numéro enregistré .';

    /** Espace business : nouveau mot de passe envoyé par SMS au gérant de l'entreprise. */
    async businessForgotPassword(email: string): Promise<ApiResponse<any>> {
        try {
            const company = await this.companyRepo.findByEmail((email ?? '').trim());
            if (company == null || company.locked) {
                return ApiResponseUtil.ok({ sent: true }, 'Demande envoyée', AuthentificationFeature.RESET_SENT);
            }
            const state = await this.prisma.company.findUnique({ where: { id: company.id }, select: { reset_requested_at: true } });
            if (state?.reset_requested_at && Date.now() - state.reset_requested_at.getTime() < RESET_PASSWORD_COOLDOWN_MS) {
                return ApiResponseUtil.error('Patientez un instant', 'Un mot de passe vient déjà d\'être envoyé. Patientez 2 minutes avant une nouvelle demande .', 'conflict');
            }
            const manager = company.account;
            const plain = generateTempPassword();
            await this.prisma.company.update({
                where: { id: company.id },
                data: {
                    reset_password: await this.authentificationService.hashPassword(plain),
                    reset_expires_at: new Date(Date.now() + RESET_PASSWORD_TTL_MS),
                    reset_requested_at: new Date(),
                },
            });
            const sent = await this.sms.send(`${manager.country.code}${manager.user.number}`, businessResetSms({ company: company.name, email: company.email, password: plain }));
            if (!sent) {
                return ApiResponseUtil.error('SMS non envoyé', 'Le SMS n\'a pas pu être envoyé, réessayez dans quelques minutes .', 'internal_error');
            }
            return ApiResponseUtil.ok({ sent: true, masked_number: maskPhone(manager.country.code, manager.user.number) }, 'Mot de passe envoyé',
                `Un nouveau mot de passe a été envoyé par SMS au gérant (${maskPhone(manager.country.code, manager.user.number)}) .`);
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /** Console : nouveau mot de passe envoyé par SMS à l'administrateur. */
    async consoleForgotPassword(email: string): Promise<ApiResponse<any>> {
        try {
            const account = await this.accountRepo.fetchByIdentifiant((email ?? '').trim());
            if (account == null || account.locked || account.entity.code !== 'Manager') {
                return ApiResponseUtil.ok({ sent: true }, 'Demande envoyée', AuthentificationFeature.RESET_SENT);
            }
            const state = await this.prisma.account.findUnique({ where: { id: account.id }, select: { reset_requested_at: true } });
            if (state?.reset_requested_at && Date.now() - state.reset_requested_at.getTime() < RESET_PASSWORD_COOLDOWN_MS) {
                return ApiResponseUtil.error('Patientez un instant', 'Un mot de passe vient déjà d\'être envoyé. Patientez 2 minutes avant une nouvelle demande .', 'conflict');
            }
            const plain = generateTempPassword();
            await this.prisma.account.update({
                where: { id: account.id },
                data: {
                    reset_password: await this.authentificationService.hashPassword(plain),
                    reset_expires_at: new Date(Date.now() + RESET_PASSWORD_TTL_MS),
                    reset_requested_at: new Date(),
                },
            });
            const sent = await this.sms.send(`${account.country.code}${account.user.number}`, consoleResetSms({ password: plain }));
            if (!sent) {
                return ApiResponseUtil.error('SMS non envoyé', 'Le SMS n\'a pas pu être envoyé, réessayez dans quelques minutes .', 'internal_error');
            }
            return ApiResponseUtil.ok({ sent: true, masked_number: maskPhone(account.country.code, account.user.number) }, 'Mot de passe envoyé',
                `Un nouveau mot de passe a été envoyé par SMS (${maskPhone(account.country.code, account.user.number)}) .`);
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }
}
