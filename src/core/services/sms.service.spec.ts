import { SmsService, smsSegments, toWassoyaNumber } from './sms.service';

describe('SmsService (Wassoya)', () => {
    const env = { ...process.env };
    let fetchMock: jest.Mock;

    beforeEach(() => {
        process.env.SMS_API_KEY = 'wk_test';
        delete process.env.SMS_SENDER;
        delete process.env.SMS_API_URL;
        fetchMock = jest.fn();
        (global as any).fetch = fetchMock;
    });
    afterAll(() => { process.env = env; });

    it('normalise le numéro au format international sans +', () => {
        expect(toWassoyaNumber('+225 07 00 00 00 00')).toBe('2250700000000');
        expect(toWassoyaNumber('002250700000000')).toBe('2250700000000');
        expect(toWassoyaNumber('2250700000000')).toBe('2250700000000');
    });

    it('envoie POST /sms/messages avec la clé, l\'expéditeur maaleek et le numéro', async () => {
        fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: { id: '1', status: 'SUBMITTED' } }) });
        const ok = await new SmsService().send('+2250700000000', 'Votre code est 4821');
        expect(ok).toBe(true);
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('https://api.wassoya.com/sms/messages');
        expect(init.method).toBe('POST');
        expect(init.headers.Authorization).toBe('Bearer wk_test');
        expect(JSON.parse(init.body)).toEqual({ from: 'maaleek', to: '2250700000000', content: 'Votre code est 4821' });
    });

    it('retourne false sur une erreur Wassoya sans lever', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 402, json: async () => ({ success: false, error: 'Insufficient balance' }) });
        await expect(new SmsService().send('2250700000000', 'x')).resolves.toBe(false);
        fetchMock.mockRejectedValue(new Error('network'));
        await expect(new SmsService().send('2250700000000', 'x')).resolves.toBe(false);
    });

    it('n\'appelle pas l\'API sans clé', async () => {
        delete process.env.SMS_API_KEY;
        await expect(new SmsService().send('2250700000000', 'x')).resolves.toBe(false);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('smsSegments', () => {
    it('compte les segments GSM-7 et Unicode', () => {
        expect(smsSegments('')).toBe(0);
        expect(smsSegments('a'.repeat(160))).toBe(1);
        expect(smsSegments('a'.repeat(161))).toBe(2);
        expect(smsSegments('Votre carte est prête à être partagée')).toBe(1);
        expect(smsSegments('Bonjour 👋'.padEnd(71, 'x'))).toBe(2);
    });
});

describe('SmsService.campaign / balance', () => {
    beforeEach(() => { process.env.SMS_API_KEY = 'wk_test'; });

    it('envoie POST /sms/campaigns avec des numéros dédoublonnés', async () => {
        const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: { campaignId: 'cmp_1', totalRecipients: 2, totalCost: 30 } }) });
        (global as any).fetch = fetchMock;
        const r = await new SmsService().campaign('Promo', ['+225 0700000000', '2250700000000', '2250700000001'], 'Hello');
        expect(r).toMatchObject({ ok: true, campaignId: 'cmp_1', totalRecipients: 2, totalCost: 30 });
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('https://api.wassoya.com/sms/campaigns');
        expect(JSON.parse(init.body)).toEqual({ from: 'maaleek', to: ['2250700000000', '2250700000001'], content: 'Hello', campaignName: 'Promo' });
    });

    it('signale le solde insuffisant (402)', async () => {
        (global as any).fetch = jest.fn().mockResolvedValue({ ok: false, status: 402, json: async () => ({ success: false, error: 'Insufficient balance' }) });
        await expect(new SmsService().campaign('Promo', ['2250700000000'], 'Hello')).resolves.toMatchObject({ ok: false, status: 402 });
    });

    it('lit le solde', async () => {
        (global as any).fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: { balance: 4985, currency: 'XOF' } }) });
        await expect(new SmsService().balance()).resolves.toEqual({ balance: 4985, currency: 'XOF' });
    });
});
