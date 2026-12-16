import { langOf, translate, translateBody } from './translate';

describe('translate', () => {
  it('détecte la langue depuis Accept-Language', () => {
    expect(langOf('en-US,en;q=0.9')).toBe('en');
    expect(langOf('fr')).toBe('fr');
    expect(langOf(undefined)).toBe('fr');
  });

  it('laisse le français intact', () => {
    expect(translate('Relation active', 'fr')).toBe('Relation active');
  });

  it('traduit les titres et messages, pas les données', () => {
    const body: any = translateBody({ title: 'Succès', message: 'Relation active', content: { name: 'Succès' } }, 'en');
    expect(body.title).not.toBe('Succès');
    expect(body.content.name).toBe('Succès');
  });
});
