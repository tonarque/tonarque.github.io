import { describe, expect, it } from 'vitest';
import { buildBitmap, IsoError, pack, unpack } from './iso8583';
import { authorize, authCodeFor, buildRequest, type AuthorizationRequest } from './authorizer';

const base: AuthorizationRequest = {
  pan: '9990001234567890', ean: '7890000000017', quantity: 2, amountCents: 5780,
  terminalId: 'PDV00042', merchantId: 'FARMACIA0000123',
};
const now = new Date(2026, 10, 29, 15, 4, 5);

describe('ISO 8583 codec', () => {
  it('monta o bitmap primário', () => {
    expect(buildBitmap([2, 3, 4])).toBe('7000000000000000');
    expect(buildBitmap([2, 3, 4, 7, 11, 12, 13, 41, 42, 48, 49])).toBe('7238000000C18000');
  });

  it('liga o bit 1 quando há campos do bitmap secundário', () => {
    const bitmap = buildBitmap([2, 70]);
    expect(bitmap).toHaveLength(32);
    expect(bitmap.startsWith('C')).toBe(true);
  });

  it('faz ida e volta sem perder campos', () => {
    const msg = buildRequest(base, '000123', now);
    const raw = pack(msg);
    expect(raw.startsWith('01007238000000C18000')).toBe(true);
    expect(raw).toContain('169990001234567890'); // LLVAR do PAN
    expect(unpack(raw)).toEqual(msg);
  });

  it('rejeita valores inválidos e mensagens truncadas', () => {
    expect(() => pack({ mti: '0100', fields: { 4: '12a' } })).toThrow(IsoError);
    expect(() => pack({ mti: '0100', fields: { 99: 'x' } })).toThrow(IsoError);
    const raw = pack(buildRequest(base, '000123', now));
    expect(() => unpack(raw.slice(0, -3))).toThrow(IsoError);
  });
});

describe('Autorizador', () => {
  it('aprova e calcula o subsídio do programa', () => {
    const r = authorize(base, '000123', now);
    expect(r.responseCode).toBe('00');
    expect(r.subsidyCents).toBe(3468); // 60% de 57,80
    expect(r.customerPaysCents).toBe(2312);
    expect(r.response.fields[38]).toBe(authCodeFor(base.pan, '000123'));
    expect(unpack(r.responseRaw)).toEqual(r.response);
  });

  it.each([
    ['cartão desconhecido', { pan: '9990005555555555' }, '14'],
    ['cartão bloqueado', { pan: '9990000000001111' }, '62'],
    ['produto fora do programa', { ean: '7890000000048', amountCents: 2580 }, '57'],
    ['limite mensal', { quantity: 4, amountCents: 11560 }, '61'],
    ['valor divergente', { amountCents: 100 }, '13'],
  ])('recusa por %s', (_, patch, code) => {
    const r = authorize({ ...base, ...patch }, '000124', now);
    expect(r.approved).toBe(false);
    expect(r.responseCode).toBe(code);
    expect(r.response.fields[38]).toBeUndefined();
    expect(r.rules.filter((x) => x.status === 'fail')).toHaveLength(1);
  });
});
