/**
 * Motor de regras declarativo. Cada regra é um dado (JSON), não código: um campo, um operador e um valor,
 * escolhidos de listas fechadas. O interpretador só conhece esses campos e operadores, então uma regra
 * nunca executa nada além de uma comparação, mesmo se vier editada pelo usuário.
 */
import { formatCents, products, RESPONSE_TEXT, type Card, type Product, type Program } from './catalog';

export interface RuleContext {
  quantity: number;
  amountCents: number;
  card?: Card;
  product?: Product;
  program?: Program;
}

export type ValueType = 'bool' | 'number' | 'money' | 'status' | 'product';
type Primitive = string | number | boolean;

interface FieldDef {
  label: string;
  type: ValueType;
  get: (c: RuleContext) => Primitive | undefined;
}

export const FIELDS = {
  cardRegistered: { label: 'Cartão cadastrado', type: 'bool', get: (c) => Boolean(c.card) },
  cardStatus: { label: 'Situação do cartão', type: 'status', get: (c) => (c.card ? (c.card.active ? 'ativo' : 'bloqueado') : undefined) },
  productCovered: {
    label: 'Medicamento coberto pelo programa', type: 'bool',
    get: (c) => Boolean(c.product && c.card && c.product.programs.includes(c.card.programId)),
  },
  monthUnits: { label: 'Unidades no mês com esta compra', type: 'number', get: (c) => (c.card?.usedThisMonth ?? 0) + c.quantity },
  programLimit: { label: 'Limite mensal do programa', type: 'number', get: (c) => c.program?.monthlyLimit ?? 0 },
  quantity: { label: 'Quantidade', type: 'number', get: (c) => c.quantity },
  amount: { label: 'Valor enviado', type: 'money', get: (c) => c.amountCents },
  expectedAmount: { label: 'Preço × quantidade', type: 'money', get: (c) => (c.product ? c.product.priceCents * c.quantity : undefined) },
  product: { label: 'Medicamento', type: 'product', get: (c) => c.product?.ean },
} satisfies Record<string, FieldDef>;

export type FieldId = keyof typeof FIELDS;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const OPERATORS = {
  eq: { test: (a: Primitive | undefined, b: Primitive | undefined) => a !== undefined && a === b },
  ne: { test: (a: Primitive | undefined, b: Primitive | undefined) => a !== b },
  gt: { test: (a: Primitive | undefined, b: Primitive | undefined) => isNum(a) && isNum(b) && a > b },
  gte: { test: (a: Primitive | undefined, b: Primitive | undefined) => isNum(a) && isNum(b) && a >= b },
  lt: { test: (a: Primitive | undefined, b: Primitive | undefined) => isNum(a) && isNum(b) && a < b },
  lte: { test: (a: Primitive | undefined, b: Primitive | undefined) => isNum(a) && isNum(b) && a <= b },
};

export type OperatorId = keyof typeof OPERATORS;

const OPERATORS_BY_TYPE: Record<ValueType, OperatorId[]> = {
  bool: ['eq', 'ne'],
  status: ['eq', 'ne'],
  product: ['eq', 'ne'],
  number: ['gt', 'gte', 'lt', 'lte', 'eq', 'ne'],
  money: ['ne', 'eq', 'gt', 'lt'],
};

const NUMERIC_LABELS: Record<OperatorId, string> = {
  eq: 'é igual a', ne: 'é diferente de', gt: 'é maior que', gte: 'é maior ou igual a', lt: 'é menor que', lte: 'é menor ou igual a',
};

export function operatorLabel(op: OperatorId, type: ValueType): string {
  if (type === 'number' || type === 'money') return NUMERIC_LABELS[op];
  return op === 'eq' ? 'é' : 'não é';
}

export const operatorsFor = (field: FieldId): OperatorId[] => OPERATORS_BY_TYPE[FIELDS[field].type];

export type Operand = { kind: 'field'; field: FieldId } | { kind: 'literal'; value: Primitive };

export interface OperandOption { operand: Operand; label: string }

const LITERALS: Record<ValueType, { value: Primitive; label: string }[]> = {
  bool: [{ value: false, label: 'falso' }, { value: true, label: 'verdadeiro' }],
  status: [{ value: 'bloqueado', label: 'Bloqueado' }, { value: 'ativo', label: 'Ativo' }],
  product: products.map((p) => ({ value: p.ean, label: p.name })),
  number: [1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({ value: n, label: String(n) })),
  money: [1000, 5000, 10000, 20000].map((n) => ({ value: n, label: formatCents(n) })),
};

/** Valores aceitos para comparar com um campo: literais do mesmo tipo ou outros campos do mesmo tipo. */
export function operandOptions(field: FieldId): OperandOption[] {
  const type = FIELDS[field].type;
  const fieldRefs = (Object.keys(FIELDS) as FieldId[])
    .filter((id) => id !== field && FIELDS[id].type === type && (type === 'number' || type === 'money'))
    .map((id) => ({ operand: { kind: 'field', field: id } as Operand, label: FIELDS[id].label }));
  const literals = LITERALS[type].map((l) => ({ operand: { kind: 'literal', value: l.value } as Operand, label: l.label }));
  return [...fieldRefs, ...literals];
}

export function operandLabel(operand: Operand, field: FieldId): string {
  if (operand.kind === 'field') return FIELDS[operand.field].label;
  const found = LITERALS[FIELDS[field].type].find((l) => l.value === operand.value);
  return found ? found.label : String(operand.value);
}

export const DECLINE_CODES = ['14', '62', '57', '61', '13', '12'] as const;
export type DeclineCode = (typeof DECLINE_CODES)[number];

