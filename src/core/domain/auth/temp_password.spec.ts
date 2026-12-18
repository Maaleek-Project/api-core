import { appointedManagerSms, businessResetSms, generateTempPassword, maskPhone } from './temp_password';

describe('mots de passe provisoires', () => {
    it('génère un mot de passe de 10 caractères avec majuscule, minuscule et chiffre', () => {
        for (let i = 0; i < 50; i++) {
            const p = generateTempPassword();
            expect(p).toMatch(/^[A-Z][a-z][2-9][a-z]-[A-Z][a-z][2-9][a-z][2-9]$/);
            expect(p).not.toMatch(/[0O1Il]/);
        }
    });

    it('ne génère pas deux fois le même mot de passe', () => {
        const set = new Set(Array.from({ length: 200 }, () => generateTempPassword()));
        expect(set.size).toBe(200);
    });

    it('masque le numéro', () => {
        expect(maskPhone('225', '07 08 22 78 17')).toBe('+225 ••• 17');
    });

    it('rédige des SMS courts contenant le mot de passe', () => {
        const reset = businessResetSms({ company: 'Atelier Horizon', email: 'contact@horizon.ci', password: 'Ab3d-Ef5g7' });
        expect(reset).toContain('Ab3d-Ef5g7');
        expect(reset.length).toBeLessThanOrEqual(400);
        expect(appointedManagerSms({ firstName: 'Awa', company: 'Atelier Horizon', email: 'contact@horizon.ci', password: 'Ab3d-Ef5g7' }))
            .toContain('contact@horizon.ci, mot de passe Ab3d-Ef5g7');
    });
});
