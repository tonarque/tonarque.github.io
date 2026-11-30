import { describe, expect, it } from 'vitest';
import { authorize, type AuthorizationRequest } from './authorizer';
import { defaultRules, evaluateRules, RULE_TEMPLATES, validateRule, withField, type RuleDef } from './rules';

const base: AuthorizationRequest = {
  pan: '9990001234567890', ean: '7890000000017', quantity: 2, amountCents: 5780,
  terminalId: 'PDV00042', merchantId: 'FARMACIA0000123',
};
const now = new Date(2026, 10, 30, 10, 0, 0);
const byId = (rules: RuleDef[], id: string) => rules.find((r) => r.id === id)!;

describe('Motor de regras', () => {
  it('as regras padrão são válidas e aprovam a transação de exemplo', () => {
    const rules = defaultRules();
    expect(rules.every(validateRule)).toBe(true);
    expect(authorize(base, '000001', now, rules).responseCode).toBe('00');
  });

  it('desligar a regra de limite mensal aprova a compra que antes era recusada', () => {
    const big = { ...base, quantity: 4, amountCents: 11560 };
    expect(authorize(big, '000002', now).responseCode).toBe('61');

    const rules = defaultRules().map((r) => (r.id === 'monthly-limit' ? { ...r, enabled: false } : r));
    const result = authorize(big, '000002', now, rules);
    expect(result.responseCode).toBe('00');
    expect(result.rules.find((o) => o.id === 'monthly-limit')?.status).toBe('off');
  });

  it('respeita a ordem: a primeira regra que recusa decide e as seguintes não são avaliadas', () => {
    const rules = defaultRules();
    const blocked = { ...base, pan: '9990000000001111' };
    const result = authorize(blocked, '000003', now, rules);
    expect(result.responseCode).toBe('62');
    expect(result.rules.map((o) => o.status)).toEqual(['ok', 'fail', 'skip', 'skip', 'skip']);
  });

  it('aplica regras criadas a partir de modelos', () => {
    const template = RULE_TEMPLATES[0]!; // quantidade máxima 3, recusa 61
    const custom: RuleDef = { id: 'custom-1', name: template.name, enabled: true, builtIn: false, when: template.when, declineCode: template.declineCode };
    const rules = [...defaultRules().filter((r) => r.id !== 'monthly-limit'), custom];
    const ctx = { quantity: 5, amountCents: 14450, card: undefined, product: undefined };
    expect(evaluateRules([custom], ctx).responseCode).toBe('61');
    expect(authorize({ ...base, quantity: 3, amountCents: 8670 }, '000004', now, rules).responseCode).toBe('00');
  });

  it('compara um campo com outro campo e explica a decisão', () => {
    const rules = defaultRules();
    const result = authorize({ ...base, amountCents: 100 }, '000005', now, rules);
    const outcome = result.rules.find((o) => o.id === 'amount-matches');
    expect(result.responseCode).toBe('13');
    expect(outcome?.detail).toContain('Preço × quantidade');
    expect(outcome?.detail).toContain('R$');
  });

  it('ignora regras inválidas em vez de executá-las (campos, operadores e códigos fora da lista)', () => {
    const valid = byId(defaultRules(), 'card-active');
    const invalid: RuleDef[] = [
      { ...valid, id: 'x1', when: { ...valid.when, field: 'constructor' as never } },
      { ...valid, id: 'x2', when: { ...valid.when, op: 'gt' } },
      { ...valid, id: 'x3', when: { ...valid.when, value: { kind: 'literal', value: 'qualquer coisa' } } },
      { ...valid, id: 'x4', declineCode: '00' as never },
      { ...valid, id: 'x5', when: { ...valid.when, value: { kind: 'field', field: 'cardStatus' } } },
    ];
    for (const r of invalid) expect(validateRule(r)).toBe(false);

    const blocked = { ...base, pan: '9990000000001111' };
    const result = authorize(blocked, '000006', now, invalid);
    expect(result.responseCode).toBe('00');
    expect(result.rules.every((o) => o.status === 'off')).toBe(true);
  });

  it('ao trocar o campo, ajusta operador e valor para manter a regra válida', () => {
    const r = withField(byId(defaultRules(), 'card-active'), 'quantity');
    expect(validateRule(r)).toBe(true);
    expect(r.when.field).toBe('quantity');
  });

  it('a regra continua válida depois de serializada e lida de volta como JSON', () => {
    const roundTrip = JSON.parse(JSON.stringify(defaultRules())) as RuleDef[];
    expect(roundTrip.every(validateRule)).toBe(true);
  });
});
