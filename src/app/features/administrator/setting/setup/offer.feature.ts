import { Injectable } from "@nestjs/common";
import { CreateOfferContext, UpdateOfferContext } from "src/app/context/setup.context";
import { OfferRepo } from "src/app/repo/offer_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { OfferDtm } from "src/core/domain/dtms/offer.dtm";
import { OfferModel } from "src/core/domain/models/offer.model";
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class OfferFeature {

    constructor(
        private readonly offerRepo : OfferRepo,
    ) {}


    async getOffers() : Promise<ApiResponse<OfferDtm[]>> {
        const offers = await this.offerRepo.findAll();
        return ApiResponseUtil.ok(offers.map(OfferDtm.fromOfferDtm), '', 'List of offers retrieved 🎉 .');
    }

    async createOffer(context : CreateOfferContext) : Promise<ApiResponse<OfferDtm>> {
        try{

            const searching : OfferModel | null = await this.offerRepo.searching(context.libelle, context.code);

            if(searching != null)
            {
                return ApiResponseUtil.error('','Offer already exists .', 'conflict');
            }

            const offer : OfferModel = { id : uuidv4(), libelle : context.libelle, sharing_number : parseInt(context.shared_number), code : context.code , badge_color : context.badge_color , periodicity : parseInt(context.periodicity), price : parseInt(context.price), description : context.description };

            const saved = await this.offerRepo.save(offer);

            return ApiResponseUtil.ok(OfferDtm.fromOfferDtm(saved),'', 'Offer created 🎉 .');

        }catch(e){
            return ApiResponseUtil.error('',"Failed to create offer .", "internal_error");
        }

    }

    /**
     * Modification d'un forfait. Le code reste unique ; les cartes déjà rattachées
     * au forfait suivent automatiquement ses nouvelles valeurs.
     */
    async updateOffer(offer_id : string, context : UpdateOfferContext) : Promise<ApiResponse<OfferDtm>> {
        try {
            const offer = await this.offerRepo.findOffer(offer_id);
            if (offer == null) return ApiResponseUtil.error('Forfait introuvable', 'Ce forfait n\'existe pas .', 'not_found');

            const libelle = context.libelle?.trim();
            const code = context.code?.trim();
            if (libelle !== undefined && !libelle) return ApiResponseUtil.error('Libellé requis', 'Le libellé ne peut pas être vide .', 'bad_request');
            if (code !== undefined && !code) return ApiResponseUtil.error('Code requis', 'Le code ne peut pas être vide .', 'bad_request');
            if ((libelle && libelle !== offer.libelle) || (code && code !== offer.code)) {
                const other = await this.offerRepo.findConflict(offer.id, libelle ?? offer.libelle, code ?? offer.code);
                if (other != null) {
                    return ApiResponseUtil.error('Forfait existant', 'Un autre forfait utilise déjà ce libellé ou ce code .', 'conflict');
                }
            }

            if (libelle) offer.libelle = libelle;
            if (code) offer.code = code;
            if (context.shared_number !== undefined) offer.sharing_number = parseInt(context.shared_number, 10);
            if (context.periodicity !== undefined) offer.periodicity = parseInt(context.periodicity, 10);
            if (context.price !== undefined) offer.price = parseFloat(context.price);
            if (context.badge_color !== undefined && context.badge_color.trim()) offer.badge_color = context.badge_color.trim();
            if (context.description !== undefined) offer.description = context.description.trim();

            const saved = await this.offerRepo.save(offer);
            return ApiResponseUtil.ok(OfferDtm.fromOfferDtm(saved), 'Forfait mis à jour', `Le forfait « ${saved.libelle} » a été modifié .`);
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Impossible de modifier ce forfait .', 'internal_error');
        }
    }

    async toogleOfferStatus(offer_id : string) : Promise<ApiResponse<OfferDtm>> {
        try{
            const offer = await this.offerRepo.findOffer(offer_id);
            if(offer == null)
            {
                return ApiResponseUtil.error('Offer not found','This offer does not exist. Please try again with a different offer .', 'not_found');
            }

            offer.is_active = !offer.is_active;

            await this.offerRepo.save(offer);

            return ApiResponseUtil.ok(OfferDtm.fromOfferDtm(offer), offer.is_active ? 'Offer activated' : 'Offer deactivated', 'This offer was ' + (offer.is_active ? 'activated' : 'deactivated') + ' successfully .');
        }catch(e){
            return ApiResponseUtil.error('Internal error','An unexpected error occurred, please try again .', 'internal_error');
        }
    }
}