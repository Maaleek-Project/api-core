import { isRealFcmToken } from "src/core/domain/network/company_move";
import { releaseFcmToken } from "src/core/services/fcm_token";
import { Injectable } from "@nestjs/common";
import { GamificationFeature } from "src/app/features/shared/gamification.feature";
import { GamificationEventType } from "src/core/domain/gamification/gamification.catalog";
import { ExchangeRequestStatus, NotificationType } from "@prisma/client";
import { ExchangeRequestContext, ExchangeResponseContext, ReciprocalExchangeContext, RefreshTokenContext, TouchBusinessCardContext } from "src/app/context/main.context";
import { AccountRepo } from "src/app/repo/account_repo";
import { BusinessCardRepo } from "src/app/repo/business_card_repo";
import { ExchangeRequestRepo } from "src/app/repo/exchange_request_repo";
import { NotificationRepo } from "src/app/repo/notification_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { BusinessCardDtm } from "src/core/domain/dtms/business_card.dtm";
import { NotificationDtm } from "src/core/domain/dtms/notification.dtm";
import { AccountModel } from "src/core/domain/models/account.model";
import { BusinessCardModel } from "src/core/domain/models/business_card.model";
import { ExchangeRequestModel } from "src/core/domain/models/exchange_request.model";
import { FirebaseService } from "src/core/services/firebase.service";
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from "src/prisma.service";
import { CompanyRepo } from "src/app/repo/company_repo";
import { CompanyKPIDtm } from "src/core/domain/dtms/company_kpi.dtm";
import { CompanyDtm } from "src/core/domain/dtms/company.dtm";
import { SubscriberRepo } from "src/app/repo/subscriber_repo";
import { CompanyModel } from "src/core/domain/models/company.model";
import { BusinessCardViewRepo } from "src/app/repo/business_card_view_repo";

@Injectable()
export class MainFeature {

    constructor(
        private readonly prisma: PrismaService,
        private readonly notificationRepo: NotificationRepo,
        private readonly accountRepo: AccountRepo,
        private readonly exchangeRequestRepo: ExchangeRequestRepo,
        private readonly firebaseService: FirebaseService,
        private readonly businessCardRepo: BusinessCardRepo,
        private readonly companyRepo: CompanyRepo,
        private readonly subscriberRepo: SubscriberRepo,
        private readonly businessCardViewRepo: BusinessCardViewRepo,
        private readonly gamification: GamificationFeature,
    ) {}

    /** Prénom d'usage pour les messages (« [Prénom] » des notifications). */
    private static firstName(account: AccountModel): string {
        const first = (account.user.surname ?? '').trim().split(/\s+/)[0];
        return first || account.user.name;
    }

    async userNotifications(account: AccountDtm): Promise<ApiResponse<NotificationDtm[]>> {
        const notifications = await this.notificationRepo.findByAccount(account.id);
        return ApiResponseUtil.ok(notifications.map(NotificationDtm.fromNotificationDtm), '', 'Notifications listed 🎉 .');
    }

