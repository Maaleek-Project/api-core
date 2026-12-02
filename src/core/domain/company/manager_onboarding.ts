/**
 * Désignation du gérant lors de la création d'une entreprise (console admin).
 * Fonctions pures : testables sans base de données.
 */

export type ManagerEligibility =
    | { eligible: true }
    | { eligible: false; reason: string };

/**
 * Un utilisateur déjà inscrit peut devenir gérant s'il s'agit d'un compte utilisateur
 * (Customer) actif, qui ne gère pas déjà une entreprise.
 */
export function managerEligibility(account: { locked?: boolean | null; entity: { code: string } }, managedCompany?: string | null): ManagerEligibility {
    if (account.locked) return { eligible: false, reason: 'Ce compte est bloqué .' };
    if (managedCompany) return { eligible: false, reason: `Cette personne gère déjà l'entreprise ${managedCompany} .` };
    if (account.entity.code !== 'Customer') return { eligible: false, reason: 'Ce numéro appartient à un compte qui ne peut pas être désigné gérant .' };
    return { eligible: true };
}

/** SMS envoyé au gérant dont le compte vient d'être créé. */
export function newManagerSms(p: { firstName: string; company: string; number: string; companyEmail: string; password: string }): string {
    return `Bonjour ${p.firstName}, votre compte Maaleek a été créé : vous êtes gérant(e) de ${p.company}. `
        + `App Maaleek : numéro ${p.number}, mot de passe ${p.password}. `
        + `Espace entreprise : ${p.companyEmail}, même mot de passe. Pensez à le modifier.`;
}
