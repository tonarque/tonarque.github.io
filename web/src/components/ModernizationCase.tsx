import { modernization } from '../data/profile';

function Node({ title, sub, tone = 'plain' }: { title: string; sub?: string; tone?: 'plain' | 'hot' | 'old' }) {
  return (
    <div className={`node ${tone}`}>
      <b>{title}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

const Down = () => <span className="link" aria-hidden="true" />;

export function ModernizationCase() {
  return (
    <section className="band surf case" id="case">
      <div className="wrap">
        <div className="head2">
          <h2>Case: modernização dos autorizadores da ePharma</h2>
          <p>{modernization.summary}</p>
        </div>
        <div className="ba">
          <article className="side old-side" aria-labelledby="antes">
            <h3 id="antes">Antes</h3>
            <div className="flow">
              <Node title="PDVs das farmácias" sub="Pedidos de autorização" />
              <Down />
              <Node title="Load balancer + NetPlug" sub="Apontamento de portas para o servidor" tone="old" />
              <Down />
              <div className="vm">
                <span className="vm-tag">VMs</span>
                <div className="pair">
                  <Node title="Aplicação servidor" sub="Recebia as conexões dos PDVs" tone="old" />
                  <span className="dual" aria-hidden="true">⇄</span>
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
            <div className="flow">
              <Node title="PDVs das farmácias" sub="Pedidos de autorização" />
              <Down />
              <div className="cluster">
                <span className="vm-tag">Kubernetes</span>
                <div className="pods">
                  {[1, 2, 3].map((n) => <Node key={n} title=".NET 8" sub="Autorizador" tone="hot" />)}
                </div>
                <Node title="Motor de regras Code Effects" sub="Regras de negócio configuráveis" />
              </div>
              <div className="rail">
                <span>CI/CD</span><span>Datadog</span><span>Grafana</span>
              </div>
            </div>
            <ul>{modernization.after.map((x) => <li key={x}>{x}</li>)}</ul>
          </article>
        </div>
        <p className="fine case-note">Diagrama simplificado a partir da minha experiência no projeto, sem detalhes internos ou dados da empresa.</p>
      </div>
    </section>
  );
}
