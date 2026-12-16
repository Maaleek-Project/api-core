/**
 * Traduction FR → EN des textes renvoyés à l'application mobile
 * (toasts de l'API, notifications in-app et push).
 *
 * Les textes restent écrits en français dans le code ; ils sont traduits à la
 * sortie selon la langue de l'utilisateur :
 * - réponses HTTP : en-tête `Accept-Language` envoyé par l'application ;
 * - push : langue mémorisée sur le compte (`accounts.language`).
 *
 * Trois niveaux, appliqués dans cet ordre :
 * 1. EXACT     : le champ entier (titres courts, noms de badges…) ;
 * 2. PATTERNS  : phrases contenant des variables (noms, nombres…) ;
 * 3. FRAGMENTS : phrases fixes, remplacées où qu'elles apparaissent
 *    (messages composés de plusieurs phrases, nom + fin de phrase…).
 * Un texte inconnu est renvoyé tel quel.
 */

export type Lang = 'fr' | 'en';

export function langOf(raw?: string | string[] | null): Lang {
    const value = Array.isArray(raw) ? raw[0] : raw;
    return (value ?? '').trim().toLowerCase().startsWith('en') ? 'en' : 'fr';
}

/** Champ entier (comparaison sur le texte nettoyé). */
const EXACT: Record<string, string> = {
    'Succès': 'Success',
    'Erreur': 'Error',
    'Bon retour 🎉': 'Welcome back 🎉',
    // Badges & niveaux (aussi utilisés dans « Badge « … » débloqué »).
    'Identité': 'Identity',
    'Premier partage': 'First share',
    'Première connexion': 'First connection',
    'Explorateur': 'Explorer',
    'Connecteur': 'Connector',
    'Ambassadeur': 'Ambassador',
    'Influenceur relationnel': 'Relationship influencer',
    'Gardien du lien': 'Bond keeper',
    'Relation active': 'Active relationship',
    'Réactivateur': 'Reactivator',
    'Connecteur de la semaine': 'Connector of the week',
    'Régulier': 'Regular',
    'Débutant': 'Beginner',
    // Titres courts.
    'Abonnement confirmé 🎉': 'Subscription confirmed 🎉',
    'Accès réfusé': 'Access denied',
    'Ancien de mot passe erroné': 'Wrong old password',
    'Aucun compte': 'No account',
    'Aucune action trouvé': 'No action found',
    'Aucune relance récente': 'No recent follow-up',
    "C'est noté": 'Noted',
    "C'est parti 🚀": "Let's go 🚀",
    'Carte configurée': 'Card set up',
    'Carte consultée .': 'Card viewed.',
    'Carte consultée 👀': 'Card viewed 👀',
    'Carte consultée, notification envoyée .': 'Card viewed, notification sent.',
    'Carte déjà reçue': 'Card already received',
    'Carte déjà réçu': 'Card already received',
    'Carte refusée ❌': 'Card declined ❌',
    'Code envoyé': 'Code sent',
    'Code expiré': 'Code expired',
    'Code invalide': 'Invalid code',
    'Code validé': 'Code verified',
    'Compte bloqué': 'Account blocked',
    'Compte créer': 'Account created',
    'Coordonnées existant': 'Contact details already used',
    'Contact introuvable': 'Contact not found',
    'Date invalide': 'Invalid date',
    'Demande annulée': 'Request cancelled',
    "Demande d'échange envoyée": 'Exchange request sent',
    "Demande d'échange répondue": 'Exchange request answered',
    'Demande de carte 🎉': 'Card request 🎉',
    'Demande déjà envoyé': 'Request already sent',
    'Demande introuvable': 'Request not found',
    'Demandes envoyées .': 'Sent requests.',
    'Déjà abonné': 'Already following',
    'Erreur interne': 'Internal error',
    'Inscriptions fermées': 'Sign-ups closed',
    'Lien expiré': 'Link expired',
    'Liste de cartes de visite reçues 🎉 .': 'Received business cards 🎉',
    'Liste des entreprises .': 'Companies.',
    'Maintenance en cours 🛠️': 'Maintenance in progress 🛠️',
    'Mot de passe modifié': 'Password changed',
    'Mot de passe requis': 'Password required',
    'Mot de passe réinitialisé': 'Password reset',
    'Mot de passe réinitialisé 🔐': 'Password reset 🔐',
    'Même Identité': 'Same identity',
    'Note enregistrée': 'Note saved',
    'Notification supprimée': 'Notification deleted',
    'Notifications supprimées': 'Notifications deleted',
    'Numéro invalide': 'Invalid number',
    'Parrainage .': 'Referral.',
    'Profil mis à jour': 'Profile updated',
    'Progression récupérée 🎉 .': 'Progress loaded 🎉',
    'Préférences récupérées .': 'Preferences loaded.',
    'Reception de Carte refusée 😔': 'Card request declined 😔',
    'Relance annulée': 'Follow-up cancelled',
    'Relations listées .': 'Relationships loaded.',
    'Réintégration impossible': 'Rehiring not possible',
    'Session désactivée': 'Session disabled',
    'Session inactive': 'Inactive session',
    'Temps écoulé': 'Time is up',
    'Travailleur ajouté 🎉': 'Added to the team 🎉',
    'Trop de tentatives': 'Too many attempts',
    'Version de l\'application .': 'App version.',
    'Votre carte de visite 🎉 .': 'Your business card 🎉',
    'Votre propre carte': 'Your own card',
    'Votre propre numéro': 'Your own number',
    'Votre série continue': 'Your streak goes on',
    'Vérification requise': 'Verification required',
    'Échange de cartes 🤝': 'Card exchange 🤝',
    'Échange invalide': 'Invalid exchange',
    'votre contact': 'your contact',
    '🎁 Parrainage réussi !': '🎁 Referral successful!',
    '🎂 Une occasion de faire plaisir !': '🎂 A chance to make someone happy!',
    '🏅 Semaine réussie !': '🏅 Great week!',
    '💌 Une nouvelle carte pour vous !': '💌 A new card for you!',
    '💌 Votre première carte': '💌 Your first card',
    '💼 Changement de poste': '💼 Job change',
    '💼 Nouveau poste': '💼 New job',
    '🔗 Carte récupérée': '🔗 Card collected',
    '🔥 Relation ravivée !': '🔥 Relationship revived!',
    '🚀 C\'est envoyé !': '🚀 Sent!',
    '🤝 Connexion confirmée !': '🤝 Connection confirmed!',
    '🤝 Nouvelle carte !': '🤝 New card!',
    '🤝 Relation active': '🤝 Active relationship',
    '🤝 Votre réseau s\'agrandit !': '🤝 Your network is growing!',
    '⏰ Le bon moment approche !': '⏰ The right time is coming!',
    '💬 Vous avez repris contact': '💬 You got back in touch',
    'Nouvelle carte !': 'New card!',
    // Missions.
    'Partager votre carte 2 fois': 'Share your card twice',
    'Ajouter 3 nouveaux contacts': 'Add 3 new contacts',
    'Relancer 2 contacts': 'Follow up with 2 contacts',
    'Ajouter une note à 3 contacts': 'Add a note to 3 contacts',
};

