import { BusinessCardModel } from "../models/business_card.model";
import { CompanyModel } from "../models/company.model";
import { CardDesign, normalizeCardDesign } from "../card/card_design";
import { UserDtm } from "./user.dtm";

/**
 * Entreprise rattachée à une carte (employé en poste).
 * Liste blanche explicite : on ne renvoie jamais la ligne brute (mot de passe, etc.).
 */
export interface BusinessCardCompanyDtm {
    id : string;
    name : string;
    number : string;
    email : string;
    address : string;
    slogan : string | null;
    logo : string | null;
    front_background_color : string | null;
    front_text_color : string | null;
    back_background_color : string | null;
    back_text_color : string | null;
    website : string | null;
    linkedin : string | null;
    /** Logo du verso ; à défaut le logo principal est utilisé. */
    back_logo : string | null;
    /** null tant que l'entreprise n'a pas configuré sa carte dans le studio. */
    card_design : CardDesign | null;
}

export function toBusinessCardCompanyDtm(company? : CompanyModel | null) : BusinessCardCompanyDtm | null {
    if (!company) return null;
    return {
        id : company.id,
        name : company.name,
        number : company.number,
        email : company.email,
        address : company.address,
        slogan : company.slogan ?? null,
        logo : company.logo ?? null,
        back_logo : company.back_logo ?? null,
        front_background_color : company.front_background_color ?? null,
        front_text_color : company.front_text_color ?? null,
        back_background_color : company.back_background_color ?? null,
        back_text_color : company.back_text_color ?? null,
        website : company.website ?? null,
        linkedin : company.linkedin ?? null,
        card_design : company.card_design ? normalizeCardDesign(company.card_design) : null,
    };
}

export class BusinessCardDtm {
    id : string;
    user : UserDtm;
    number : string;
    email : string;
    job : string;
    social_networks : string[];
    /** Second numéro facultatif. */
    secondary_number : string | null = null;
    company : BusinessCardCompanyDtm | null;

    constructor(id : string, user : UserDtm, number : string, email : string, job : string, social_networks : string[] = [], company : BusinessCardCompanyDtm | null = null) {
        this.number = number;
        this.email = email;
        this.job = job;
        this.id = id;
        this.user = user;
        this.company = company;
        this.social_networks = social_networks;
    }

    static fromBusinessCardDtm(businessCard : BusinessCardModel) : BusinessCardDtm {
        const dtm = new BusinessCardDtm(
            businessCard.id, 
            UserDtm.fromUserDtm(businessCard.user), 
            `${businessCard.number}`, 
            businessCard.email, 
            businessCard.job, 
            businessCard.social_networks, 
            toBusinessCardCompanyDtm(businessCard.company));
        dtm.secondary_number = businessCard.secondary_number?.trim() || null;
        return dtm;
    }
}
