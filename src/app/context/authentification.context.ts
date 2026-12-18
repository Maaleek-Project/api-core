import { Optional } from '@nestjs/common';
import { IsString, IsNotEmpty, MinLength, IsOptional, MaxLength } from 'class-validator';

export class InitiatedContext {

    @IsNotEmpty({ message: 'Login is required .' })
    login : string;

    @IsNotEmpty({ message: 'Please select a country .' })
    country_id : string;
}

export class ForgotPasswordContext {

    @IsNotEmpty({ message: 'Login is required .' })
    login : string;

    @IsNotEmpty({ message: 'Please select a country .' })
    country_id : string;
}

export class ResetPasswordContext {

    @IsNotEmpty({ message: 'Login is required .' })
    login : string;

    @IsNotEmpty({ message: 'Please select a country .' })
    country_id : string;

    @IsString({ message: 'Password is required .' })
    @MinLength(6, { message: 'Password must contain at least 6 characters .' })
    password : string;
}

export class ValidateCodeContext {

    @IsString({ message: 'Code is required .' })
    code : string;

    @IsNotEmpty({ message: 'Please select a country .' })
    country_id : string;

    @IsNotEmpty({ message: 'Value is required .' })
    value : string;

    @IsNotEmpty({ message: 'Type is required .' })
    type : string;
}

export class SignUpContext {
    
    @IsNotEmpty({ message: 'Login is required .' })
    login : string;

    @IsNotEmpty({ message: 'Please select a country .' })
    country_id : string;

    @IsNotEmpty({ message: 'Password is required .' })
    password : string;

    @IsNotEmpty({ message: 'Civility is required .' })
    civility : string;

    @IsNotEmpty({ message: 'Name is required .' })
    name : string;

    @IsNotEmpty({ message: 'Surname is required .' })
    surname : string;

    /** Jeton FCM du téléphone (absent si les notifications sont indisponibles). */
    @IsOptional() @IsString()
    fcm_token? : string;

    /** Code de parrainage (facultatif) : saisi, ou repris du lien de partage. */
    @IsOptional()
    @IsString()
    @MaxLength(20)
    referral_code? : string;
}

export class SignInContext {
    @IsNotEmpty({ message: 'Login is required .' })
    login : string;

    @IsNotEmpty({ message: 'Password is required .' })
    password : string;

    @IsNotEmpty({ message: 'Please select a country .' })
    country_id : string;

    @IsOptional() @IsString()
    fcm_token? : string;
}


export class SignInWebContext {
    @IsNotEmpty({ message: 'Login is required .' })
    login : string;

    @IsNotEmpty({ message: 'Password is required .' })
    password : string;
}

/** Connexion console, étape 2 : code reçu par SMS. */
export class VerifyWebTwoFactorContext {
    @IsNotEmpty({ message: 'Login is required .' })
    login : string;

    @IsNotEmpty({ message: 'Code is required .' })
    code : string;
}

/** POST /auth/business/forgot-password et /auth/console/forgot-password. */
export class WebForgotPasswordContext {
    @IsNotEmpty({ message: 'Email is required .' }) @IsString() @MaxLength(120)
    email : string;
}
