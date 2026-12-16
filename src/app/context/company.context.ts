import { IsString, IsNotEmpty, IsIn, IsOptional, MaxLength, Matches, IsInt, Min, Max, IsBoolean } from 'class-validator';
import { CARD_FONTS, CARD_PAPERS, CARD_TEMPLATES, LOGO_ANIMATIONS, LOGO_ICONS, LOGO_SCALE_MAX, LOGO_SCALE_MIN } from '../../core/domain/card/card_design';

/** #RRGGBB ou 0xAARRGGBB */
const COLOR_PATTERN = /^(#[0-9a-fA-F]{6}|0x[0-9a-fA-F]{8})$/;

/** PUT /company/:id — correction des informations d'une entreprise par l'administration. */
export class UpdateCompanyAdminContext {
    @IsOptional() @IsString() @MaxLength(120)
    name? : string;

    @IsOptional() @IsString() @MaxLength(120)
    email? : string;

    @IsOptional() @IsString() @Matches(/^\+?[0-9 ]{6,20}$/, { message: 'Numéro invalide .' })
    number? : string;

    @IsOptional() @IsString() @MaxLength(200)
    address? : string;

    @IsOptional() @IsString() @MaxLength(120)
    slogan? : string;

    @IsOptional() @IsString() @MaxLength(200)
    website? : string;

    @IsOptional() @IsString() @MaxLength(200)
    linkedin? : string;
}

/** DELETE /company/:id — confirmation par le nom exact de l'entreprise. */
export class DeleteCompanyAdminContext {
    @IsNotEmpty({ message: 'Confirmation is required .' }) @IsString() @MaxLength(120)
    confirm_name : string;
}

export class CreateCompanyContext {

    @IsNotEmpty({ message: 'Company name is required .' })
    company_name : string;

    @IsNotEmpty({ message: 'Company number is required .' })
    company_number : string;

    @IsNotEmpty({ message: 'Company email is required .' })
    company_email : string;

    @IsNotEmpty({ message: 'Company address is required .' })
    company_address : string;

    /** Contact du gérant : sert à retrouver un utilisateur déjà inscrit. */
    @IsNotEmpty({ message: 'Manager number is required .' })
    manager_number : string;

    @IsNotEmpty({ message: 'Please select a country .' })
    country_id : string;

    // Identité du gérant : obligatoire uniquement s'il n'est pas encore inscrit sur Maaleek.
    @IsOptional() @IsString()
    manager_name? : string;

    @IsOptional() @IsString()
    manager_surname? : string;

    @IsOptional()
    @IsIn(['Mr', 'Mme', 'Mlle'], { message: 'Manager civility must be Mr, Mme or Mlle .' })
    manager_civility? : string;

    @IsOptional() @IsString()
    manager_email? : string;
}


export class UpdateCompanyBusinessCardContext {
    @IsNotEmpty({ message: 'Front text color is required .' })
    front_text_color : string;

    @IsNotEmpty({ message: 'Back text color is required .' })
    back_text_color : string;

    @IsNotEmpty({ message: 'Front background color is required .' })
    front_background_color : string;

    @IsNotEmpty({ message: 'Back background color is required .' })
    back_background_color : string; 

    @IsNotEmpty({ message: 'Company is required .' })
    slogan : string;

}


export class UpdateManagerInfoContext {
    @IsNotEmpty({ message: 'Manager name is required .' })
    manager_name : string;

    @IsNotEmpty({ message: 'Manager surname is required .' })
    manager_surname : string;

    @IsNotEmpty({ message: 'Manager civility is required .' })
    @IsIn(['Mr', 'Mme', 'Mlle'], { message: 'Manager civility must be Mr, Mme or Mlle .' })
    manager_civility : string;

    @IsNotEmpty({ message: 'Manager email is required .' }) 
    manager_email : string;
}

export class UpdateCompanyBasicInfoContext {
    @IsNotEmpty({ message: 'Company name is required .' })
    company_name : string;

    @IsNotEmpty({ message: 'Company address is required .' })
    company_address : string;
}

export class UpdateCompanyAuthPasswordContext {
    @IsNotEmpty({ message: 'Current password is required .' })
    current_password : string;

    @IsNotEmpty({ message: 'New password is required .' })
    new_password : string;

    @IsNotEmpty({ message: 'Confirm new password is required .' })
    confirm_new_password : string;
}

/**
 * Éditeur de carte de visite (espace business) : identité de l'entreprise +
 * charte + papier/logo + pub 5 s, enregistrés en une fois.
 */
export class UpdateCardDesignContext {
    @IsNotEmpty({ message: 'Company name is required .' })
    @IsString()
    @MaxLength(80)
    company_name : string;

    @IsNotEmpty({ message: 'Slogan is required .' })
    @IsString()
    @MaxLength(120)
    slogan : string;

    @IsNotEmpty({ message: 'Company address is required .' })
    @IsString()
    @MaxLength(160)
    company_address : string;

    @IsOptional() @IsString() @MaxLength(255)
    website? : string;

    @IsOptional() @IsString() @MaxLength(255)
    linkedin? : string;

    @IsIn(CARD_TEMPLATES as unknown as string[], { message: 'Unknown card template .' })
    template : string;

    @Matches(COLOR_PATTERN, { message: 'Invalid primary color .' })
    primary_color : string;

    @Matches(COLOR_PATTERN, { message: 'Invalid accent color .' })
    accent_color : string;

    @Matches(COLOR_PATTERN, { message: 'Invalid background color .' })
    background_color : string;

    @Matches(COLOR_PATTERN, { message: 'Invalid text color .' })
    text_color : string;

    @IsIn(CARD_FONTS as unknown as string[], { message: 'Unknown font .' })
    font : string;

    @IsIn(CARD_PAPERS as unknown as string[], { message: 'Unknown paper .' })
    paper : string;

    @IsIn(LOGO_ICONS as unknown as string[], { message: 'Unknown logo icon .' })
    logo_icon : string;

    @IsInt() @Min(LOGO_SCALE_MIN) @Max(LOGO_SCALE_MAX)
    logo_scale : number;

    @IsIn(LOGO_ANIMATIONS as unknown as string[], { message: 'Unknown logo animation .' })
    logo_animation : string;

    @IsBoolean()
    promo_enabled : boolean;

    @IsOptional() @IsString() @MaxLength(60)
    promo_title? : string;

    @IsOptional() @IsString() @MaxLength(160)
    promo_message? : string;

    @IsOptional() @IsString() @MaxLength(30)
    promo_cta_label? : string;

    @IsOptional() @IsString() @MaxLength(255)
    promo_cta_url? : string;
}
