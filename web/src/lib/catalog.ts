/** Cadastros fictícios usados pelo simulador e pelo motor de regras. */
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

export const RESPONSE_TEXT: Record<string, string> = {
  '00': 'Aprovada',
  '12': 'Transação inválida',
  '13': 'Valor inválido',
  '14': 'Cartão inválido',
  '57': 'Produto não coberto pelo programa',
  '61': 'Limite mensal excedido',
  '62': 'Cartão bloqueado',
};

export const formatCents = (cents: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
