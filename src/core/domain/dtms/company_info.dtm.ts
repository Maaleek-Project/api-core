import { CompanyModel } from "../models/company.model";
import { CountryDtm } from "./country.dtm";
import { CardDesign, normalizeCardDesign } from "../card/card_design";

export interface CompanyCardDtm extends CardDesign {
    front_text_color : string;
    back_text_color : string;
    front_background_color : string;
    back_background_color : string;
    slogan : string;
    logo : string;
    /** Logo du verso (vide : le logo principal est utilisé). */
    back_logo : string;
    website : string;
    linkedin : string;
}

export class CompanyInfoDtm {
    id : string ;
    name : string;
    number : string;
    address : string;
    country: CountryDtm;
    email : string;
    manager : {
        civility : string;
        name : string;
        surname : string;
        number : string;
        email : string;
    };
    card : CompanyCardDtm;

    constructor(
        id : string,
        name : string,
        number : string,
        address : string,
        country : CountryDtm,
        email : string,
        manager : {
            civility : string;
            name : string;
            surname : string;
            number : string;
            email : string;
        },
        card : CompanyCardDtm
    ){
        this.id = id ;
        this.email = email;
        this.name = name;
        this.number = number;
        this.address = address;
        this.country = country;
        this.manager = manager;
        this.card = card;
    }

    static fromCompanyInfoDtm(company : CompanyModel) : CompanyInfoDtm {
        return new CompanyInfoDtm(company.id, company.name, company.number, company.address, 
            CountryDtm.fromCountryDtm(company.account.country), 
            company.email,
            {
                civility : company.account.user.civility,
                name : company.account.user.name,
                surname : company.account.user.surname,
                number : `+${company.account.country.code} ${company.account.user.number}`,
                email : company.account.user.email ?? ''
            },
            {
                ...normalizeCardDesign(company.card_design),
                front_text_color : company.front_text_color ?? '0xff000000',
                back_text_color : company.back_text_color ?? '0xff000000',
                front_background_color : company.front_background_color ?? '0xffffffff',                
                back_background_color : company.back_background_color ?? '0xfff5f5f5',
                slogan : company.slogan ?? 'Avec vous et partout ailleurs 💡 .',
                logo : company.logo ?? '',
                back_logo : company.back_logo ?? '',
                website : company.website ?? '',
                linkedin : company.linkedin ?? '',
            }
        );
    }
}
