import { IsBoolean, IsDateString, IsIn, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

/** Note et contexte de rencontre (privés, visibles uniquement par le propriétaire). */
export class UpdateRelationContext {
    @IsOptional()
    @IsString()
    @MaxLength(1000, { message: 'Note is too long .' })
    note?: string;

    @IsOptional()
    @IsString()
    @MaxLength(200, { message: 'Context is too long .' })
    context?: string;
}

/** Relance programmée ; `null` pour l'annuler. */
export class ReminderContext {
    @ValidateIf((_, v) => v !== null)
    @IsDateString({}, { message: 'Reminder date is invalid .' })
    reminder_at: string | null;

    /** Motif facultatif (« Envoyer le devis »), repris dans la notification. */
    @IsOptional()
    @IsString()
    @MaxLength(120, { message: 'Reminder reason is too long (120 characters max) .' })
    reason?: string | null;
}

export const INTERACTION_CHANNELS = ['call', 'sms', 'email', 'whatsapp', 'other'] as const;

/** Relance effectivement envoyée depuis l'application. */
export class InteractionContext {
    @IsIn(INTERACTION_CHANNELS as unknown as string[], { message: 'Channel is invalid .' })
    channel: string;
}

export class NotificationPreferencesContext {
    @IsOptional() @IsBoolean() weekly_digest?: boolean;
    @IsOptional() @IsBoolean() reminders?: boolean;
    @IsOptional() @IsBoolean() birthdays?: boolean;
}


/** POST main/relations/:id/reply — « X vous a répondu ? » (oui par défaut). */
export class ReplyContext {
    @IsOptional()
    @IsBoolean()
    replied? : boolean;
}
