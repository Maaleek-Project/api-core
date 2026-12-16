import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** PUT /admin-console/settings — chaque champ est optionnel (mise à jour partielle). */
export class UpdatePlatformSettingsContext {
    @IsOptional() @IsBoolean()
    maintenance_mode? : boolean;

    @IsOptional() @IsString() @MaxLength(240)
    maintenance_message? : string;

    @IsOptional() @IsBoolean()
    registration_open? : boolean;

    @IsOptional() @IsBoolean()
    ads_validation? : boolean;

    @IsOptional() @IsBoolean()
    admin_two_factor? : boolean;

    /** Versions de l'application mobile (ex : 1.1.2). */
    @IsOptional() @IsString() @Matches(/^\d+(\.\d+){0,3}$/, { message: 'Version attendue au format 1.2.3 .' })
    app_latest_version? : string;

    @IsOptional() @IsString() @Matches(/^\d+(\.\d+){0,3}$/, { message: 'Version attendue au format 1.2.3 .' })
    app_min_version? : string;

    @IsOptional() @IsString() @MaxLength(240)
    app_update_message? : string;
}

export class ModerateAdvertisingContext {
    @IsIn(['approve', 'reject'], { message: 'Decision must be approve or reject .' })
    decision : 'approve' | 'reject';

    @IsOptional() @IsString() @MaxLength(240)
    note? : string;
}

export class BroadcastContext {
    @IsNotEmpty({ message: 'Title is required .' }) @IsString() @MaxLength(80)
    title : string;

    @IsNotEmpty({ message: 'Message is required .' }) @IsString() @MaxLength(400)
    message : string;

    @IsIn(['all', 'managers', 'country', 'employees', 'targets'], { message: 'Unknown audience .' })
    audience : 'all' | 'managers' | 'country' | 'employees' | 'targets';

    @IsOptional() @IsString()
    country_id? : string;

    /** audience « targets » : comptes choisis. */
    @IsOptional() @IsArray() @ArrayMaxSize(500) @IsString({ each: true })
    account_ids? : string[];

    /** audience « targets » : entreprises choisies. */
    @IsOptional() @IsArray() @ArrayMaxSize(200) @IsString({ each: true })
    company_ids? : string[];

    @IsOptional() @IsIn(['all', 'managers'])
    company_scope? : 'all' | 'managers';
}

export class NotifyUserContext {
    @IsNotEmpty({ message: 'Account is required .' }) @IsString()
    account_id : string;

    @IsIn(['push', 'sms'], { message: 'Channel must be push or sms .' })
    channel : 'push' | 'sms';

    @IsNotEmpty({ message: 'Title is required .' }) @IsString() @MaxLength(80)
    title : string;

    @IsNotEmpty({ message: 'Message is required .' }) @IsString() @MaxLength(400)
    message : string;
}

/** POST /admin-console/sms/campaigns (et /sms/estimate) — campagne SMS Wassoya. */
export class SmsCampaignContext {
    @IsNotEmpty({ message: 'Campaign name is required .' }) @IsString() @MaxLength(120)
    name : string;

    @IsNotEmpty({ message: 'Message is required .' }) @IsString() @MaxLength(400)
    content : string;

    @IsIn(['all', 'managers', 'country', 'employees', 'targets', 'numbers'], { message: 'Unknown audience .' })
    audience : 'all' | 'managers' | 'country' | 'employees' | 'targets' | 'numbers';

    @IsOptional() @IsString()
    country_id? : string;

    @IsOptional() @IsArray() @ArrayMaxSize(500) @IsString({ each: true })
    account_ids? : string[];

    @IsOptional() @IsArray() @ArrayMaxSize(200) @IsString({ each: true })
    company_ids? : string[];

    @IsOptional() @IsIn(['all', 'managers'])
    company_scope? : 'all' | 'managers';

    /** audience « numbers » : numéros au format international (+225…). */
    @IsOptional() @IsArray() @ArrayMaxSize(5000) @IsString({ each: true })
    numbers? : string[];
}
