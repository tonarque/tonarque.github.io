import { useRef } from 'react';
import { modernization } from '../data/profile';
import { useInView } from '../lib/motion';

type Tone = 'plain' | 'hot' | 'old';

function Node({ title, sub, tone = 'plain', className = '' }: { title: string; sub?: string; tone?: Tone; className?: string }) {
  return (
    <div className={`node ${tone} ${className}`.trim()}>
      <b>{title}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

/** Ligação entre etapas. Os pontos que descem por ela representam requisições em trânsito. */
function Link({ flow, hop }: { flow: 'old' | 'new'; hop?: 1 | 2 }) {
  return (
    <span className={`link ${flow}${hop ? ` hop${hop}` : ''}`} aria-hidden="true">
      {flow === 'new' ? (
        <>
          <i />
          <i />
          <i />
        </>
      ) : (
        <i />
      )}
    </span>
  );
}

export function ModernizationCase() {
  const stage = useRef<HTMLDivElement | null>(null);
  // A animação só roda com o case visível na tela, para não gastar CPU fora dela.
  const playing = useInView(stage, 0.25);

  return (
    <section className="band surf case" id="case">
      <div className="wrap">
        <div className="head2">
          <h2>Case: modernização dos autorizadores da ePharma</h2>
          <p>{modernization.summary}</p>
        </div>
        <div ref={stage} className={`ba${playing ? ' playing' : ''}`}>
          <article className="side old-side" aria-labelledby="antes">
            <h3 id="antes">Antes</h3>
            <p className="side-tag">Um caminho só, uma etapa de cada vez</p>
            <div className="flow">
              <Node title="PDVs das farmácias" sub="Pedidos de autorização" />
              <Link flow="old" hop={1} />
              <Node title="Load balancer" sub="Redirecionamento de portas para o servidor" tone="old" className="lb" />
              <Link flow="old" hop={2} />
              <div className="vm">
                <span className="vm-tag">VMs</span>
                <div className="pair">
                  <Node title="Aplicação servidor" sub="Recebia as conexões dos PDVs" tone="old" />
                  <span className="dual" aria-hidden="true">⇄<i className="shuttle" /></span>
                  <Node title="Aplicação client" sub="Processava a autorização" tone="old" />
                </div>
              </div>
              <div className="aside"><Node title="Gestor de terminais" sub="Validações e parametrizações das lojas" tone="old" /></div>
            </div>
            <ul>{modernization.before.map((x) => <li key={x}>{x}</li>)}</ul>
          </article>

          <div className="arrow" aria-hidden="true"><span>migração</span></div>

          <article className="side new-side" aria-labelledby="depois">
            <h3 id="depois">Depois</h3>
            <p className="side-tag">Pedidos em paralelo, distribuídos entre réplicas</p>
            <div className="flow">
              <Node title="PDVs das farmácias" sub="Pedidos de autorização" />
              <Link flow="new" />
              <div className="cluster">
                <span className="vm-tag">Kubernetes</span>
                <div className="pods">
                  {[1, 2, 3].map((n) => <Node key={n} title=".NET" sub="Autorizador" tone="hot" />)}
                </div>
                <div className="cluster-row">
                  <Node title="Motor de regras Code Effects" sub="Regras de negócio configuráveis" className="rules-engine" />
                  <Node title="Redis" sub="Cache distribuído" className="cache" />
                </div>
              </div>
              <div className="rail">
                <span className="ci">CI/CD</span><span className="obs">Datadog</span><span className="obs">Grafana</span>
              </div>
            </div>
            <ul>{modernization.after.map((x) => <li key={x}>{x}</li>)}</ul>
          </article>
        </div>
        <p className="fine case-note">Animação ilustrativa, a partir da minha experiência no projeto, sem detalhes internos ou dados da empresa.</p>
      </div>
    </section>
  );
}
