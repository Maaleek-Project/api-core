import { Injectable } from "@nestjs/common";
import { GamificationFeature } from "src/app/features/shared/gamification.feature";
import { GamificationEventType } from "src/core/domain/gamification/gamification.catalog";
import { UpdateBusinessCardContext, UpdateCustomerContext, UpdatePasswordContext } from "src/app/context/setting.context";
import { AccountRepo } from "src/app/repo/account_repo";
import { BusinessCardRepo } from "src/app/repo/business_card_repo";
import { UserRepo } from "src/app/repo/user_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { BusinessCardDtm } from "src/core/domain/dtms/business_card.dtm";
import { AccountModel } from "src/core/domain/models/account.model";
import { BusinessCardModel } from "src/core/domain/models/business_card.model";
import { UserModel } from "src/core/domain/models/user.model";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { R2Service } from "src/core/services/r2.service";
import * as fs from 'fs';
import { FirebaseService } from "src/core/services/firebase.service";

@Injectable()
export class SettingFeature {

    constructor(
            private readonly accountRepo : AccountRepo,
            private readonly userRepo : UserRepo,
            private readonly businessCardRepo : BusinessCardRepo,
            private readonly authentificationService : AuthentificationService,
            private readonly r2Service: R2Service,
            private readonly firebaseService : FirebaseService,
            private readonly gamification : GamificationFeature,
        ) {}

