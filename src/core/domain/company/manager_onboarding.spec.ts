import { managerEligibility, newManagerSms } from './manager_onboarding';

describe('manager_onboarding', () => {
    const customer = { locked: false, entity: { code: 'Customer' } };

    it('accepte un utilisateur inscrit qui ne gère aucune entreprise', () => {
        expect(managerEligibility(customer)).toEqual({ eligible: true });
    });

    it('refuse un compte bloqué, un gérant existant ou un compte non utilisateur', () => {
        expect(managerEligibility({ ...customer, locked: true }).eligible).toBe(false);
        expect(managerEligibility(customer, 'Soft Agency')).toEqual({
            eligible: false, reason: "Cette personne gère déjà l'entreprise Soft Agency .",
        });
        expect(managerEligibility({ locked: false, entity: { code: 'Manager' } }).eligible).toBe(false);
    });

    it('rédige le SMS du nouveau gérant avec ses accès', () => {
        const sms = newManagerSms({ firstName: 'Awa', company: 'Baticorp', number: '0700000000', companyEmail: 'contact@baticorp.ci', password: 'Secret@1' });
        expect(sms).toContain('gérant(e) de Baticorp');
        expect(sms).toContain('numéro 0700000000, mot de passe Secret@1');
        expect(sms).toContain('contact@baticorp.ci');
    });
});
