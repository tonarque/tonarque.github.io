import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { RESPONSE_TEXT } from '../lib/catalog';
import { prefersReducedMotion } from '../lib/motion';
import {
  DECLINE_CODES, defaultRules, FIELDS, operandLabel, operandOptions, operatorLabel, operatorsFor, RULE_TEMPLATES, withField,
  type DeclineCode, type FieldId, type Operand, type OperatorId, type RuleDef, type RuleOutcome,
} from '../lib/rules';

type TokenKind = 'field' | 'op' | 'value' | 'code' | 'add';
interface Option { key: string; label: string }

/** Parte clicável da frase da regra: abre um menu com as opções permitidas para aquela posição. */
function Picker({ kind, label, options, selected, onSelect, ariaLabel }: {
  kind: TokenKind; label: string; options: Option[]; selected?: string; onSelect: (key: string) => void; ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const wrap = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const toggle = () => {
    const rect = wrap.current?.getBoundingClientRect();
    setAlignRight(Boolean(rect && rect.left > window.innerWidth / 2));
    setOpen((o) => !o);
  };

  return (
    <span className="picker" ref={wrap}>
      <button type="button" className={`tok t-${kind}${open ? ' open' : ''}`} aria-haspopup="menu" aria-expanded={open} aria-label={`${ariaLabel}: ${label}`} onClick={toggle}>
        {label}
      </button>
      {open && (
        <span className={`picker-menu${alignRight ? ' right' : ''}`} role="menu">
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              role="menuitemradio"
              aria-checked={o.key === selected}
              className={o.key === selected ? 'on' : undefined}
              onClick={() => { onSelect(o.key); setOpen(false); }}
            >
              {o.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

const operandKey = (o: Operand) => (o.kind === 'field' ? `f:${o.field}` : `v:${String(o.value)}`);
const STATUS_ICON: Record<RuleOutcome['status'], string> = { ok: '✓', fail: '✕', skip: '·', off: 'off' };
const STATUS_TEXT: Record<RuleOutcome['status'], string> = { ok: 'passou', fail: 'recusou', skip: 'não avaliada', off: 'desativada' };

export function RuleEditor({ rules, onChange, outcomes, runKey }: {
  rules: RuleDef[]; onChange: (rules: RuleDef[]) => void; outcomes: RuleOutcome[]; runKey: string;
}) {
  const [selectedId, setSelectedId] = useState<string>('monthly-limit');
  const [copied, setCopied] = useState(false);
  const list = useRef<HTMLOListElement | null>(null);
  const selectedIndex = Math.max(0, rules.findIndex((r) => r.id === selectedId));
  const selected = rules[selectedIndex];
  const selectedOutcome = outcomes.find((o) => o.id === selected?.id);

  /** Reordenar, adicionar e remover usam View Transitions para as linhas deslizarem até a nova posição. */
  const commit = (next: RuleDef[], animate = false) => {
    const el = list.current;
    if (!animate || !el || typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
      onChange(next);
      return;
    }
    el.classList.add('reordering');
    const transition = document.startViewTransition(() => flushSync(() => onChange(next)));
    transition.finished.finally(() => el.classList.remove('reordering'));
  };

  const update = (id: string, change: (r: RuleDef) => RuleDef) => commit(rules.map((r) => (r.id === id ? change(r) : r)));
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= rules.length) return;
    const next = [...rules];
    [next[index], next[target]] = [next[target]!, next[index]!];
    commit(next, true);
  };
  const addFromTemplate = (key: string) => {
    const template = RULE_TEMPLATES[Number(key)];
    if (!template) return;
    const id = `custom-${Date.now().toString(36)}`;
    commit([...rules, { id, name: template.name, enabled: true, builtIn: false, when: template.when, declineCode: template.declineCode }], true);
    setSelectedId(id);
  };
  const remove = (id: string) => {
    commit(rules.filter((r) => r.id !== id), true);
    if (selectedId === id) setSelectedId(rules[0]?.id ?? '');
  };

  const stored = selected ? { name: selected.name, enabled: selected.enabled, when: selected.when, declineCode: selected.declineCode } : null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(stored, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="rule-editor">
      <div className="re-head">
        <div>
          <h3>Editor de regras</h3>
          <p>Avaliadas de cima para baixo: a primeira regra ativa que se cumprir recusa a transação. Clique nas partes destacadas para editar, ligue ou desligue regras e veja o efeito na hora.</p>
        </div>
        <div className="re-actions">
          <Picker kind="add" label="+ Adicionar regra" ariaLabel="Modelos de regra" options={RULE_TEMPLATES.map((t, i) => ({ key: String(i), label: t.name }))} onSelect={addFromTemplate} />
          <button type="button" className="btn sm" onClick={() => commit(defaultRules(), true)}>Restaurar padrão</button>
        </div>
      </div>

      <ol className="rule-list" ref={list}>
        {rules.map((r, i) => {
          const outcome = outcomes.find((o) => o.id === r.id);
          const status = outcome?.status ?? 'skip';
          const type = FIELDS[r.when.field].type;
          const delay = { animationDelay: `${i * 110}ms` };
          return (
            <li
              key={r.id}
              className={`rule-row s-${status}${r.id === selected?.id ? ' sel' : ''}${r.enabled ? '' : ' disabled'}`}
              style={{ '--vtn': `rule-${r.id}` } as CSSProperties}
              onClick={() => setSelectedId(r.id)}
            >
              <span className="r-scan-clip" aria-hidden="true"><span className="r-scan" key={`scan-${runKey}`} style={delay} /></span>
              <span className="r-idx">{i + 1}</span>
              <button
                type="button" role="switch" aria-checked={r.enabled} className="r-switch"
                aria-label={`${r.enabled ? 'Desativar' : 'Ativar'} a regra ${r.name}`}
                onClick={(e) => { e.stopPropagation(); update(r.id, (x) => ({ ...x, enabled: !x.enabled })); }}
              >
                <span />
              </button>
              <div className="r-body">
              <span className="r-name">{r.name}{r.builtIn ? '' : ' · nova'}</span>
              <p className="r-text">
                <span className="kw">Se</span>{' '}
                <Picker
                  kind="field" ariaLabel="Campo" label={FIELDS[r.when.field].label} selected={r.when.field}
                  options={(Object.keys(FIELDS) as FieldId[]).map((id) => ({ key: id, label: FIELDS[id].label }))}
                  onSelect={(key) => update(r.id, (x) => withField(x, key as FieldId))}
                />{' '}
                <Picker
                  kind="op" ariaLabel="Operador" label={operatorLabel(r.when.op, type)} selected={r.when.op}
                  options={operatorsFor(r.when.field).map((op) => ({ key: op, label: operatorLabel(op, type) }))}
                  onSelect={(key) => update(r.id, (x) => ({ ...x, when: { ...x.when, op: key as OperatorId } }))}
                />{' '}
                <Picker
                  kind="value" ariaLabel="Valor" label={operandLabel(r.when.value, r.when.field)} selected={operandKey(r.when.value)}
                  options={operandOptions(r.when.field).map((o) => ({ key: operandKey(o.operand), label: o.label }))}
                  onSelect={(key) => {
                    const picked = operandOptions(r.when.field).find((o) => operandKey(o.operand) === key);
                    if (picked) update(r.id, (x) => ({ ...x, when: { ...x.when, value: picked.operand } }));
                  }}
                />{' '}
                <span className="kw">então recusar com</span>{' '}
                <Picker
                  kind="code" ariaLabel="Código de recusa" label={`${r.declineCode} · ${RESPONSE_TEXT[r.declineCode]}`} selected={r.declineCode}
                  options={DECLINE_CODES.map((c) => ({ key: c, label: `${c} · ${RESPONSE_TEXT[c]}` }))}
                  onSelect={(key) => update(r.id, (x) => ({ ...x, declineCode: key as DeclineCode }))}
                />
              </p>
              </div>
              <span className={`r-status s-${status}`} key={`st-${runKey}-${status}`} style={{ animationDelay: `${i * 110 + 260}ms` }} title={STATUS_TEXT[status]}>
                {STATUS_ICON[status]}
              </span>
              <span className="r-tools" onClick={(e) => e.stopPropagation()}>
                <button type="button" aria-label={`Subir a regra ${r.name}`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button type="button" aria-label={`Descer a regra ${r.name}`} disabled={i === rules.length - 1} onClick={() => move(i, 1)}>↓</button>
                {!r.builtIn && <button type="button" aria-label={`Remover a regra ${r.name}`} onClick={() => remove(r.id)}>✕</button>}
              </span>
            </li>
          );
        })}
      </ol>

      {selected && stored && (
        <div className="r-inspect" key={selected.id}>
          <div>
            <div className="k">Regra {selectedIndex + 1} · {selected.name}</div>
            <p className={`r-why s-${selectedOutcome?.status ?? 'skip'}`}>
              <b>{STATUS_TEXT[selectedOutcome?.status ?? 'skip']}</b> nesta transação. {selectedOutcome?.detail}
            </p>
            <p className="fine">
              Segurança: a regra é um dado, não código. O interpretador só aceita campos, operadores e códigos de uma lista fechada; uma regra fora dela é ignorada. Regras e dados fictícios.
            </p>
          </div>
          <div className="r-json">
            <div className="k r-json-head">
              Como a regra fica guardada
              <button type="button" className="btn sm" onClick={copy}>{copied ? 'Copiado' : 'Copiar JSON'}</button>
            </div>
            <pre><code>{JSON.stringify(stored, null, 2)}</code></pre>
          </div>
        </div>
      )}
    </div>
  );
}
