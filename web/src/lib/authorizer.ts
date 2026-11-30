/**
 * Simulador de autorizador de PBM (benefício em medicamentos).
 * Espelha a lógica da API .NET em api/src/Authorizer.Api: monta a mensagem 0100,
 * decodifica como se tivesse chegado pelo socket, avalia as regras em ordem e devolve a 0110.
 * Catálogo, cartões e preços são fictícios.
 */
import { cards, products, programs, RESPONSE_TEXT } from './catalog';
import { pack, unpack, type IsoMessage } from './iso8583';
import { defaultRules, evaluateRules, type RuleDef, type RuleOutcome } from './rules';

export { cards, products, programs, RESPONSE_TEXT } from './catalog';
export type { Card, Product, Program } from './catalog';
export type { RuleOutcome, RuleStatus } from './rules';

/** Cartões cadastrados na base (o último da lista de exemplo não está). */
const cardBase = new Map(cards.filter((c) => c.programId).map((c) => [c.pan, c]));
const productBase = new Map(products.map((p) => [p.ean, p]));
const programBase = new Map(programs.map((p) => [p.id, p]));

export interface AuthorizationRequest {
  pan: string;
  ean: string;
  quantity: number;
  amountCents: number;
  terminalId: string;
  merchantId: string;
}

export interface AuthorizationResult {
  approved: boolean;
  responseCode: string;
  responseText: string;
  authCode?: string;
  totalCents: number;
  subsidyCents: number;
  customerPaysCents: number;
  rules: RuleOutcome[];
  request: IsoMessage;
  response: IsoMessage;
  requestRaw: string;
  responseRaw: string;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const digits12 = (n: number) => String(n).padStart(12, '0');

/** Código de autorização determinístico (hash FNV-1a de PAN + STAN), sempre 6 dígitos. */
export function authCodeFor(pan: string, stan: string): string {
  let h = 0x811c9dc5;
  for (const ch of pan + stan) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return String(h % 1_000_000).padStart(6, '0');
}

export function parseField48(value: string): { ean: string; quantity: number } {
  const parts = new Map(value.split(';').map((kv) => kv.split('=') as [string, string]));
  return { ean: parts.get('EAN') ?? '', quantity: Number(parts.get('QTD') ?? '0') };
}

export function buildRequest(req: AuthorizationRequest, stan: string, now: Date): IsoMessage {
  const mmdd = pad2(now.getMonth() + 1) + pad2(now.getDate());
  const hhmmss = pad2(now.getHours()) + pad2(now.getMinutes()) + pad2(now.getSeconds());
  return {
    mti: '0100',
    fields: {
      2: req.pan,
      3: '000000',
      4: digits12(req.amountCents),
      7: mmdd + hhmmss,
      11: stan,
      12: hhmmss,
      13: mmdd,
      41: req.terminalId,
      42: req.merchantId,
      48: `EAN=${req.ean};QTD=${req.quantity}`,
      49: '986',
    },
  };
}

export function authorize(
  req: AuthorizationRequest,
  stan = '000001',
  now = new Date(),
  ruleSet: readonly RuleDef[] = defaultRules(),
): AuthorizationResult {
  const request = buildRequest(req, stan, now);
  const requestRaw = pack(request);

  // Do lado do autorizador: decodifica o que chegou pelo "socket".
  const incoming = unpack(requestRaw);
  const f = incoming.fields;
  const { ean, quantity } = parseField48(f[48] ?? '');
  const card = cardBase.get(f[2] ?? '');
  const product = productBase.get(ean);
  const program = card ? programBase.get(card.programId) : undefined;
  const amountCents = Number(f[4] ?? '0');
  const ctx = { quantity, amountCents, card, product, program };
  const pan = f[2] ?? '';

  // Regras avaliadas como dados (veja rules.ts): a primeira regra ativa que recusa define o DE39.
  const { responseCode, outcomes } = evaluateRules(ruleSet, ctx);

  const approved = responseCode === '00';
  const totalCents = amountCents;
  const subsidyCents = approved && program ? Math.round((totalCents * program.discountPct) / 100) : 0;
  const customerPaysCents = approved ? totalCents - subsidyCents : 0;
  const authCode = approved ? authCodeFor(pan, f[11] ?? '') : undefined;

  const echo = [2, 3, 4, 7, 11, 12, 13, 41, 42, 49] as const;
  const fields: Record<number, string> = {};
  for (const id of echo) fields[id] = f[id] ?? '';
  fields[37] = (f[13] ?? '') + (f[12] ?? '').slice(0, 4) + (f[11] ?? '').slice(-4);
  if (authCode) fields[38] = authCode;
  fields[39] = responseCode;
  if (approved) fields[54] = `SUBSIDIO=${digits12(subsidyCents)};CLIENTE=${digits12(customerPaysCents)}`;
  const response: IsoMessage = { mti: '0110', fields };

  return {
    approved, responseCode, responseText: RESPONSE_TEXT[responseCode] ?? 'Recusada', authCode,
    totalCents, subsidyCents, customerPaysCents, rules: outcomes,
    request: incoming, response, requestRaw, responseRaw: pack(response),
  };
}
