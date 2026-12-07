import { IsNotEmpty, IsString, IsOptional, MaxLength } from 'class-validator';

export class ExchangeRequestContext {
    @IsNotEmpty({ message: 'Request sender id is required .' })
    request_sender_id : string;

    @IsNotEmpty({ message: 'Request recipient id is required .' })
    request_recipient_id : string;
}

export class RefreshTokenContext {
    @IsNotEmpty({ message: 'Refresh token is required .' })
    refresh_token : string;
}

export class ExchangeResponseContext {
    @IsNotEmpty({ message: 'Exchange id is required .' })
    exchange_id : string;

    @IsNotEmpty({ message: 'Response is required .' })
    response : boolean;

    @IsNotEmpty({ message: 'Request recipient id is required .' })
    request_recipient_id : string;

    @IsNotEmpty({ message: 'Document id is required .' })
    document_id : string;
}

/** Après avoir accepté une demande : récupérer en retour la carte du demandeur. */
export class ReciprocalExchangeContext {
    @IsNotEmpty({ message: 'Exchange id is required .' })
    exchange_id : string;
}

export class TouchBusinessCardContext {
    @IsNotEmpty({ message: 'Card owner account id is required .' })
    card_owner_account_id : string;
}

/** Partage de sa carte par SMS (invitation / parrainage). */
export class ReferralInviteContext {
    @IsNotEmpty({ message: 'Number is required .' })
    @IsString()
    @MaxLength(30)
    number : string;

    @IsOptional()
    @IsString()
    country_id? : string;
}

/** Lien de partage ouvert dans l'application. */
export class ReferralClaimContext {
    @IsNotEmpty({ message: 'Code is required .' })
    @IsString()
    @MaxLength(20)
    code : string;
}
