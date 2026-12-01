/**
 * Catalogue de la gamification MAALEEK (MVP).
 *
 * Source : « MAALEEK — Gamification du MVP v1.0 » et « ROMA » (messages).
 * Les seuils sont des valeurs de départ, à ajuster après observation de la bêta :
 * tout est centralisé ici pour pouvoir les modifier sans toucher à la logique.
 *
 * Principe directeur : récompenser la construction de relations réelles,
 * jamais les vues, clics ou actions artificielles.
 */

/** Événements suivis (spécifications techniques, §9). */
export enum GamificationEventType {
    PROFILE_CREATED = 'profile_created',
    CARD_SHARED = 'card_shared',
    CARD_RECEIVED = 'card_received',
    CONTACT_SAVED = 'contact_saved',
    WEEKLY_GOAL_COMPLETED = 'weekly_goal_completed',
    NOTE_ADDED = 'note_added',
    REMINDER_SENT = 'reminder_sent',
    REPLY_CONFIRMED = 'reply_confirmed',
    CONTACT_REACTIVATED = 'contact_reactivated',
}

/** Une relation sans interaction depuis ce délai est considérée « en sommeil ». */
export const REACTIVATION_DAYS = 60;

/** Événements qui rendent une semaine « active » (séries, §7). */
export const ACTIVE_WEEK_EVENTS: string[] = [
    GamificationEventType.CARD_SHARED,
    GamificationEventType.CONTACT_SAVED,
    GamificationEventType.NOTE_ADDED,
    GamificationEventType.REMINDER_SENT,
    GamificationEventType.REPLY_CONFIRMED,
    GamificationEventType.CONTACT_REACTIVATED,
];

export type BadgeFamily = 'identity' | 'connection' | 'relation' | 'excellence';

export interface BadgeDefinition {
    code: string;
    family: BadgeFamily;
    title: string;
    emoji: string;
    /** Message instantané (notification). */
    message: string;
    /** Condition de déblocage, évaluée sur les compteurs du compte. */
    unlockedWhen: (s: GamificationStats) => boolean;
}

export interface GamificationStats {
    profile: boolean;
    shares: number;
    received: number;
    contacts: number;
    reminders: number;
    replies: number;
    reactivations: number;
    weeklyGoals: number;
    streakWeeks: number;
}

/** Paliers et badges (§3, §5) — limités à ce que l'app mesure réellement. */
export const BADGES: BadgeDefinition[] = [
    {
        code: 'identity', family: 'identity', title: 'Identité', emoji: '🎉',
        message: 'Votre identité professionnelle est prête !',
        unlockedWhen: s => s.profile,
    },
    {
        code: 'first_share', family: 'identity', title: 'Premier partage', emoji: '🚀',
        message: 'Votre première carte est partie ! Vous venez de faire votre premier pas vers de nouvelles connexions.',
        unlockedWhen: s => s.shares >= 1,
    },
    {
        code: 'first_connection', family: 'connection', title: 'Première connexion', emoji: '🤝',
        message: 'Une nouvelle connexion vous attend !',
        unlockedWhen: s => s.received >= 1,
    },
    {
        code: 'explorer', family: 'connection', title: 'Explorateur', emoji: '🌱',
        message: '5 contacts dans votre réseau. Continuez !',
        unlockedWhen: s => s.contacts >= 5,
    },
    {
        code: 'connector', family: 'connection', title: 'Connecteur', emoji: '🏆',
        message: 'Votre réseau grandit. Cap sur les 20 prochaines !',
        unlockedWhen: s => s.contacts >= 10,
    },
    {
        code: 'ambassador', family: 'connection', title: 'Ambassadeur', emoji: '🚀',
        message: '20 contacts dans votre réseau. Continuez à cultiver vos relations.',
        unlockedWhen: s => s.contacts >= 20,
    },
    {
        code: 'influencer', family: 'connection', title: 'Influenceur relationnel', emoji: '⭐',
        message: '50 contacts enregistrés. Belle progression !',
        unlockedWhen: s => s.contacts >= 50,
    },
    {
        code: 'guardian', family: 'relation', title: 'Gardien du lien', emoji: '💬',
        message: 'Vous prenez soin de vos relations !',
        unlockedWhen: s => s.reminders >= 5,
    },
    {
        code: 'active_relation', family: 'relation', title: 'Relation active', emoji: '🤝',
        message: 'Vos efforts font vivre votre réseau !',
        unlockedWhen: s => s.replies >= 5,
    },
    {
        code: 'reactivator', family: 'relation', title: 'Réactivateur', emoji: '🔥',
        message: 'Vous avez ravivé 5 relations !',
        unlockedWhen: s => s.reactivations >= 5,
    },
    {
        code: 'weekly_connector', family: 'excellence', title: 'Connecteur de la semaine', emoji: '🏅',
        message: 'Toutes vos missions de la semaine sont terminées. Bravo !',
        unlockedWhen: s => s.weeklyGoals >= 1,
    },
    {
        code: 'regular', family: 'excellence', title: 'Régulier', emoji: '🔥',
        message: 'Un mois à cultiver vos relations !',
        unlockedWhen: s => s.streakWeeks >= 4,
    },
];