type Replacer = string | ((...groups: string[]) => string);

/** Pluriels du bilan : « 3 contacts », « 1 partage »… */
const UNITS: Record<string, [string, string]> = {
    contact: ['contact', 'contacts'], contacts: ['contact', 'contacts'],
    partage: ['share', 'shares'], partages: ['share', 'shares'],
    relance: ['follow-up', 'follow-ups'], relances: ['follow-up', 'follow-ups'],
};
const unit = (n: string, word: string) => {
    const [one, many] = UNITS[word] ?? [word, word];
    return `${n} ${Number(n) > 1 ? many : one}`;
};

/** Phrases avec variables. `(.+?)` capture noms, entreprises, motifs… */
const PATTERNS: [RegExp, Replacer][] = [
    [/(\S+) Badge « (.+?) » débloqué !/g, (_m, emoji, title) => `${emoji} “${EXACT[title] ?? title}” badge unlocked!`],
    [/📊 Votre semaine : (\d+) (contacts?), (\d+) (partages?), (\d+) (relances?)/g,
        (_m, a, wa, b, wb, c, wc) => `📊 Your week: ${unit(a, wa)}, ${unit(b, wb)}, ${unit(c, wc)}`],
    [/📈 \+(\d+) (\S+) par rapport à la semaine dernière\./g, (_m, n, w) => `📈 +${unit(n, w)} compared to last week.`],
    [/🔥 (\d+) semaines actives d'affilée\./g, '🔥 $1 active weeks in a row.'],
    [/À venir : relancer (.+?)(?: et (\d+) autres? contacts?)?\.(?=\s|$)/g,
        (_m, who, n) => `Coming up: follow up with ${who}${n ? ` and ${n} other contact${Number(n) > 1 ? 's' : ''}` : ''}.`],
    [/🔔 Relance : (.+)/g, '🔔 Follow-up: $1'],
    [/Motif : (.+?)\.(?=\s|$)/g, 'Reason: $1.'],
    [/Rencontré : (.+?)\.(?=\s|$)/g, 'Met: $1.'],
    [/Votre note : (.+?)\.(?=\s|$)/g, 'Your note: $1.'],
    [/Dernier échange il y a (\d+) jours\./g, 'Last contact $1 days ago.'],
    [/(.+?) a rejoint Maaleek grâce à vous : \+(\d+) cartes ajoutées à votre stock \./g,
        '$1 joined Maaleek thanks to you: +$2 cards added to your stock.'],
    [/La carte de (.+?), qui vous a invité, est déjà dans votre réseau \./g,
        'The card of $1, who invited you, is already in your network.'],
    [/La carte de (.+?) a été ajoutée à votre réseau \./g, "$1's card has been added to your network."],
    [/La carte de (.+?) fait déjà partie de votre réseau \./g, "$1's card is already in your network."],
    [/(.+?) a rejoint l'entreprise (.+?)\. Sa carte de visite est à jour\./g, '$1 joined $2. Their business card is up to date.'],
    [/(.+?) ne fait plus partie de l'effectif de (.+?)\./g, '$1 no longer works at $2.'],
    [/(.+?) vient de consulter votre carte de visite \./g, '$1 just viewed your business card.'],
    [/C'est l'anniversaire de (.+?)\. Un petit message peut entretenir une belle relation\./g,
        "It's $1's birthday. A short message can keep a great relationship going."],
    [/Relance de (.+?) programmée \((.+)\)\. MAALEEK vous le rappellera\./g, 'Follow-up with $1 scheduled ($2). MAALEEK will remind you.'],
    [/Vous avez prévu de reprendre contact avec (.+?)\. MAALEEK vous le rappellera\./g,
        'You plan to get back in touch with $1. MAALEEK will remind you.'],
    [/Vous avez été ajouté en tant que travailleur dans l'entreprise\. (.+)/g, 'You have been added as an employee of $1.'],
    [/Vous avez été réintégré dans l'entreprise (.+?)\./g, 'You have been rehired by $1.'],
    [/Vous suivez déjà (.+?) \./g, 'You already follow $1.'],
    [/Vous suivez désormais (.+?) : ses actualités apparaîtront dans votre fil \./g, "You now follow $1: their news will appear in your feed."],
    [/Désolé, une demande d'accès à une carte de visite vous a été refusée par (.+)/g, 'Sorry, a business card request was declined by $1'],
    [/Bonjour, voici ma carte de visite sur Maaleek : (\S+) — (.+)/g, "Hello, here is my business card on Maaleek: $1 — $2"],
    [/Bonjour, je vous partage ma carte de visite Maaleek : (\S+) Inscrivez-vous avec mon code (\S+) pour la recevoir automatiquement\. — (.+)/g,
        "Hello, here is my Maaleek business card: $1 Sign up with my code $2 to receive it automatically. — $3"],
];

/** Phrases fixes, remplacées où qu'elles apparaissent (les plus longues d'abord). */
const FRAGMENTS: [string, string][] = Object.entries({
    // Réponses de l'application mobile
    'Activité récupérée .': 'Activity loaded.',
    'Carte de visite enregistrée 🎉 .': 'Business card saved 🎉.',
    'Ce compte est bloqué .': 'This account is locked.',
    'Ce numéro est déjà utilisé .': 'This number is already in use.',
    'Compte introuvable ou bloqué .': 'Account not found or locked.',
    'Croissance récupérée .': 'Growth loaded.',
    'Dernières publicités 🎉 .': 'Latest ads 🎉.',
    'Données de validation incorrectes': 'Invalid input data',
    'Indicateurs récupérés .': 'Indicators loaded.',
    'Informations mises à jour 🎉 .': 'Information updated 🎉.',
    'Le fichier doit être une image .': 'The file must be an image.',
    'Le fichier doit être une vidéo .': 'The file must be a video.',
    "Le fournisseur SMS n'a pas accepté le message, réessayez plus tard .": 'The SMS provider rejected the message, please try again later.',
    'Logo mis à jour 🎉 .': 'Logo updated 🎉.',
    'Numéro déjà utilisé .': 'Number already in use.',
    'Password mis à jour 🎉 .': 'Password updated 🎉.',
    'Votre mot de passe a été mis à jour .': 'Your password has been updated.',
    'Votre logo a été mis à jour .': 'Your logo has been updated.',
    'Utilisateur Maaleek trouvé .': 'Maaleek user found.',
    'Statistiques récupérées .': 'Statistics loaded.',
    'Vue enregistrée .': 'View recorded.',
    'Vues récupérées .': 'Views loaded.',
    'Évolution 🎉 .': 'Progress 🎉.',
    'Publicité récupérée .': 'Ad loaded.',
    'Publicité introuvable .': 'Ad not found.',
    'Impossible de charger les publicités .': 'Unable to load ads.',
    "Impossible de charger l'évolution .": 'Unable to load progress.',
    'Impossible de générer un code de parrainage unique': 'Unable to generate a unique referral code',
    'SMS non envoyé': 'SMS not sent',
    'Notification envoyée': 'Notification sent',
    '🏢 Vous êtes gérant(e)': '🏢 You are now a manager',
    ' a aussi ajouté votre carte à son réseau .': ' also added your card to their network.',
    ' a également ajouté votre carte de visite à son réseau .': ' also added your business card to their network.',
    ' fait maintenant partie de votre réseau. Gardez le lien !': ' is now part of your network. Keep in touch!',
    ' vient de partager sa carte avec vous. Découvrez votre nouveau contact.': ' just shared their card with you. Meet your new contact.',
    ' vient de rejoindre vos contacts. Gardez le lien !': ' just joined your contacts. Keep in touch!',
    ' a ajouté votre carte via votre lien de partage .': ' added your card through your share link.',
    '20 contacts dans votre réseau. Continuez à cultiver vos relations.': '20 contacts in your network. Keep nurturing your relationships.',
    '5 contacts dans votre réseau. Continuez !': '5 contacts in your network. Keep going!',
    '50 contacts enregistrés. Belle progression !': '50 contacts saved. Great progress!',
    "Aucun compte n'est associé à ce numéro, merci de vérifier votre saisie .": 'No account is linked to this number, please check your entry.',
    "Aucun compte n'est associé à ce numéro .": 'No account is linked to this number.',
    "Bien 🎉, bon retour parmis nous, votre espace n'attendais que vous.": 'Great 🎉, welcome back, your space was waiting for you.',
    'Bien 🎉, entez votre mon de passe .': 'Great 🎉, enter your password.',
    'Bienvenue 🎉, votre compte a été créé avec succès, accéder à votre espace .': 'Welcome 🎉, your account has been created, access your space.',
    'Bon week-end ! Pensez à programmer vos prochaines relances.': 'Have a nice weekend! Remember to schedule your next follow-ups.',
    'Bye 👋, vous avez été deconnecté avec succès, au plaisir de vous revoir très bien sur maaleek .': 'Bye 👋, you have been logged out. See you soon on Maaleek.',
    "C'est ainsi que les relations avancent.": 'This is how relationships move forward.',
    'Ce QR code ne correspond à aucune entreprise active sur Maaleek .': 'This QR code does not match any active company on Maaleek.',
    "Ce lien de partage n'est pas valide .": 'This share link is not valid.',
    'Ce lien de partage ne correspond à aucun utilisateur .': 'This share link does not match any user.',
    'Ce lien est celui de votre carte : partagez-le à vos contacts .': 'This is your own card link: share it with your contacts.',
    'Cet employé est déjà en poste .': 'This employee is already on staff.',
    'Cette carte de visite fait déjà partie de votre réseau .': 'This business card is already in your network.',
    'Cette carte ne fait pas partie de votre réseau .': 'This card is not part of your network.',
    "Cette demande a déjà reçu une réponse ou n'existe plus .": 'This request has already been answered or no longer exists.',
    'Cette personne est déjà sur Maaleek .': 'This person is already on Maaleek.',
    'Cette personne travaille actuellement dans une autre entreprise .': 'This person currently works for another company.',
    'Désole, le pays selectionné semble ne pas exister, merci de bien vouloir réessayer avec un autre pays .': 'Sorry, the selected country does not seem to exist, please try another country.',
    "Désolé, cet échange de carte est introuvable ou n'a pas encore été accepté .": 'Sorry, this card exchange cannot be found or has not been accepted yet.',
    'Désolé, cette demande de carte semble ne pas exister, merci de bien vouloir réessayer .': 'Sorry, this card request does not seem to exist, please try again.',
    'Désolé, cette notification semble ne pas exister, merci de bien vouloir réessayer .': 'Sorry, this notification does not seem to exist, please try again.',
    "Désolé, l'ancien mot de passe fourni n'est pas correct, merci de bien vouloir réessayer avec le bon .": 'Sorry, the old password is incorrect, please try again.',
    'Désolé, le compte de cette personne semble ne plus exister .': "Sorry, this person's account no longer seems to exist.",
    'Désolé, les coordonnées sont déjà utilisées par une tiers personne, merci de bien vouloir réessayer .': 'Sorry, these contact details are already used by someone else, please try again.',
    'Désolé, mais votre numéro de téléphone semble ne pas être associé à un compte existant, merci de bien vouloir réessayer avec un autre numéro .': 'Sorry, your phone number does not seem to be linked to an account, please try another number.',
    'Désolé, votre session a expiré, merci de bien vouloir vous reconnecter et réessayer .': 'Sorry, your session has expired, please log in again and retry.',
    'Désolé, vous avez déjà envoyé une demande de carte à cette personne .': 'Sorry, you have already sent a card request to this person.',
    'Désolé, vous avez déjà réçu la carte de cette personne .': "Sorry, you have already received this person's card.",
    "Désolé, vous n'avez pas de carte de visite, merci de bien vouloir réessayer .": "Sorry, you don't have a business card, please try again.",
    'Désolé, vous ne pouvez pas envoyer une demande de carte à vous-même .': "Sorry, you can't send a card request to yourself.",
    'Impossible de charger vos demandes .': 'Unable to load your requests.',
    'Impossible de charger votre parrainage .': 'Unable to load your referrals.',
    "Impossible de préparer l'invitation .": 'Unable to prepare the invitation.',
    'Impossible de récupérer cette carte .': 'Unable to collect this card.',
    "Impossible d'annuler cette demande .": 'Unable to cancel this request.',
    'Invitation prête à être envoyée .': 'Invitation ready to send.',
    "L'entreprise n'existe pas, merci de bien vouloir réessayer .": 'This company does not exist, please try again.',
    'La date de relance doit être dans le futur .': 'The follow-up date must be in the future.',
    'La relance a bien été annulée .': 'The follow-up has been cancelled.',
    'Le code de validation soumis est incorrect, merci de réessayer avec un code valide .': 'The verification code is incorrect, please try again with a valid code.',
    'Le code saisi est incorrect .': 'The code entered is incorrect.',
    'Le délai de réinitialisation est écoulé, merci de recommencer la procédure .': 'The reset time has expired, please start again.',
    'Le mot de passe fourni est incorrect, merci de réessayer avec le bon mot de passe .': 'The password is incorrect, please try again.',
    'Le propriétaire de la carte est introuvable .': 'The card owner cannot be found.',
    "Le temps d'inscription est écoulé, merci de réessayer avec un nouveau code .": 'Sign-up time has expired, please try again with a new code.',
    'Le temps de validation est écoulé, merci de réessayer avec un nouveau code .': 'Verification time has expired, please try again with a new code.',
    'Les nouvelles inscriptions sont momentanément suspendues, merci de réessayer plus tard .': 'New sign-ups are temporarily suspended, please try again later.',
    'Merci de valider le code reçu par SMS avant de définir un nouveau mot de passe .': 'Please verify the code received by SMS before setting a new password.',
    'Merci de vous reconnecter .': 'Please log in again.',
    'Nous sommes ravis de vous compter parmi nous. Ensemble, construisons un réseau solide et inspirant !': "We're delighted to have you with us. Together, let's build a strong and inspiring network!",
    'Pas encore de réponse : vous pouvez reprogrammer une relance .': 'No reply yet: you can schedule a new follow-up.',
    'Reconnectez-vous pour recevoir un nouveau code .': 'Log in again to receive a new code.',
    "Relancez d'abord ce contact depuis MAALEEK pour pouvoir confirmer sa réponse .": 'Follow up with this contact from MAALEEK first to confirm their reply.',
    "Reprendre contact après un long silence, c'est ainsi que les relations durent.": 'Getting back in touch after a long silence is how relationships last.',
    'Saisissez le numéro de la personne à qui envoyer votre carte .': 'Enter the number of the person you want to send your card to.',
    'Saisissez un numéro de téléphone complet .': 'Enter a complete phone number.',
    'Super nouvelle 🎉 Vous avez déjà 10 cartes de visite prêtes à partager avec vos contacts .': 'Great news 🎉 You already have 10 business cards ready to share with your contacts.',
    'Toutes vos missions de la semaine sont terminées. Bravo !': 'All your missions for the week are done. Well done!',
    'Toutes vos missions de la semaine sont terminées. Votre réseau avance !': 'All your missions for the week are done. Your network is moving forward!',
    'Toutes vos notifications ont bien été supprimées .': 'All your notifications have been deleted.',
    'Un code de connexion vous a été envoyé par SMS .': 'A login code has been sent to you by SMS.',
    'Un code de réinitialisation vous a été envoyé par SMS .': 'A reset code has been sent to you by SMS.',
    'Un code vous a été envoyé .': 'A code has been sent to you.',
    'Un mois à cultiver vos relations !': 'A month of nurturing your relationships!',
    'Un peu moins que la semaine dernière : une relance suffit pour relancer la dynamique.': 'A little less than last week: one follow-up is enough to get things going again.',
    "Une donnée indispensable à votre inscription est introuvable, merci de contactez l'assistance si cela persiste .": 'Some information required for your sign-up is missing, please contact support if this persists.',
    'Une erreur inattendue est survenue, merci de bien vouloir réessayer .': 'An unexpected error occurred, please try again.',
    'Une nouvelle connexion vous attend !': 'A new connection is waiting for you!',
    'Vos efforts font vivre votre réseau !': 'Your efforts keep your network alive!',
    'Vos informations de profil ont belle et bien été mis à jour . .': 'Your profile information has been updated.',
    'Vos informations relatives à la carte de visite ont été mises à jour 🎉 .': 'Your business card information has been updated 🎉',
    'Votre carte circule. De nouvelles connexions sont possibles !': 'Your card is getting around. New connections are possible!',
    'Votre carte est en route. Une nouvelle connexion est peut-être en train de naître.': 'Your card is on its way. A new connection may be about to begin.',
    'Votre code à été validé avec succès, merci de poursuivre votre procédure 🎉 .': 'Your code has been verified, please continue 🎉',
    'Votre compte est bloqué, merci de bien vouloir contacter notre service pour une vérification de votre identité .': 'Your account is blocked, please contact our team to verify your identity.',
    "Votre compte n'existe pas, merci de bien vouloir contacter notre service pour une vérification de votre identité .": 'Your account does not exist, please contact our team to verify your identity.',
    'Votre compte semble ne pas existé réessayer, et si le problème persiste, merci de bien vouloir contacter notre service pour assistance .': 'Your account does not seem to exist. Try again, and if the problem persists, please contact our support.',
    "Votre demande d'accès à une carte de visite n'a pas abouti.": 'Your business card request was not successful.',
    "Votre demande d'échange a bien été envoyée, vous serez notifié dès que votre demande sera acceptée .": 'Your exchange request has been sent. You will be notified as soon as it is accepted.',
    "Votre demande d'échange a bien été répondue .": 'Your exchange request has been answered.',
    'Votre demande de carte a été annulée .': 'Your card request has been cancelled.',
    'Votre identité professionnelle est prête !': 'Your professional identity is ready!',
    'Votre mot de passe a belle et bien été mis à jour .': 'Your password has been updated.',
    'Votre mot de passe a bien été modifié, vous pouvez vous connecter 🎉 .': 'Your password has been changed, you can now log in 🎉',
    "Votre mot de passe a été modifié. Si vous n'êtes pas à l'origine de cette action, contactez notre assistance.": "Your password has been changed. If you didn't do this, contact our support.",
    'Votre notification a bien été marquée comme lue .': 'Your notification has been marked as read.',
    'Votre notification a bien été supprimée .': 'Your notification has been deleted.',
    'Votre première carte est partie ! Vous venez de faire votre premier pas vers de nouvelles connexions.': 'Your first card is out! You just took your first step towards new connections.',
    'Votre réseau grandit. Cap sur les 20 prochaines !': 'Your network is growing. On to the next 20!',
    'Votre réseau grandit. Continuez à cultiver vos rencontres !': 'Your network is growing. Keep nurturing your connections!',
    'Votre token a bien été actualisé .': 'Your token has been refreshed.',
    "Vous avez atteint la limite d'envoi de codes pour aujourd'hui, merci de réessayer demain .": "You've reached today's code limit, please try again tomorrow.",
    'Vous avez ravivé 5 relations !': 'You revived 5 relationships!',
    "Vous avez repris contact. C'est ainsi que les relations avancent.": 'You got back in touch. This is how relationships move forward.',
    'Vous avez reçu une demande de carte, merci de bien vouloir accepter ou refuser la demande .': 'You received a card request, please accept or decline it.',
    'Vous aviez prévu de reprendre contact.': 'You planned to get back in touch.',
    'Vous gardez une trace utile de vos rencontres .': 'You keep a useful record of your meetings.',
    'Vous gardez une trace utile de vos rencontres.': 'You keep a useful record of your meetings.',
    "Vous n'avez aucune validation en attente pour le moment, merci de reprendre la procédure .": 'You have no pending verification, please start again.',
    "Vous n'avez pas de session active jusqu'a présent, nous ne pouvons donnez suite à votre requête .": 'You have no active session, we cannot process your request.',
    'Vous prenez soin de vos relations !': 'You take care of your relationships!',
    'Vous suivez désormais cette entreprise .': 'You now follow this company.',
    'Votre demande de carte a été annulée.': 'Your card request has been cancelled.',
    'Cette demande a déjà reçu une réponse.': 'This request has already been answered.',
    '🔥 Vous êtes lancé !': "🔥 You're off to a great start!",
    '💪 Vous prenez le rythme !': "💪 You're getting into the rhythm!",
    '🏆 Un mois à cultiver vos relations !': '🏆 A month of nurturing your relationships!',
    '🚀 Votre réseau bénéficie de votre constance !': '🚀 Your network benefits from your consistency!',
    '👑 Vous faites de votre réseau une priorité !': '👑 You make your network a priority!',
    '🚀 Vous prenez de l\'avance !': "🚀 You're getting ahead!",
    "L'application mobile est en maintenance.": 'The mobile app is under maintenance.',
    "Maaleek fait peau neuve : l'application revient dans quelques instants.": 'Maaleek is getting a makeover: the app will be back in a moment.',
}).sort((a, b) => b[0].length - a[0].length);

/** Nettoyage : l'API écrit souvent « texte . » (espace avant le point). */
const tidy = (s: string) => s.replace(/\s+([.!?])(\s|$)/g, (_m, p, end) => (p === '.' ? '.' : ` ${p}`) + end).replace(/\.\s*\.$/, '.').trim();

export function translate(text: string | null | undefined, lang: Lang): string {
    if (text == null || lang !== 'en' || text.trim() === '') return text ?? '';
    const raw = text.trim();
    const exact = EXACT[raw] ?? EXACT[raw.replace(/\s+\.$/, ' .')];
    if (exact) return exact;

    let out = raw;
    for (const [re, rep] of PATTERNS) {
        re.lastIndex = 0;
        out = out.replace(re, rep as any);
    }
    for (const [fr, en] of FRAGMENTS) {
        if (out.includes(fr)) out = out.split(fr).join(en);
    }
    return out === raw ? raw : tidy(out);
}

/** Champs traduits dans les réponses (toasts, notifications listées…). */
const KEYS = new Set(['title', 'message', 'sms']);

export function translateBody<T>(body: T, lang: Lang, depth = 0): T {
    if (lang !== 'en' || body == null || depth > 4) return body;
    if (Array.isArray(body)) return body.map(v => translateBody(v, lang, depth + 1)) as unknown as T;
    if (typeof body !== 'object' || body instanceof Date) return body;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
        out[k] = typeof v === 'string' && KEYS.has(k) ? translate(v, lang) : translateBody(v, lang, depth + 1);
    }
    return out as T;
}