    async updatePassword(accountDtm : AccountDtm, updatePasswordContext : UpdatePasswordContext) : Promise<ApiResponse<String>> {
        try {

            const account : AccountModel | null = await this.accountRepo.findById(accountDtm.id)

            if(account == null)
            {
                return ApiResponseUtil.error('Session inactive','Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .', 'unauthorized')
            }

            const isLastPassword : boolean = await this.authentificationService.comparePassword(updatePasswordContext.last_password, account.password);

            if(isLastPassword)
            {
                account.password = await this.authentificationService.hashPassword(updatePasswordContext.password);
                await this.accountRepo.save(account);

                return ApiResponseUtil.ok('Password updated 🎉 .','Mot de passe modifié', 'Votre mot de passe a belle et bien été mis à jour .');
            }
            else{
                return ApiResponseUtil.error('Ancien de mot passe erroné','Désolé, l\'ancien mot de passe fourni n\'est pas correct, merci de bien vouloir réessayer avec le bon .', 'conflict')
            }

        }catch(e){
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async updateCustomerInfo(accountDtm : AccountDtm, updateCustomerContext : UpdateCustomerContext, file?: Express.Multer.File) : Promise<ApiResponse<AccountDtm>> {
        try {

            const user : UserModel | null = await this.userRepo.findById(accountDtm.user.id)

            if(user == null)
            {
                return ApiResponseUtil.error('Session inactive','Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .', 'unauthorized')
            }

            // La photo est facultative : l'utilisateur peut modifier son identité
            // sans renvoyer d'avatar.
            if (file) {
                const buffer = fs.readFileSync(file.path);
                const folder = "maaleek/avatars";

                await this.r2Service.uploadFile(
                    file.filename,
                    buffer,
                    file.mimetype,
                    folder
                );

                if (user.picture &&  user.picture.trim() !== "" &&  user.picture !== `${folder}/${file.filename}`) {
                    await this.r2Service.deleteFile(user.picture);
                }

                user.picture = `${folder}/${file.filename}`;
            }

            user.civility = updateCustomerContext.civility
            user.name = updateCustomerContext.name
            user.surname = updateCustomerContext.surname
            if (updateCustomerContext.birthdate !== undefined) {
                // Stockée à midi UTC pour éviter tout décalage de jour.
                user.birthdate = updateCustomerContext.birthdate === ''
                    ? (null as unknown as Date) // null = effacement côté Prisma
                    : new Date(`${updateCustomerContext.birthdate.slice(0, 10)}T12:00:00Z`)
            }

            await this.userRepo.save(user)

            const account = await this.accountRepo.findById(accountDtm.id) as AccountModel;

            const collection = await this.firebaseService.get('business_card_trackings', account.document_id!)

            // L'étape « profil » est validée dès qu'une photo est en place.
            if(collection != null && user.picture && user.picture.trim() !== ""){
                if(!collection.setup.profil){
                    await this.firebaseService.update('business_card_trackings', account.document_id!, {
                        setup : {profil : true , business_card : collection.setup.business_card}
                    })
                }
            }

            

            return ApiResponseUtil.ok(AccountDtm.fromAccountDtm(account),'Profil mis à jour', 'Vos informations de profil ont belle et bien été mis à jour . .')

        }catch(e){
            console.log("***************************************************************************")
            console.log("Erreur lors de la mise à jour des informations du client :", e);
            console.log(e)
            console.log("***************************************************************************")
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async updateBusinessCardInfo(accountDtm : AccountDtm, context : UpdateBusinessCardContext) : Promise<ApiResponse<BusinessCardDtm>> {
        try {

                const user : UserModel | null = await this.userRepo.findById(accountDtm.user.id)

                if(user == null)
                {
                    return ApiResponseUtil.error('Session inactive','Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .', 'unauthorized')
                }

                const businessCard : BusinessCardModel | null = await this.businessCardRepo.findByEmailOrNumber(context.email, context.number)

                if(businessCard != null && businessCard.user.id != user.id)
                {
                    return ApiResponseUtil.error('Coordonnées existant','Désolé, les coordonnées sont déjà utilisées par une tiers personne, merci de bien vouloir réessayer .', 'conflict')
                }

                const userBusinessCard : BusinessCardModel | null = await this.businessCardRepo.findByUserId(user.id)

                if(userBusinessCard == null)
                {
                    return ApiResponseUtil.error('Carte inexistant','Désolé, vous n\'avez pas de carte de visite, merci de bien vouloir réessayer .', 'not_found')
                }

                userBusinessCard.email = context.email;
                userBusinessCard.number = context.number;
                userBusinessCard.job = context.job;
                if (context.secondary_number !== undefined) {
                    userBusinessCard.secondary_number = context.secondary_number?.trim() || null;
                }

                // Liens optionnels : on ne remplace que les champs explicitement fournis
                const existing = userBusinessCard.social_networks ?? [];
                userBusinessCard.social_networks = [
                    context.linkedin_link  !== undefined ? context.linkedin_link  : (existing[0] ?? ''),
                    context.portfolio_link !== undefined ? context.portfolio_link : (existing[1] ?? ''),
                    context.facebook_link  !== undefined ? context.facebook_link  : (existing[2] ?? ''),
                ];
                
                await this.businessCardRepo.save(userBusinessCard)

                const account = await this.accountRepo.findById(accountDtm.id) as AccountModel;


                const collection = await this.firebaseService.get('business_card_trackings', account.document_id!)

                if(collection != null){
                    if(!collection.setup.business_card){
                        await this.firebaseService.update('business_card_trackings', account.document_id!, {
                            setup : {profil : collection.setup.profil , business_card : true}
                        })
                    }
                }

                // Gamification : badge « Identité » à la première configuration de la carte.
                await this.gamification.track(account.id, GamificationEventType.PROFILE_CREATED, undefined, 'business_card');

                return ApiResponseUtil.ok(BusinessCardDtm.fromBusinessCardDtm(userBusinessCard),'Carte configurée','Vos informations relatives à la carte de visite ont été mises à jour 🎉 .');


        }catch(e){
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async userBusinessCard(accountDtm : AccountDtm) : Promise<ApiResponse<BusinessCardDtm>> {
        try {

            const user : UserModel | null = await this.userRepo.findById(accountDtm.user.id)

            if(user == null)
            {
                return ApiResponseUtil.error('Session inactive','Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .', 'unauthorized')
            }

            const businessCard : BusinessCardModel | null = await this.businessCardRepo.findByUserId(user.id)

            if(businessCard == null)
            {
                return ApiResponseUtil.error('Carte inexistant','Désolé, vous n\'avez pas de carte de visite, merci de bien vouloir réessayer .', 'not_found')
            }

            return ApiResponseUtil.ok(BusinessCardDtm.fromBusinessCardDtm(businessCard),'','Votre carte de visite 🎉 .');

        }catch(e){
            return ApiResponseUtil.error('Erreur interne','Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

}