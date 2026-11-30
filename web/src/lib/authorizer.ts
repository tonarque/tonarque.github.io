/**
 * Simulador de autorizador de PBM (benefício em medicamentos).
 * Espelha a lógica da API .NET em api/src/Authorizer.Api: monta a mensagem 0100,
 * decodifica como se tivesse chegado pelo socket, avalia as regras em ordem e devolve a 0110.
 * Catálogo, cartões e preços são fictícios.
 */
import { pack, unpack, type IsoMessage } from './iso8583';

export interface Program { id: string; name: string; discountPct: number; monthlyLimit: number }
export interface Card { pan: string; label: string; programId: string; active: boolean; usedThisMonth: number }
export interface Product { ean: string; name: string; priceCents: number; programs: string[] }

export const programs: Program[] = [
  { id: 'VIVA', name: 'Programa Viva+', discountPct: 60, monthlyLimit: 4 },
  { id: 'CUIDAR', name: 'Cuidar Sempre', discountPct: 35, monthlyLimit: 6 },
];

export const cards: Card[] = [
  { pan: '9990001234567890', label: 'Ativo · Programa Viva+', programId: 'VIVA', active: true, usedThisMonth: 1 },
  { pan: '9990009876543210', label: 'Ativo · Cuidar Sempre', programId: 'CUIDAR', active: true, usedThisMonth: 0 },
  { pan: '9990000000001111', label: 'Bloqueado · Programa Viva+', programId: 'VIVA', active: false, usedThisMonth: 0 },
  { pan: '9990005555555555', label: 'Não cadastrado', programId: '', active: false, usedThisMonth: 0 },
];

export const products: Product[] = [
  { ean: '7890000000017', name: 'Losartana 50 mg · 30 comp.', priceCents: 2890, programs: ['VIVA', 'CUIDAR'] },
  { ean: '7890000000024', name: 'Atorvastatina 20 mg · 30 comp.', priceCents: 5490, programs: ['VIVA'] },
  { ean: '7890000000031', name: 'Metformina 850 mg · 30 comp.', priceCents: 1590, programs: ['VIVA', 'CUIDAR'] },
  { ean: '7890000000048', name: 'Dipirona 1 g · 10 comp.', priceCents: 1290, programs: [] },
];

/** Cartões cadastrados na base (o último da lista de exemplo não está). */
const cardBase = new Map(cards.filter((c) => c.programId).map((c) => [c.pan, c]));
const productBase = new Map(products.map((p) => [p.ean, p]));
const programBase = new Map(programs.map((p) => [p.id, p]));

export const RESPONSE_TEXT: Record<string, string> = {
  '00': 'Aprovada',
  '12': 'Transação inválida',
  '13': 'Valor inválido',
  '14': 'Cartão inválido',
  '57': 'Produto não coberto pelo programa',
  '61': 'Limite mensal excedido',
  '62': 'Cartão bloqueado',
};

export interface AuthorizationRequest {
  pan: string;
  ean: string;
  quantity: number;
  amountCents: number;
  terminalId: string;
  merchantId: string;
}

export type RuleStatus = 'ok' | 'fail' | 'skip';
export interface RuleOutcome { rule: string; status: RuleStatus; detail: string }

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

interface Context { pan: string; ean: string; quantity: number; amountCents: number; card?: Card; product?: Product; program?: Program }
interface Rule { name: string; declineCode: string; check: (c: Context) => string | null }

/** Regras avaliadas em ordem; a primeira que recusa define o código de resposta. Retornam null quando passam. */
export const rules: Rule[] = [
  { name: 'Cartão cadastrado', declineCode: '14', check: (c) => (c.card ? null : 'Cartão não encontrado na base') },
  { name: 'Cartão ativo', declineCode: '62', check: (c) => (c.card?.active ? null : 'Cartão bloqueado pelo programa') },
  {
    name: 'Produto coberto', declineCode: '57',
    check: (c) => (c.product && c.card && c.product.programs.includes(c.card.programId) ? null : 'Produto fora da lista do programa'),
  },
  {
    name: 'Limite mensal', declineCode: '61',
    check: (c) => {
      const limit = c.program?.monthlyLimit ?? 0;
      const used = c.card?.usedThisMonth ?? 0;
      return used + c.quantity <= limit ? null : `Já usou ${used} de ${limit} unidades no mês`;
    },
  },
  {
    name: 'Valor confere', declineCode: '13',
    check: (c) => (c.product && c.amountCents === c.product.priceCents * c.quantity ? null : 'Valor diferente do preço cadastrado'),
  },
];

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

export function authorize(req: AuthorizationRequest, stan = '000001', now = new Date()): AuthorizationResult {
  const request = buildRequest(req, stan, now);
  const requestRaw = pack(request);

  // Do lado do autorizador: decodifica o que chegou pelo "socket".
  const incoming = unpack(requestRaw);
  const f = incoming.fields;
  const { ean, quantity } = parseField48(f[48] ?? '');
  const card = cardBase.get(f[2] ?? '');
  const product = productBase.get(ean);
  const ctx: Context = {
    pan: f[2] ?? '', ean, quantity, amountCents: Number(f[4] ?? '0'),
    card, product, program: card ? programBase.get(card.programId) : undefined,
  };

  let responseCode = '00';
  const outcomes: RuleOutcome[] = rules.map((r) => {
    if (responseCode !== '00') return { rule: r.name, status: 'skip', detail: 'Não avaliada' };
    const failure = r.check(ctx);
    if (failure) {
      responseCode = r.declineCode;
      return { rule: r.name, status: 'fail', detail: failure };
    }
    return { rule: r.name, status: 'ok', detail: 'OK' };
  });

  const approved = responseCode === '00';
  const totalCents = ctx.amountCents;
  const subsidyCents = approved && ctx.program ? Math.round((totalCents * ctx.program.discountPct) / 100) : 0;
  const customerPaysCents = approved ? totalCents - subsidyCents : 0;
  const authCode = approved ? authCodeFor(ctx.pan, f[11] ?? '') : undefined;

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
