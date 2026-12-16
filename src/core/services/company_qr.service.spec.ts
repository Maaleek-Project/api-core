import { CompanyQrService } from './company_qr.service';

describe('CompanyQrService', () => {
  const service = new CompanyQrService();
  const company = { id: '3f2a1c9e-1b2c-4d5e-8f90-123456789abc', name: 'ACME' };

  afterEach(() => jest.restoreAllMocks());

  it('génère un QR signé sans logo', async () => {
    const qr = await service.svg({ ...company, logo: null });
    expect(qr.link).toMatch(/\/c\/3f2a1c9e-1b2c-4d5e-8f90-123456789abc\.[A-Za-z0-9_-]{16}$/);
    expect(qr.svg.startsWith('<svg')).toBe(true);
    expect(qr.svg).not.toContain('<image');
  });

  it('intègre le logo au centre', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(png, { headers: { 'content-type': 'image/png' } }) as any);
    const qr = await service.svg({ ...company, logo: 'https://cdn.example.com/logo.png' });
    expect(qr.svg).toContain('<image href="data:image/png;base64,');
  });

  it("reste lisible si le logo n'est pas joignable", async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('timeout'));
    const qr = await service.svg({ ...company, logo: 'https://cdn.example.com/logo.png' });
    expect(qr.svg).not.toContain('<image');
  });
});