    async deleteNotification(account: AccountDtm, notificationId: string): Promise<ApiResponse<String>> {
        try {
            const notification = await this.notificationRepo.findById(notificationId, account.id);

            if (notification == null) {
                return ApiResponseUtil.error('Notification inexistante', 'Désolé, cette notification semble ne pas exister, merci de bien vouloir réessayer .', 'not_found');
            }

            await this.notificationRepo.remove(notification);

            return ApiResponseUtil.ok("", 'Notification supprimée', 'Votre notification a bien été supprimée .');

        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async deleteAllNotifications(account: AccountDtm): Promise<ApiResponse<number>> {
        try {
            const count = await this.notificationRepo.removeAllByAccount(account.id);
            return ApiResponseUtil.ok(count, 'Notifications supprimées', 'Toutes vos notifications ont bien été supprimées .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async readedNotification(account: AccountDtm, notificationId: string): Promise<ApiResponse<String>> {
        try {
            const notification = await this.notificationRepo.findById(notificationId, account.id);

            if (notification == null) {
                return ApiResponseUtil.error('Notification inexistante', 'Désolé, cette notification semble ne pas exister, merci de bien vouloir réessayer .', 'not_found');
            }

            await this.notificationRepo.readed(notification);

            return ApiResponseUtil.ok("", 'Notification lue', 'Votre notification a bien été marquée comme lue .');

        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async exchangeRequest(context: ExchangeRequestContext): Promise<ApiResponse<AccountDtm>> {
        try {
            const [sender, recipient] = await Promise.all([
                this.accountRepo.findById(context.request_sender_id),
                this.accountRepo.findById(context.request_recipient_id),
            ]);

            if (sender == null || recipient == null) {
                return ApiResponseUtil.error('Session inactive', 'Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .', 'unauthorized');
            }

            if (context.request_recipient_id == context.request_sender_id) {
                return ApiResponseUtil.error('Même Identité', 'Désolé, vous ne pouvez pas envoyer une demande de carte à vous-même .', 'conflict');
            }

            const existingRequest : ExchangeRequestModel | null = await this.exchangeRequestRepo.findRequest(sender, recipient);

            console.log("############ EXISTING REQUEST ############")
            console.log(existingRequest)
            console.log("############ EXISTING REQUEST ############")

            if(existingRequest != null && existingRequest.status == ExchangeRequestStatus.WAITING){
                return ApiResponseUtil.error('Demande déjà envoyé', 'Désolé, vous avez déjà envoyé une demande de carte à cette personne .', 'conflict');
            }

            const exchange: ExchangeRequestModel = {
                id: uuidv4(),
                sender,
                recipient,
                status: ExchangeRequestStatus.WAITING
            };

            await this.exchangeRequestRepo.save(exchange);

            await this.firebaseService.toSave('exchange_requests', {
                exchange: { exchange_id: exchange.id, sender: sender.id, recipient: recipient.id, created_at: new Date() },
                user: { name: recipient.user.name, surname: recipient.user.surname, civility: recipient.user.civility, avatar: recipient.user.picture }
            });

            await this.firebaseService.toPush(sender.fcm_token, 'Demande de carte 🎉', 'Vous avez reçu une demande de carte, merci de bien vouloir accepter ou refuser la demande .');

            return ApiResponseUtil.ok(AccountDtm.fromAccountDtm(sender), 'Demande d\'échange envoyée', 'Votre demande d\'échange a bien été envoyée, vous serez notifié dès que votre demande sera acceptée .');

        } catch (e) {
            return ApiResponseUtil.error('Carte déjà réçu', 'Désolé, vous avez déjà réçu la carte de cette personne .', 'internal_error');
        }
    }

    async refreshToken(accountDtm: AccountDtm, context: RefreshTokenContext): Promise<ApiResponse<String>> {
        try {
            const account: AccountModel | null = await this.accountRepo.findById(accountDtm.id);

            if (account == null) {
                return ApiResponseUtil.error('Session inactive', 'Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .', 'unauthorized');
            }

            if (!isRealFcmToken(context.refresh_token)) {
                return ApiResponseUtil.error('Jeton invalide', 'Jeton de notification invalide .', 'bad_request');
            }
            if (account.fcm_token !== context.refresh_token) {
                await releaseFcmToken(this.prisma, context.refresh_token, account.id);
                account.fcm_token = context.refresh_token;
                await this.accountRepo.save(account);
            }

            return ApiResponseUtil.ok("", 'Token refreshed', 'Votre token a bien été actualisé .');

        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async responseExchangeRequest(accountDtm: AccountDtm, context: ExchangeResponseContext): Promise<ApiResponse<String>> {
        try {
            const account: AccountModel | null = await this.accountRepo.findById(accountDtm.id);

            if (account == null) {
                return ApiResponseUtil.error('Session inactive', 'Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .', 'unauthorized');
            }

            const exchangeRequest: ExchangeRequestModel | null = await this.exchangeRequestRepo.findById(context.exchange_id);

            if (exchangeRequest == null) {
                return ApiResponseUtil.error('Demande inexistante', 'Désolé, cette demande de carte semble ne pas exister, merci de bien vouloir réessayer .', 'not_found');
            }

            if (exchangeRequest.sender.id != account.id || exchangeRequest.recipient.id != context.request_recipient_id) {
                return ApiResponseUtil.error('Demande invalide', 'Désolé, cette demande de carte semble ne pas exister, merci de bien vouloir réessayer .', 'not_found');
            }

            exchangeRequest.status = context.response ? ExchangeRequestStatus.ACCEPTED : ExchangeRequestStatus.REJECTED;

            const recipient: AccountModel = await this.accountRepo.findById(exchangeRequest.recipient.id) as AccountModel;
            const sender: AccountModel = await this.accountRepo.findById(exchangeRequest.sender.id) as AccountModel;

            await this.prisma.$transaction(async (tx) => {
                await this.exchangeRequestRepo.save(exchangeRequest, tx);
                await this.notificationRepo.save({
                    id: uuidv4(),
                    account: recipient,
                    title: context.response ? '🤝 Connexion confirmée !' : 'Reception de Carte refusée 😔',
                    message: context.response
                        ? MainFeature.firstName(account) + ' fait maintenant partie de votre réseau. Gardez le lien !'
                        : 'Désolé, une demande d\'accès à une carte de visite vous a été refusée par ' + account.user.civility + ' ' + account.user.name,
                    type: context.response ? NotificationType.APPROVAL : NotificationType.REJECTED,
                }, tx);
            });

            if(context.response){
                const tracking_recipient = await this.firebaseService.get('business_card_trackings', recipient.document_id!);
                if(tracking_recipient != null){
                    await this.firebaseService.update('business_card_trackings', recipient.document_id!, {
                            ...tracking_recipient,
                            // business_card          : (tracking_recipient.setup.business_card          ?? 0) - 1,
                            business_card_received : (tracking_recipient.business_card_received ?? 0) + 1,
                    });
                }
                const tracking_sender = await this.firebaseService.get('business_card_trackings', sender.document_id!);
                if(tracking_sender != null){
                    await this.firebaseService.update('business_card_trackings', sender.document_id!, {
                            ...tracking_sender,
                            business_card          : (tracking_sender.business_card          ?? 0) - 1,
                            // business_card_received : (tracking_sender.setup.business_card_received ?? 0) + 1,
                    });
                }
            }

            await this.firebaseService.toPush(
                recipient.fcm_token,
                context.response ? '💌 Une nouvelle carte pour vous !' : 'Carte refusée ❌',
                context.response
                    ? MainFeature.firstName(account) + ' vient de partager sa carte avec vous. Découvrez votre nouveau contact.'
                    : 'Votre demande d\'accès à une carte de visite n\'a pas abouti.',
            );
            await this.firebaseService.toDelete('exchange_requests', context.document_id);

            if (context.response) {
                // Gamification : partage réussi pour le titulaire, nouveau contact pour le demandeur.
                await this.gamification.track(sender.id, GamificationEventType.CARD_SHARED, recipient.id, 'exchange');
                await this.gamification.track(recipient.id, GamificationEventType.CARD_RECEIVED, sender.id, 'exchange');
                await this.gamification.track(recipient.id, GamificationEventType.CONTACT_SAVED, sender.id, 'exchange');
                return ApiResponseUtil.ok("", '🚀 C\'est envoyé !', 'Votre carte est en route. Une nouvelle connexion est peut-être en train de naître.');
            }

            return ApiResponseUtil.ok("", 'Demande d\'échange répondue', 'Votre demande d\'échange a bien été répondue .');

        } catch (e) {
            console.log(e)
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /**
     * Échange réciproque : A vient d'accepter que B (qui a scanné son QR) reçoive
     * sa carte. Si A souhaite aussi la carte de B, on crée directement la ligne
     * inverse (sender = B, recipient = A) au statut ACCEPTED.
     * Si A refuse, l'application n'appelle pas cette route : aucune ligne créée.
     */
    async reciprocalExchange(accountDtm: AccountDtm, context: ReciprocalExchangeContext): Promise<ApiResponse<String>> {
        try {
            const account: AccountModel | null = await this.accountRepo.findById(accountDtm.id);
            if (account == null) {
                return ApiResponseUtil.error('Session inactive', 'Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .', 'unauthorized');
            }

            // L'échange d'origine doit appartenir à l'utilisateur et avoir été accepté.
            const original: ExchangeRequestModel | null = await this.exchangeRequestRepo.findById(context.exchange_id);
            if (original == null || original.sender.id != account.id || original.status != ExchangeRequestStatus.ACCEPTED) {
                return ApiResponseUtil.error('Échange invalide', 'Désolé, cet échange de carte est introuvable ou n\'a pas encore été accepté .', 'not_found');
            }

            const counterpart: AccountModel | null = await this.accountRepo.findById(original.recipient.id);
            if (counterpart == null) {
                return ApiResponseUtil.error('Compte inexistant', 'Désolé, le compte de cette personne semble ne plus exister .', 'not_found');
            }

            // Ligne inverse : la carte de B (sender) va vers A (recipient).
            const existing: ExchangeRequestModel | null = await this.exchangeRequestRepo.findRequest(counterpart, account);
            if (existing != null && existing.status == ExchangeRequestStatus.ACCEPTED) {
                return ApiResponseUtil.ok("", 'Carte déjà reçue', 'Cette carte de visite fait déjà partie de votre réseau .');
            }

            const reciprocal: ExchangeRequestModel = {
                id: existing?.id ?? uuidv4(),
                sender: counterpart,
                recipient: account,
                status: ExchangeRequestStatus.ACCEPTED,
            };

            await this.prisma.$transaction(async (tx) => {
                await this.exchangeRequestRepo.save(reciprocal, tx);
                await this.notificationRepo.save({
                    id: uuidv4(),
                    account: counterpart,
                    title: 'Échange de cartes 🤝',
                    message: account.user.civility + ' ' + account.user.name + ' a également ajouté votre carte de visite à son réseau .',
                    type: NotificationType.OTHER,
                }, tx);
            });

            // Compteurs Firestore : même logique que l'acceptation classique.
            const trackingReceiver = await this.firebaseService.get('business_card_trackings', account.document_id!);
            if (trackingReceiver != null) {
                await this.firebaseService.update('business_card_trackings', account.document_id!, {
                    ...trackingReceiver,
                    business_card_received: (trackingReceiver.business_card_received ?? 0) + 1,
                });
            }
            const trackingOwner = await this.firebaseService.get('business_card_trackings', counterpart.document_id!);
            if (trackingOwner != null) {
                await this.firebaseService.update('business_card_trackings', counterpart.document_id!, {
                    ...trackingOwner,
                    business_card: (trackingOwner.business_card ?? 0) - 1,
                });
            }

            if (counterpart.fcm_token) {
                await this.firebaseService.toPush(
                    counterpart.fcm_token,
                    'Échange de cartes 🤝',
                    account.user.civility + ' ' + account.user.name + ' a aussi ajouté votre carte à son réseau .',
                );
            }

            await this.gamification.track(account.id, GamificationEventType.CARD_RECEIVED, counterpart.id, 'reciprocal');
            await this.gamification.track(account.id, GamificationEventType.CONTACT_SAVED, counterpart.id, 'reciprocal');
            await this.gamification.track(counterpart.id, GamificationEventType.CARD_SHARED, account.id, 'reciprocal');

            return ApiResponseUtil.ok("", '🤝 Votre réseau s\'agrandit !', MainFeature.firstName(counterpart) + ' vient de rejoindre vos contacts. Gardez le lien !');

        } catch (e) {
            console.log(e);
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async businessCardReceived(accountDtm: AccountDtm): Promise<ApiResponse<BusinessCardDtm[]>> {
        try {
            const account: AccountModel | null = await this.accountRepo.findById(accountDtm.id);

            if (account == null) {
                return ApiResponseUtil.error('Session inactive', 'Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .', 'unauthorized');
            }

            const senders: ExchangeRequestModel[] = await this.exchangeRequestRepo.findByRecipient(account.id);
            const ids = senders.map(sender => sender.sender.user.id);
            const businessCards: BusinessCardModel[] = await this.businessCardRepo.haveTheBusinessCardsReceived(ids);

            return ApiResponseUtil.ok(businessCards.map(BusinessCardDtm.fromBusinessCardDtm), '', 'Liste de cartes de visite reçues 🎉 .');

        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }


    async touchBusinessCard(toucher: AccountDtm, context: TouchBusinessCardContext): Promise<ApiResponse<string>> {
        try {
            // On évite qu'un utilisateur se notifie lui-même
            if (toucher.user.id === context.card_owner_account_id) {
                return ApiResponseUtil.ok('', '', 'Carte consultée .');
            }

            const cardOwner: AccountModel | null = await this.accountRepo.findByUserId(context.card_owner_account_id);

            if (cardOwner == null) {
                return ApiResponseUtil.error('Compte introuvable', 'Le propriétaire de la carte est introuvable .', 'not_found');
            }

            const title   = 'Carte consultée 👀';
            const message = `${toucher.user.civility} ${toucher.user.name} ${toucher.user.surname} vient de consulter votre carte de visite .`;

            // Récupération de la business card du propriétaire pour l'enregistrement de la vue
            const businessCard = await this.businessCardRepo.findByUserId(cardOwner.user.id);

            // Notification DB + push FCM + vue en base en parallèle
            await Promise.all([
                this.notificationRepo.save({
                    id      : uuidv4(),
                    account : cardOwner,
                    title,
                    message,
                    type    : NotificationType.OTHER,
                }),
                this.firebaseService.toPush(cardOwner.fcm_token, title, message),
                ...(businessCard ? [
                    this.businessCardViewRepo.save({
                        id              : uuidv4(),
                        viewer_id       : toucher.id,
                        business_card_id: businessCard.id,
                    }),
                ] : []),
            ]);

            // Incrément du compteur Firebase
            if (cardOwner.document_id) {
                const tracking = await this.firebaseService.get('business_card_trackings', cardOwner.document_id);
                if (tracking != null) {
                    await this.firebaseService.update('business_card_trackings', cardOwner.document_id, {
                        setup: {
                            ...tracking.setup,
                            business_card_touched: (tracking.setup.business_card_touched ?? 0) + 1,
                        },
                    });
                }
            }

            return ApiResponseUtil.ok('', '', 'Carte consultée, notification envoyée .');

        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async companyListing(account: AccountDtm): Promise<ApiResponse<CompanyKPIDtm[]>> {
        const companies = await this.companyRepo.findAllCompanies();
        const filtered = companies.filter(company => company.locked == false);
        const mapping = filtered.map(company => CompanyDtm.fromCompanyDtm(company));
        return ApiResponseUtil.ok(mapping.map(company => CompanyKPIDtm.fromCompanyKPIDtm(company, account.user.id)), '', 'Liste des entreprises .');
    }

    /**
     * Abonnement via le QR code de l'entreprise (espace business).
     * Idempotent : scanner plusieurs fois ne désabonne jamais.
     */
    async companySubscribe(account: AccountDtm, company_id : string): Promise<ApiResponse<CompanyKPIDtm & { already_subscribed: boolean }>> {
        try {
            const company = await this.companyRepo.findCompany(company_id);
            if (company == null || company.locked) {
                return ApiResponseUtil.error('Entreprise introuvable', 'Ce QR code ne correspond à aucune entreprise active sur Maaleek .', 'not_found');
            }

            const current = await this.subscriberRepo.findByUserId(account.user.id, company_id);
            const already = current?.is_subscribed === true;
            if (!already) {
                await this.subscriberRepo.setSubscription(account.user.id, company_id, true);
            }

            const refreshed = await this.companyRepo.findCompany(company_id) as CompanyModel;
            const kpi = CompanyKPIDtm.fromCompanyKPIDtm(CompanyDtm.fromCompanyDtm(refreshed), account.user.id);
            kpi.current_user_is_already_subscribed = true;

            const title = already ? 'Déjà abonné' : 'Abonnement confirmé 🎉';
            const message = already
                ? `Vous suivez déjà ${company.name} .`
                : `Vous suivez désormais ${company.name} : ses actualités apparaîtront dans votre fil .`;
            return ApiResponseUtil.ok({ ...kpi, already_subscribed: already }, title, message);
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async companyToggleSubscription(account: AccountDtm, company_id : string): Promise<ApiResponse<CompanyKPIDtm>> {
        try{
            const company = await this.companyRepo.findCompany(company_id);
            if(company == null){
                return ApiResponseUtil.error('Entreprise inexistante', 'L\'entreprise n\'existe pas, merci de bien vouloir réessayer .', 'not_found');
            }
            const current = await this.subscriberRepo.findByUserId(account.user.id , company_id);
            const next = !(current?.is_subscribed ?? false);
            await this.subscriberRepo.setSubscription(account.user.id, company_id, next);

            // On relit l'entreprise APRÈS l'écriture : la réponse reflète l'état réel
            // (auparavant le 1er abonnement renvoyait « non suivi » et l'app revenait en arrière).
            const refreshed = await this.companyRepo.findCompany(company_id) as CompanyModel;
            const kpi = CompanyKPIDtm.fromCompanyKPIDtm(CompanyDtm.fromCompanyDtm(refreshed), account.user.id);
            kpi.current_user_is_already_subscribed = next;

            const message = next ? 'Vous suivez désormais cette entreprise .' : 'Vous ne suivez plus cette entreprise .';
            return ApiResponseUtil.ok(kpi, message, message);
        
        }catch(e){
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }
}
