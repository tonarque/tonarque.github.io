/**
 * Codec ISO 8583 (versão 1987, representação ASCII) com o subconjunto de campos
 * usado pelo simulador. A mesma especificação existe em C# em api/src/Authorizer.Api/Iso8583.
 */
export type FieldFormat = 'fixed' | 'llvar' | 'lllvar';

export interface FieldSpec {
  id: number;
  name: string;
  format: FieldFormat;
  /** Tamanho fixo ou tamanho máximo para campos variáveis. */
  length: number;
  numeric: boolean;
}

export interface IsoMessage {
  mti: string;
  fields: Record<number, string>;
}

export class IsoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IsoError';
  }
}

const spec = (id: number, name: string, format: FieldFormat, length: number, numeric: boolean): FieldSpec => ({
  id, name, format, length, numeric,
});

export const FIELD_SPECS: ReadonlyMap<number, FieldSpec> = new Map(
  [
    spec(2, 'PAN (número do cartão)', 'llvar', 19, true),
    spec(3, 'Código de processamento', 'fixed', 6, true),
    spec(4, 'Valor da transação (centavos)', 'fixed', 12, true),
    spec(7, 'Data e hora de transmissão', 'fixed', 10, true),
    spec(11, 'STAN (número de rastreio)', 'fixed', 6, true),
    spec(12, 'Hora local', 'fixed', 6, true),
    spec(13, 'Data local', 'fixed', 4, true),
    spec(37, 'RRN (referência de recuperação)', 'fixed', 12, false),
    spec(38, 'Código de autorização', 'fixed', 6, false),
    spec(39, 'Código de resposta', 'fixed', 2, false),
    spec(41, 'Terminal', 'fixed', 8, false),
    spec(42, 'Estabelecimento', 'fixed', 15, false),
    spec(48, 'Dados adicionais (produto)', 'lllvar', 999, false),
    spec(49, 'Moeda', 'fixed', 3, true),
    spec(54, 'Valores adicionais (subsídio)', 'lllvar', 120, false),
  ].map((s) => [s.id, s] as const),
);

const isDigits = (v: string) => /^\d*$/.test(v);

function requireSpec(id: number): FieldSpec {
  const s = FIELD_SPECS.get(id);
  if (!s) throw new IsoError(`Campo ${id} não suportado`);
  return s;
}

function encodeField(s: FieldSpec, value: string): string {
  if (s.numeric && !isDigits(value)) throw new IsoError(`Campo ${s.id} aceita apenas dígitos`);
  if (value.length > s.length) throw new IsoError(`Campo ${s.id} excede ${s.length} caracteres`);
  switch (s.format) {
    case 'fixed':
      return s.numeric ? value.padStart(s.length, '0') : value.padEnd(s.length, ' ');
    case 'llvar':
      return String(value.length).padStart(2, '0') + value;
    case 'lllvar':
      return String(value.length).padStart(3, '0') + value;
  }
}

/** Gera o bitmap em hexadecimal: primário (64 bits) e, se necessário, secundário. */
export function buildBitmap(fieldIds: readonly number[]): string {
  const secondary = fieldIds.some((id) => id > 64);
  const bits = new Array<boolean>(secondary ? 128 : 64).fill(false);
  for (const id of fieldIds) {
    if (id < 2 || id > 128) throw new IsoError(`Campo ${id} fora do intervalo 2–128`);
    bits[id - 1] = true;
  }
  if (secondary) bits[0] = true;
  let hex = '';
  for (let i = 0; i < bits.length; i += 4) {
    const nibble = (bits[i] ? 8 : 0) | (bits[i + 1] ? 4 : 0) | (bits[i + 2] ? 2 : 0) | (bits[i + 3] ? 1 : 0);
    hex += nibble.toString(16).toUpperCase();
  }
  return hex;
}

function parseBitmap(hex: string): number[] {
  const ids: number[] = [];
  for (let n = 0; n < hex.length; n++) {
    const nibble = parseInt(hex.charAt(n), 16);
    if (Number.isNaN(nibble)) throw new IsoError('Bitmap inválido');
    for (let b = 0; b < 4; b++) if (nibble & (8 >> b)) ids.push(n * 4 + b + 1);
  }
  return ids;
}

export function sortedFieldIds(msg: IsoMessage): number[] {
  return Object.keys(msg.fields).map(Number).sort((a, b) => a - b);
}

export interface Segment {
  part: 'mti' | 'bitmap' | number;
  text: string;
}

/** Mensagem empacotada em pedaços (MTI, bitmap e cada campo), usada para destacar a mensagem na tela. */
export function packSegments(msg: IsoMessage): Segment[] {
  if (!/^\d{4}$/.test(msg.mti)) throw new IsoError('MTI deve ter 4 dígitos');
  const ids = sortedFieldIds(msg);
  return [
    { part: 'mti', text: msg.mti },
    { part: 'bitmap', text: buildBitmap(ids) },
    ...ids.map((id) => ({ part: id, text: encodeField(requireSpec(id), msg.fields[id] ?? '') })),
  ];
}

export function pack(msg: IsoMessage): string {
  return packSegments(msg).map((s) => s.text).join('');
}

export function unpack(raw: string): IsoMessage {
  if (raw.length < 20) throw new IsoError('Mensagem curta demais');
  const mti = raw.slice(0, 4);
  if (!/^\d{4}$/.test(mti)) throw new IsoError('MTI inválido');
  let pos = 4;
  let ids = parseBitmap(raw.slice(pos, pos + 16));
  pos += 16;
  if (ids.includes(1)) {
    ids = ids.concat(parseBitmap(raw.slice(pos, pos + 16)).map((id) => id + 64));
    pos += 16;
  }
  const take = (n: number) => {
    if (pos + n > raw.length) throw new IsoError('Mensagem truncada');
    const v = raw.slice(pos, pos + n);
    pos += n;
    return v;
  };
  const fields: Record<number, string> = {};
  for (const id of ids.filter((i) => i !== 1)) {
    const s = requireSpec(id);
    if (s.format === 'fixed') {
      const v = take(s.length);
      fields[id] = s.numeric ? v : v.trimEnd();
    } else {
      const len = Number(take(s.format === 'llvar' ? 2 : 3));
      if (Number.isNaN(len) || len > s.length) throw new IsoError(`Tamanho inválido no campo ${id}`);
      fields[id] = take(len);
    }
  }
  if (pos !== raw.length) throw new IsoError('Bytes sobrando após o último campo');
  return { mti, fields };
}
