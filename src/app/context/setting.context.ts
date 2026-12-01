import { IsDateString, IsNotEmpty, IsOptional, ValidateIf } from 'class-validator';

export  class UpdateCustomerContext {

    @IsNotEmpty({ message: 'Name is required .' })
    name : string;

    @IsNotEmpty({ message: 'Surname is required .' })
    surname : string;

    @IsNotEmpty({ message: 'Civility is required .' })
    civility : string;

    /** Date d'anniversaire (YYYY-MM-DD). Chaîne vide = effacer. Absent = inchangé. */
    @IsOptional()
    @ValidateIf((_, v) => v !== '')
    @IsDateString({}, { message: 'Birthdate is invalid .' })
    birthdate? : string;

}

export class UpdatePasswordContext {

    @IsNotEmpty({ message: 'Last password is required .' })
    last_password : string;

    @IsNotEmpty({ message: 'New password is required .' })
    password : string;

}

export class UpdateBusinessCardContext {
    @IsNotEmpty({ message: 'Number is required .' })
    number : string;

    @IsNotEmpty({ message: 'Email is required .' })
    email : string;

    @IsNotEmpty({ message: 'Job is required .' })
    job : string;

    @IsOptional()
    facebook_link? : string;

    @IsOptional()
    linkedin_link? : string;

    @IsOptional()
    portfolio_link? : string;

}