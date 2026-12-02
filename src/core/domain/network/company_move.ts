/** Annonce au réseau d'une arrivée / d'un départ d'entreprise (fonctions pures). */

export type CompanyMove = 'joined' | 'left';

/** Message annoncé au réseau (pur, testable). */
export function companyMoveMessage(person: string, company: string, move: CompanyMove): { title: string; message: string } {
    return move === 'joined'
        ? { title: '💼 Nouveau poste', message: `${person} a rejoint l'entreprise ${company}. Sa carte de visite est à jour.` }
        : { title: '💼 Changement de poste', message: `${person} ne fait plus partie de l'effectif de ${company}.` };
}

/** Jeton FCM exploitable (les comptes créés par une entreprise ont un jeton fictif « …@fcm »). */
export function isRealFcmToken(token?: string | null): token is string {
    return !!token && !/@fcm(\.com)?$/.test(token);
}
