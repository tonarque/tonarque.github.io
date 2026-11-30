import { useMemo, useState } from 'react';
import { authorize, cards, products, programs } from '../lib/authorizer';
import { defaultRules, type RuleDef } from '../lib/rules';
import { RuleEditor } from './RuleEditor';
import { FIELD_SPECS, packSegments, type IsoMessage } from '../lib/iso8583';
import { formatCents } from './ui';

const TERMINAL = 'PDV00042';
const MERCHANT = 'FARMACIA0000123';

function IsoViewer({ request, response }: { request: IsoMessage; response: IsoMessage }) {
  const [tab, setTab] = useState<'req' | 'res'>('req');
  const [hover, setHover] = useState<string | null>(null);
  const msg = tab === 'req' ? request : response;
  const segments = packSegments(msg);
  const key = (p: string | number) => String(p);

  return (
    <div className="iso">
      <div className="iso-head">
        <div className="seg-tabs" role="tablist" aria-label="Mensagem ISO 8583">
          <button role="tab" aria-selected={tab === 'req'} onClick={() => setTab('req')}>0100 · pedido</button>
          <button role="tab" aria-selected={tab === 'res'} onClick={() => setTab('res')}>0110 · resposta</button>
        </div>
        <span className="iso-len">{segments.reduce((n, s) => n + s.text.length, 0)} bytes · ASCII</span>
      </div>
      <div className="raw" aria-label="Mensagem crua">
        {segments.map((s, i) => (
          <span
            key={key(s.part)}
            className={`sg ${typeof s.part === 'number' ? (i % 2 ? 'a' : 'b') : s.part}${hover === key(s.part) ? ' on' : ''}`}
            onMouseEnter={() => setHover(key(s.part))}
            onMouseLeave={() => setHover(null)}
          >{s.text}</span>
        ))}
      </div>
      <div className="scroll">
        <table className="fields">
          <thead><tr><th>DE</th><th>Campo</th><th>Formato</th><th>Valor</th></tr></thead>
          <tbody>
            <tr className={hover === 'mti' ? 'on' : ''} onMouseEnter={() => setHover('mti')} onMouseLeave={() => setHover(null)}>
              <td>MTI</td><td>Tipo da mensagem</td><td>n 4</td><td><code>{msg.mti}</code></td>
            </tr>
            <tr className={hover === 'bitmap' ? 'on' : ''} onMouseEnter={() => setHover('bitmap')} onMouseLeave={() => setHover(null)}>
              <td>—</td><td>Bitmap primário</td><td>hex 16</td><td><code>{segments[1]?.text}</code></td>
            </tr>
            {segments.slice(2).map((s) => {
              const spec = FIELD_SPECS.get(s.part as number);
              const fmt = spec ? `${spec.numeric ? 'n' : 'ans'} ${spec.format === 'fixed' ? spec.length : `${spec.format === 'llvar' ? 'LL' : 'LLL'}..${spec.length}`}` : '';
              return (
                <tr key={key(s.part)} className={hover === key(s.part) ? 'on' : ''} onMouseEnter={() => setHover(key(s.part))} onMouseLeave={() => setHover(null)}>
                  <td>{s.part}</td><td>{spec?.name}</td><td>{fmt}</td><td><code>{msg.fields[s.part as number]}</code></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Simulator() {
  const [pan, setPan] = useState(cards[0]!.pan);
  const [ean, setEan] = useState(products[0]!.ean);
  const [qty, setQty] = useState(2);
  const [stan, setStan] = useState(1);
  const [rules, setRules] = useState<RuleDef[]>(defaultRules);

  const product = products.find((p) => p.ean === ean) ?? products[0]!;
  const amountCents = product.priceCents * qty;
  const stanText = String(stan).padStart(6, '0');

  const result = useMemo(
    () => authorize({ pan, ean, quantity: qty, amountCents, terminalId: TERMINAL, merchantId: MERCHANT }, stanText, undefined, rules),
    [pan, ean, qty, amountCents, stanText, rules],
  );
  const card = cards.find((c) => c.pan === pan);
  const program = programs.find((p) => p.id === card?.programId);
  const bump = () => setStan((s) => (s % 999999) + 1);
  const changeRules = (next: RuleDef[]) => { setRules(next); bump(); };
  const decisiveIndex = result.rules.findIndex((r) => r.status === 'fail');
  const decisive = result.rules[decisiveIndex];
  const offCount = result.rules.filter((r) => r.status === 'off').length;

  return (
    <section className="band surf" id="simulador">
      <div className="wrap">
        <div className="head2">
          <h2>Simule uma autorização</h2>
          <p>Escolha cartão, medicamento e quantidade, e edite as regras de negócio logo abaixo. O navegador monta a mensagem ISO 8583, o autorizador a decodifica, aplica as regras em ordem e devolve a resposta 0110.</p>
        </div>
        <div className="sim">
          <form className="sim-form" onSubmit={(e) => { e.preventDefault(); bump(); }}>
            <label htmlFor="sim-card">Cartão do programa</label>
            <select id="sim-card" value={pan} onChange={(e) => { setPan(e.target.value); bump(); }}>
              {cards.map((c) => <option key={c.pan} value={c.pan}>•••• {c.pan.slice(-4)} · {c.label}</option>)}
            </select>
            <label htmlFor="sim-product">Medicamento</label>
            <select id="sim-product" value={ean} onChange={(e) => { setEan(e.target.value); bump(); }}>
              {products.map((p) => <option key={p.ean} value={p.ean}>{p.name} · {formatCents(p.priceCents)}</option>)}
            </select>
            <label htmlFor="sim-qty">Quantidade</label>
            <div className="stepper">
              <button type="button" aria-label="Diminuir quantidade" onClick={() => { setQty((q) => Math.max(1, q - 1)); bump(); }} disabled={qty <= 1}>−</button>
              <input id="sim-qty" type="number" min={1} max={6} value={qty} onChange={(e) => { setQty(Math.max(1, Math.min(6, Number(e.target.value) || 1))); bump(); }} />
              <button type="button" aria-label="Aumentar quantidade" onClick={() => { setQty((q) => Math.min(6, q + 1)); bump(); }} disabled={qty >= 6}>+</button>
            </div>
            <p className="sent">Valor enviado no campo 4: <b>{formatCents(amountCents)}</b></p>
            <button className="btn p" type="submit">Enviar nova transação</button>
            <p className="fine">Cartões, medicamentos, preços e programas são fictícios.</p>
          </form>

          <div className="sim-out" aria-live="polite">
            <div key={stanText} className={`verdict ${result.approved ? 'ok' : 'no'}`}>
              <span className="code">{result.responseCode}</span>
              <div>
                <b>{result.approved ? 'Transação aprovada' : `Recusada: ${result.responseText.toLowerCase()}`}</b>
                <small>DE39 · STAN {stanText}{result.authCode ? ` · autorização ${result.authCode}` : ''}</small>
              </div>
            </div>
            <div key={`m${stanText}`} className="money">
              <div><span>Total</span><strong>{formatCents(result.totalCents)}</strong></div>
              <div><span>Subsídio{program && result.approved ? ` (${program.discountPct}%)` : ''}</span><strong>{formatCents(result.subsidyCents)}</strong></div>
              <div className="pay"><span>Cliente paga</span><strong>{result.approved ? formatCents(result.customerPaysCents) : '—'}</strong></div>
            </div>
            <p key={`d${stanText}`} className={`decision ${decisive ? 'no' : 'ok'}`}>
              {decisive ? (
                <>Decidido pela regra <b>{decisiveIndex + 1} · {decisive.rule}</b>. {decisive.detail}.</>
              ) : (
                <>Todas as regras ativas passaram{offCount > 0 ? ` (${offCount} desativada${offCount > 1 ? 's' : ''})` : ''}. Veja cada uma no editor abaixo.</>
              )}
            </p>
          </div>
        </div>
        <RuleEditor rules={rules} onChange={changeRules} outcomes={result.rules} runKey={stanText} />
        <IsoViewer request={result.request} response={result.response} />
      </div>
    </section>
  );
}
