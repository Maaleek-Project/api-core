import { IsString, IsNotEmpty, IsOptional, MaxLength, Matches } from 'class-validator';

export class CreatePaymentProviderContext {
    @IsNotEmpty({ message: 'Libelle is required .' })
    libelle : string;

    @IsNotEmpty({ message: 'Description is required .' })
    description : string;
}

export class CreateCountryContext {
    @IsNotEmpty({ message: 'Alias is required .' })
    alias : string;

    @IsNotEmpty({ message: 'Flag is required .' })
    flag : string;

    @IsNotEmpty({ message: 'Currency is required .' })
    currency : string;

    @IsNotEmpty({ message: 'Libelle is required .' })
    libelle : string;

    @IsNotEmpty({ message: 'Indicatif is required .' })
    indicatif : string;
}

/** PUT /setup/update-offer/:offer_id — modification d'un forfait (champs optionnels). */
export class UpdateOfferContext {
    @IsOptional() @IsString() @MaxLength(60)
    libelle? : string;

    @IsOptional() @IsString() @MaxLength(30)
    code? : string;

    @IsOptional() @Matches(/^\d+$/, { message: 'Sharing number must be a whole number .' })
    shared_number? : string;

    @IsOptional() @IsString()
    badge_color? : string;

    @IsOptional() @Matches(/^\d+$/, { message: 'Periodicity must be a whole number of days .' })
    periodicity? : string;

    @IsOptional() @Matches(/^\d+(\.\d+)?$/, { message: 'Price must be a positive number .' })
    price? : string;

    @IsOptional() @IsString() @MaxLength(400)
    description? : string;
}

export class CreateOfferContext {
    @IsNotEmpty({ message: 'Libelle is required .' })
    libelle : string;

    @IsNotEmpty({ message: 'Code is required .' })
    code : string;

    @IsNotEmpty({ message: 'Sharing number is required .' })
    shared_number : string;

    @IsNotEmpty({ message: 'Badge color is required .' })
    badge_color : string;

    @IsNotEmpty({ message: 'Periodicity is required .' })
    periodicity : string;

    @IsNotEmpty({ message: 'Price is required .' })
    price : string;

    @IsNotEmpty({ message: 'Description is required .' })
    description : string;
}