/** Titres personnalisés pour certains paliers de contacts (ROMA). */
export const CONTACT_MILESTONE_TITLES: Record<string, string> = {
    connector: '🏆 10 connexions !',
    ambassador: '🚀 Vous prenez de l\'avance !',
};

/** Niveaux de progression basés sur le nombre de contacts distincts (§6). */
export interface LevelDefinition { index: number; title: string; threshold: number }

export const LEVELS: LevelDefinition[] = [
    { index: 1, title: 'Débutant', threshold: 0 },
    { index: 2, title: 'Explorateur', threshold: 5 },
    { index: 3, title: 'Connecteur', threshold: 10 },
    { index: 4, title: 'Ambassadeur', threshold: 20 },
    { index: 5, title: 'Influenceur relationnel', threshold: 50 },
];

/** Missions hebdomadaires (§4) — uniquement des actions vérifiables. */
export interface MissionDefinition {
    code: string;
    title: string;
    /** Type d'événement compté (sujets distincts dans la semaine). */
    event: GamificationEventType;
    target: number;
    feedback: string;
    /** Mission bonus : non requise pour la récompense de la semaine. */
    bonus?: boolean;
}

export const WEEKLY_MISSIONS: MissionDefinition[] = [
    {
        code: 'share_card', title: 'Partager votre carte 2 fois',
        event: GamificationEventType.CARD_SHARED, target: 2,
        feedback: 'Votre carte circule. De nouvelles connexions sont possibles !',
    },
    {
        code: 'add_contacts', title: 'Ajouter 3 nouveaux contacts',
        event: GamificationEventType.CONTACT_SAVED, target: 3,
        feedback: 'Votre réseau grandit. Continuez à cultiver vos rencontres !',
    },
    {
        code: 'follow_up', title: 'Relancer 2 contacts',
        event: GamificationEventType.REMINDER_SENT, target: 2,
        feedback: "Vous avez repris contact. C'est ainsi que les relations avancent.",
    },
    {
        code: 'context', title: 'Ajouter une note à 3 contacts',
        event: GamificationEventType.NOTE_ADDED, target: 3, bonus: true,
        feedback: 'Vous gardez une trace utile de vos rencontres.',
    },
];

/** Paliers de série hebdomadaire (§7). */
export const STREAK_MILESTONES: { weeks: number; message: string }[] = [
    { weeks: 1, message: '🔥 Vous êtes lancé !' },
    { weeks: 2, message: '💪 Vous prenez le rythme !' },
    { weeks: 4, message: '🏆 Un mois à cultiver vos relations !' },
    { weeks: 8, message: '🚀 Votre réseau bénéficie de votre constance !' },
    { weeks: 12, message: '👑 Vous faites de votre réseau une priorité !' },
];

/** Début de semaine ISO (lundi 00:00 UTC — Abidjan est en UTC). */
export function weekStart(date: Date): Date {
    const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const day = (d.getUTCDay() + 6) % 7; // lundi = 0
    d.setUTCDate(d.getUTCDate() - day);
    return d;
}

/** Clé de semaine, ex. « 2026-11-30 ». */
export function weekKey(date: Date): string {
    return weekStart(date).toISOString().slice(0, 10);
}
