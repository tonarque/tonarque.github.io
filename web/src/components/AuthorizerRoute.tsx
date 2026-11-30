import { useRef, useState, type KeyboardEvent } from 'react';
import { stations } from '../data/profile';
import { Chips } from './ui';

const LAST = stations.length - 1;

export function AuthorizerRoute() {
  const [sel, setSel] = useState(2);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = stations[sel] ?? stations[0]!;

  const go = (i: number, focus: boolean) => {
    const next = Math.max(0, Math.min(LAST, i));
    setSel(next);
    if (focus) tabs.current[next]?.focus();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(sel + 1, true); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(sel - 1, true); }
  };

  return (
    <section className="band" id="arquitetura">
      <div className="wrap">
        <div className="head2">
          <h2>Por dentro de um autorizador</h2>
          <p>O tipo de sistema em que atuei na ePharma: cada pedido de benefício atravessa estas etapas em milissegundos. Clique em uma etapa para ver o que acontece nela e o que eu fiz ali.</p>
        </div>
        <div className="zones" aria-hidden="true">
          <span style={{ gridColumn: '1/3' }}>Rede e protocolo</span>
          <span style={{ gridColumn: '3/5' }}>Núcleo .NET em Kubernetes</span>
          <span style={{ gridColumn: '5/7' }}>Dados e telemetria</span>
        </div>
        <div className="stations" role="tablist" aria-label="Etapas da autorização" onKeyDown={onKey}>
          <span className="lit" style={{ ['--k' as string]: sel }} />
          {stations.map((s, i) => (
            <button
              key={s.name}
              ref={(el) => { tabs.current[i] = el; }}
              className={`st${i < sel ? ' past' : ''}`}
              role="tab"
              id={`st-${i}`}
              aria-selected={i === sel}
              aria-controls="st-panel"
              tabIndex={i === sel ? 0 : -1}
              onClick={() => go(i, false)}
            >
              <span className="dot">{i === LAST ? '00' : i + 1}</span>
              <b>{s.name}</b>
              <small>{s.short}</small>
            </button>
          ))}
        </div>
        <div className="detail" id="st-panel" role="tabpanel" aria-labelledby={`st-${sel}`} aria-live="polite">
          <div key={`a${sel}`} className="swap">
            <h3>{current.name}</h3>
            <div className="k">O que acontece aqui</div>
            <p className="tx">{current.what}</p>
          </div>
          <div key={`b${sel}`} className="swap" style={{ animationDelay: '60ms' }}>
            <div className="k">Minha atuação</div>
            <p className="tx">{current.mine}</p>
          </div>
          <div key={`c${sel}`} className="swap" style={{ animationDelay: '120ms' }}>
            <div className="k">Tecnologias</div>
            <Chips items={current.tech} />
            <div className="pn">
              <button className="btn sm" onClick={() => go(sel - 1, false)} disabled={sel === 0}>Etapa anterior</button>
              <button className="btn sm p" onClick={() => go(sel + 1, false)} disabled={sel === LAST}>Próxima</button>
            </div>
          </div>
        </div>
        <p className="cross">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" /></svg>
          Em todas as etapas: identidade com Microsoft Entra ID, segredos no Azure Key Vault, APIs publicadas no APIM e varredura de CVEs com Trivy no CI/CD. Esquema ilustrativo, sem dados internos.
        </p>
      </div>
    </section>
  );
}