export interface RuleDef {
  id: string;
  name: string;
  enabled: boolean;
  builtIn: boolean;
  when: { field: FieldId; op: OperatorId; value: Operand };
  declineCode: DeclineCode;
}

export type RuleStatus = 'ok' | 'fail' | 'skip' | 'off';
export interface RuleOutcome { id: string; rule: string; status: RuleStatus; detail: string }

/** Confere se a regra só usa campos, operadores, valores e códigos permitidos. */
const isFieldId = (id: unknown): id is FieldId => typeof id === 'string' && Object.hasOwn(FIELDS, id);
const isOperatorId = (id: unknown): id is OperatorId => typeof id === 'string' && Object.hasOwn(OPERATORS, id);

export function validateRule(rule: RuleDef): boolean {
  // Só propriedades próprias: nomes como "constructor" ou "__proto__" não são campos.
  if (!isFieldId(rule.when?.field) || !isOperatorId(rule.when.op)) return false;
  const field: FieldDef = FIELDS[rule.when.field];
  if (!operatorsFor(rule.when.field).includes(rule.when.op)) return false;
  if (!(DECLINE_CODES as readonly string[]).includes(rule.declineCode)) return false;
  const value = rule.when.value;
  if (value?.kind === 'field') return isFieldId(value.field) && value.field !== rule.when.field && FIELDS[value.field].type === field.type;
  if (value?.kind === 'literal') return LITERALS[field.type].some((l) => l.value === value.value);
  return false;
}

function formatValue(type: ValueType, value: Primitive | undefined): string {
  if (value === undefined) return 'sem valor';
  if (type === 'money' && typeof value === 'number') return formatCents(value);
  if (type === 'bool') return value ? 'verdadeiro' : 'falso';
  if (type === 'status') return value === 'ativo' ? 'Ativo' : 'Bloqueado';
  if (type === 'product') return products.find((p) => p.ean === value)?.name ?? String(value);
  return String(value);
}

/** Avalia as regras em ordem; a primeira regra ativa cuja condição é verdadeira recusa a transação. */
export function evaluateRules(rules: readonly RuleDef[], ctx: RuleContext): { responseCode: string; outcomes: RuleOutcome[] } {
  let responseCode = '00';
  const outcomes = rules.map((rule): RuleOutcome => {
    const base = { id: rule.id, rule: rule.name };
    if (!rule.enabled) return { ...base, status: 'off', detail: 'Desativada' };
    if (!validateRule(rule)) return { ...base, status: 'off', detail: 'Regra inválida, ignorada' };
    if (responseCode !== '00') return { ...base, status: 'skip', detail: 'Não avaliada: a transação já foi recusada' };

    const field = FIELDS[rule.when.field];
    const actual = field.get(ctx);
    const value = rule.when.value;
    const expected = value.kind === 'field' ? FIELDS[value.field].get(ctx) : value.value;
    const matched = OPERATORS[rule.when.op].test(actual, expected);
    const explanation = `${field.label} = ${formatValue(field.type, actual)}; condição: ${operatorLabel(rule.when.op, field.type)} ${operandLabel(value, rule.when.field)}${value.kind === 'field' ? ` (${formatValue(field.type, expected)})` : ''}`;
    if (matched) {
      responseCode = rule.declineCode;
      return { ...base, status: 'fail', detail: `${explanation}. Recusa com ${rule.declineCode} · ${RESPONSE_TEXT[rule.declineCode]}` };
    }
    return { ...base, status: 'ok', detail: `${explanation}. Condição não atendida, segue` };
  });
  return { responseCode, outcomes };
}

const rule = (id: string, name: string, field: FieldId, op: OperatorId, value: Operand, declineCode: DeclineCode): RuleDef => ({
  id, name, enabled: true, builtIn: true, when: { field, op, value }, declineCode,
});

/** As cinco regras do autorizador, equivalentes às da API .NET. */
export function defaultRules(): RuleDef[] {
  return [
    rule('card-registered', 'Cartão cadastrado', 'cardRegistered', 'eq', { kind: 'literal', value: false }, '14'),
    rule('card-active', 'Cartão ativo', 'cardStatus', 'eq', { kind: 'literal', value: 'bloqueado' }, '62'),
    rule('product-covered', 'Produto coberto', 'productCovered', 'eq', { kind: 'literal', value: false }, '57'),
    rule('monthly-limit', 'Limite mensal', 'monthUnits', 'gt', { kind: 'field', field: 'programLimit' }, '61'),
    rule('amount-matches', 'Valor confere', 'amount', 'ne', { kind: 'field', field: 'expectedAmount' }, '13'),
  ];
}

/** Modelos para criar regras novas no editor. */
export const RULE_TEMPLATES: { name: string; when: RuleDef['when']; declineCode: DeclineCode }[] = [
  { name: 'Quantidade máxima por compra', when: { field: 'quantity', op: 'gt', value: { kind: 'literal', value: 3 } }, declineCode: '61' },
  { name: 'Medicamento bloqueado', when: { field: 'product', op: 'eq', value: { kind: 'literal', value: '7890000000048' } }, declineCode: '57' },
  { name: 'Valor máximo por compra', when: { field: 'amount', op: 'gt', value: { kind: 'literal', value: 10000 } }, declineCode: '13' },
];

/** Ajusta operador e valor quando o campo muda, para a regra continuar válida. */
export function withField(r: RuleDef, field: FieldId): RuleDef {
  const ops = operatorsFor(field);
  const op = ops.includes(r.when.op) ? r.when.op : ops[0]!;
  const options = operandOptions(field);
  return { ...r, when: { field, op, value: options[0]!.operand } };
}
