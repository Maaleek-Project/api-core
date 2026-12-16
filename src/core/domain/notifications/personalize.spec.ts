import { isPersonalized, personalize } from './personalize';

describe('personalize', () => {
  it('remplace les variables', () => {
    expect(personalize('Bonjour {prenom}, {entreprise} vous attend !', { firstName: 'Awa Marie', lastName: 'KOUAME', company: 'ACME' }))
      .toBe('Bonjour Awa, ACME vous attend !');
  });

  it('retire proprement une variable vide', () => {
    expect(personalize('Bonjour {prenom}, découvrez la nouveauté.', {})).toBe('Bonjour, découvrez la nouveauté.');
    expect(personalize('Merci {prenom} !', {})).toBe('Merci !');
  });

  it('détecte un message personnalisé', () => {
    expect(isPersonalized('Salut {Prenom}')).toBe(true);
    expect(isPersonalized('Salut à tous')).toBe(false);
  });
});
