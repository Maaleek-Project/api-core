import { companyQrLink, signCompany, verifyCompanySignature } from './company_qr';

describe('company QR', () => {
  const id = '3f2a1c9e-1b2c-4d5e-8f90-123456789abc';

  it('signe et vérifie', () => {
    const sig = signCompany(id, 's3cret');
    expect(sig).toHaveLength(16);
    expect(verifyCompanySignature(id, sig, 's3cret')).toBe(true);
  });

  it('refuse un QR fabriqué ou modifié', () => {
    const sig = signCompany(id, 's3cret');
    expect(verifyCompanySignature('autre-entreprise-id', sig, 's3cret')).toBe(false);
    expect(verifyCompanySignature(id, sig, 'autre-secret')).toBe(false);
    expect(verifyCompanySignature(id, undefined, 's3cret')).toBe(false);
  });

  it('construit le lien', () => {
    expect(companyQrLink('https://maaleek.com/', id, 's')).toMatch(new RegExp(`^https://maaleek.com/c/${id}\\.[A-Za-z0-9_-]{16}$`));
  });
});
