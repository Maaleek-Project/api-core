import { companyMoveMessage, isRealFcmToken } from './company_move';

describe('company_move', () => {
    it('annonce une arrivée et un départ', () => {
        expect(companyMoveMessage('Mme Awa Koné', 'Baticorp', 'joined').message)
            .toBe("Mme Awa Koné a rejoint l'entreprise Baticorp. Sa carte de visite est à jour.");
        expect(companyMoveMessage('Mme Awa Koné', 'Baticorp', 'left').message)
            .toBe("Mme Awa Koné ne fait plus partie de l'effectif de Baticorp.");
    });

    it('ignore les jetons FCM fictifs', () => {
        expect(isRealFcmToken('0700000000@fcm.com')).toBe(false);
        expect(isRealFcmToken('0700000000@fcm')).toBe(false);
        expect(isRealFcmToken('')).toBe(false);
        expect(isRealFcmToken('dGVzdC10b2tlbg:APA91b')).toBe(true);
    });
});
