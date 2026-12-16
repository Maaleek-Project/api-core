import { IsString, IsNotEmpty, IsOptional, IsIn, MaxLength, Matches, ValidateIf, IsDateString, IsBoolean } from 'class-validator';

export  class CreateCustomerContext {

    @IsNotEmpty({ message: 'Name is required .' })
    name : string;

    @IsNotEmpty({ message: 'Surname is required .' })
    surname : string;

    @IsNotEmpty({ message: 'Civility is required .' })
    civility : string;

    @IsNotEmpty({ message: 'Number is required .' })
    number : string;

    @IsNotEmpty({ message: 'Please select a country .' })
    country_id : string;

    @IsNotEmpty({ message: 'Email is required .' })
    email : string;
}


/** PUT /customer/:id/account — correction d'un compte client par l'administration (champs optionnels). */
export class UpdateCustomerAccountContext {
    @IsOptional() @IsIn(['Mr', 'Mme', 'Mlle', 'M.', 'Dr'])
    civility? : string;

    @IsOptional() @IsString() @MaxLength(80)
    name? : string;

    @IsOptional() @IsString() @MaxLength(80)
    surname? : string;

    @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(120)
    email? : string | null;

    @IsOptional() @IsString() @Matches(/^\+?[0-9 ]{6,20}$/, { message: 'Numéro invalide .' })
    number? : string;

    @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString()
    birthdate? : string | null;

    @IsOptional() @IsIn(['fr', 'en'])
    language? : 'fr' | 'en';

    @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(80)
    card_job? : string | null;

    @IsOptional() @IsString() @Matches(/^\+?[0-9 ]{6,20}$/, { message: 'Numéro de carte invalide .' })
    card_number? : string;

    @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(120)
    card_email? : string | null;

    @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @IsString()
    @Matches(/^\+?[0-9 ().-]{6,24}$/, { message: 'Second numéro invalide .' })
    card_secondary_number? : string | null;

    @IsOptional() @IsString() @MaxLength(200)
    linkedin? : string;

    @IsOptional() @IsString() @MaxLength(200)
    portfolio? : string;

    @IsOptional() @IsString() @MaxLength(200)
    facebook? : string;
}

export class ResetCustomerPasswordContext {
    /** Envoie le mot de passe temporaire par SMS au client. */
    @IsOptional() @IsBoolean()
    notify? : boolean;
}
