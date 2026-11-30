import { useMemo, useRef } from 'react';
import { Carousel, type CarouselApi } from './Carousel';
import { apiEndpoints, apiVersions, areas, buildParts, education, jobs, LINKEDIN, profile, REPO, skills, timeline, versioningPractices, type Job } from '../data/profile';
import { Chips, Icon, useElementSize } from './ui';
import { ThemeToggle } from './ThemeToggle';
import { useScrolled } from '../lib/motion';

export function Nav() {
  const links = [['#case', 'Case'], ['#simulador', 'Simulador'], ['#trajetoria', 'Trajetória'], ['#competencias', 'Competências'], ['#codigo', 'Código'], ['#contato', 'Contato']];
  const scrolled = useScrolled();
  return (
    <nav aria-label="Seções" className={scrolled ? 'scrolled' : undefined}>
      <div className="wrap">
        <a className="me" href="#top">{profile.name}</a>
        <div className="links">{links.map(([h, t]) => <a key={h} href={h}>{t}</a>)}</div>
        <a className="btn p sm" href={LINKEDIN} target="_blank" rel="noopener">LinkedIn</a>
        <ThemeToggle />
      </div>
    </nav>
  );
}

export function Areas() {
  return (
    <section className="band" id="atuacao">
      <div className="wrap">
        <div className="head2">
          <h2>Onde eu gero mais valor</h2>
          <p>Combino visão de arquitetura, profundidade técnica e conhecimento de negócio para deixar plataformas críticas mais rápidas, escaláveis, observáveis, seguras e resilientes.</p>
        </div>
        <Carousel label="Áreas de atuação" per={3} perMd={2} perSm={1.15}>
          {areas.map((a) => (
            <div className="area" key={a.title}>
              <span className="ic"><Icon name={a.icon} /></span>
              <h3>{a.title}</h3>
              <p>{a.text}</p>
              <Chips items={a.tech} />
            </div>
          ))}
        </Carousel>
      </div>
    </section>
  );
}

const Y0 = 2017;
const SPAN = 10;
const pct = (y: number) => `${((y - Y0) / SPAN) * 100}%`;

function JobCard({ job }: { job: Job }) {
  return (
    <article className="job">
      <header>
        <div><h3>{job.title}</h3><div className="co">{job.company}</div></div>
        <span className="when">{job.when}</span>
      </header>
      {job.groups ? (
        <div className="groups">
          {job.groups.map((g) => (
            <div key={g.title}><h4>{g.title}</h4><ul>{g.items.map((i) => <li key={i}>{i}</li>)}</ul></div>
          ))}
        </div>
      ) : (
        <ul>{job.items?.map((i) => <li key={i}>{i}</li>)}</ul>
      )}
    </article>
  );
}

/** Um slide por empresa: a ePharma com as três frentes; a Wisetec com os dois cargos lado a lado. */
const EMPLOYERS = [
  { tab: 'ePharma · 2022 – 2026', track: 'eph', jobs: jobs.slice(0, 1) },
  { tab: 'Wisetec · 2018 – 2022', track: 'wis', jobs: jobs.slice(1) },
] as const;

function EmployerSlide({ roles }: { roles: readonly Job[] }) {
  if (roles.length === 1 && roles[0]) return <JobCard job={roles[0]} />;
  const first = roles[0];
  return (
    <article className="job">
      <header><div><h3>{first?.company.split(' · ')[0]}</h3><div className="co">{first?.company.split(' · ')[1]} · {roles.length} cargos</div></div></header>
      <div className="groups roles">
        {roles.map((r) => (
          <div key={r.title}>
            <h4>{r.title}</h4>
            <span className="when">{r.when}</span>
            <ul>{r.items?.map((i) => <li key={i}>{i}</li>)}</ul>
          </div>
        ))}
      </div>
    </article>
  );
}

export function Trajectory() {
  const years = Array.from({ length: SPAN }, (_, i) => Y0 + i);
  const jobsCarousel = useRef<CarouselApi | null>(null);
  const jobsBox = useRef<HTMLDivElement | null>(null);

  /** Clicar numa barra da linha do tempo leva ao slide da empresa (ou à formação). */
  const openTrack = (track: string) => {
    if (track === 'edu') {
      document.getElementById('formacao')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const index = EMPLOYERS.findIndex((e) => e.track === track);
    jobsCarousel.current?.goTo(index);
    jobsBox.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <section className="band surf" id="trajetoria">
      <div className="wrap">
        <div className="head2">
          <h2>Trajetória</h2>
          <p>Do suporte técnico à liderança técnica de sistemas críticos do setor farmacêutico, em escala real de tempo. Clique numa barra para ver os detalhes.</p>
        </div>
        <div className="tl">
          <div className="tr ax">
            <div />
            <div className="ticks">{years.map((y, i) => <span key={y} className={i % 2 ? 'odd' : ''} style={{ left: pct(y) }}>{y}</span>)}</div>
          </div>
          {timeline.map((t) => (
            <div
              className="tr tr-link" key={t.title} role="button" tabIndex={0}
              aria-label={`${t.title}: ver detalhes`}
              onClick={() => openTrack(t.track)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTrack(t.track); } }}
            >
              <div><b>{t.title}</b><small>{t.when}</small></div>
              <div className="track"><span className={`bar ${t.track}`} style={{ left: pct(t.from), width: `calc(${pct(t.to)} - ${pct(t.from)})` }} /></div>
            </div>
          ))}
        </div>
        <div className="jobs" ref={jobsBox}>
          <Carousel label="Experiência por empresa" per={1} perMd={1} perSm={1} tabs={EMPLOYERS.map((e) => e.tab)} apiRef={jobsCarousel} className="jobs-car">
            {EMPLOYERS.map((e) => <EmployerSlide key={e.tab} roles={e.jobs} />)}
          </Carousel>
        </div>
      </div>
    </section>
  );
}

function Wave() {
  const [ref, { width: W, height: H }] = useElementSize<SVGSVGElement>();
  const bars = useMemo(() => {
    if (!W) return [];
    const n = Math.max(28, Math.floor(W / 8));
    const bw = W / n;
    let seed = 11;
    return Array.from({ length: n }, (_, i) => {
      seed = (seed * 16807) % 2147483647;
      const t = i / n;
      const env = Math.sin(Math.PI * t) ** 0.6 * (0.55 + 0.45 * Math.sin(t * 18) ** 2);
      const h = Math.max(6, (0.35 + (0.65 * seed) / 2147483647) * env * (H - 10));
      const mid = Math.abs(t - 0.5) < 0.12;
      return { x: i * bw + bw * 0.22, y: (H - h) / 2, w: bw * 0.56, h, mid, o: mid ? 1 : 0.35 + 0.5 * env, delay: -((i * 137) % 1600) };
    });
  }, [W, H]);
  return (
    <svg ref={ref} aria-hidden="true">
      {bars.map((b, i) => (
        <rect key={i} className="eq" x={b.x} y={b.y} width={b.w} height={b.h} rx={b.w / 2} fill={b.mid ? '#ff4f00' : '#eceae6'} opacity={b.o} style={{ animationDelay: `${b.delay}ms` }} />
      ))}
    </svg>
  );
}

export function VoiceProject() {
  return (
    <section className="band deep">
      <div className="wrap feature">
        <div>
          <h2>Projeto em destaque: assistente de voz com IA</h2>
          <p>Em parceria com a FIAP, construímos na ePharma um produto integrado ao ChatGPT, com Speech to Text e Text to Speech do IBM Watson e o fluxo orquestrado no n8n: a pessoa fala, a IA entende e responde em voz.</p>
          <div style={{ marginTop: 20 }}><Chips items={['ChatGPT API', 'IBM Watson', 'n8n', '.NET', 'Parceria FIAP']} /></div>
        </div>
        <div className="voice" aria-hidden="true">
          <Wave />
          <div className="pipe">
            <span>Voz</span><em>→</em><span>Watson STT</span><em>→</em><span className="n8n">n8n</span><em>→</em><span className="o">ChatGPT</span><em>→</em><span>Watson TTS</span><em>→</em><span>Voz</span>
          </div>
          <p className="pipe-note">O n8n coordena as etapas: recebe o texto transcrito, chama o ChatGPT e devolve a resposta para virar voz.</p>
        </div>
      </div>
    </section>
  );
}

export function Skills() {
  return (
    <section className="band" id="competencias">
      <div className="wrap">
        <div className="head2">
          <h2>Competências</h2>
          <p>Base forte em .NET e sistemas transacionais, com experiência prática em React e TypeScript, dados, cloud e operação.</p>
        </div>
        <Carousel label="Competências" per={4} perMd={2} perSm={1.12}>
          {skills.map((g) => <div className="sk" key={g.title}><h3>{g.title}</h3><Chips items={g.items} highlightCore /></div>)}
        </Carousel>
        <p className="legend"><i />Núcleo da minha atuação</p>
      </div>
    </section>
  );
}

export function Education() {
  return (
    <section className="band surf" id="formacao">
      <div className="wrap">
        <div className="head2"><h2>Formação e idiomas</h2><p>Formação em tecnologia, aprendizado contínuo e inglês para o dia a dia técnico.</p></div>
        <Carousel label="Formação e idiomas" per={3} perMd={2} perSm={1.12}>
          {education.map((e) => <div className="ec" key={e.kind}><div className="k">{e.kind}</div><p>{e.title}</p><small>{e.detail}</small></div>)}
        </Carousel>
      </div>
    </section>
  );
}

export function BuildInfo() {
  return (
    <section className="band" id="codigo">
      <div className="wrap">
        <div className="head2">
          <h2>Por trás deste site</h2>
          <p>Este portfólio também é código de exemplo: o front-end que você está vendo, uma API .NET que implementa o autorizador do simulador e a infraestrutura para rodá-la em Kubernetes, tudo no mesmo repositório.</p>
        </div>
        <Carousel label="Partes do projeto" per={3} perMd={2} perSm={1.12}>
          {buildParts.map((b) => (
            <div className="area build" key={b.title}>
              <code className="path">{b.path}</code>
              <h3>{b.title}</h3>
              <ul>{b.items.map((i) => <li key={i}>{i}</li>)}</ul>
              <Chips items={b.stack} />
            </div>
          ))}
        </Carousel>
        <div className="contract">
          <div className="contract-head">
            <h3>Contrato da API</h3>
            <p>Rotas da v2, a versão atual, documentadas em OpenAPI. No Swagger UI, o botão Authorize gera o token pelo fluxo client credentials, e cada rota exige só o escopo de que precisa. Sem token a API responde 401; com o escopo errado, 403.</p>
          </div>
          <div className="scroll">
            <table className="endpoints">
              <thead><tr><th>Método</th><th>Rota</th><th>Acesso</th><th>O que faz</th></tr></thead>
              <tbody>
                {apiEndpoints.map((e) => (
                  <tr key={e.path}>
                    <td><span className={`verb v-${e.method.toLowerCase()}`}>{e.method}</span></td>
                    <td><code>{e.path}</code></td>
                    <td><span className={`access a-${e.access}`}>{e.rule}</span></td>
                    <td>{e.what}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="versioning">
          <div className="contract-head">
            <h3>Versionamento da API</h3>
            <p>Mudanças incompatíveis viram uma nova versão, e a anterior segue respondendo com data marcada para sair. Os clientes migram no seu ritmo, avisados em cada resposta.</p>
          </div>
          <div className="ver-grid">
            <div className="ver-track">
              {apiVersions.map((v, i) => (
                <div key={v.version} className="ver-step">
                  {i > 0 && <span className="ver-arrow" aria-hidden="true" />}
                  <article className={`ver ${v.state}`}>
                    <header><span className="ver-tag">{v.version}</span><b>{v.status}</b></header>
                    <p>{v.detail}</p>
                    <code>{v.example}</code>
                  </article>
                </div>
              ))}
            </div>
            <ul className="ver-practices">
              {versioningPractices.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </div>
        </div>
        <div className="btns" style={{ marginTop: 24 }}>
          <a className="btn p" href={REPO} target="_blank" rel="noopener">Ver o código no GitHub</a>
        </div>
      </div>
    </section>
  );
}

export function Contact() {
  return (
    <>
      <section className="band cta" id="contato">
        <div className="wrap">
          <div>
            <h2>Vamos conversar</h2>
            <p>Procuro vagas de Desenvolvedor .NET Sênior, Engenheiro de Software ou Tech Lead, de preferência remotas. Se você tem um sistema crítico para escalar, modernizar ou deixar mais observável, quero ouvir.</p>
          </div>
          <div>
            <div className="btns"><a className="btn p" href={LINKEDIN} target="_blank" rel="noopener">Enviar mensagem no LinkedIn</a></div>
            <div className="url">linkedin.com/in/giovani-tonarque</div>
          </div>
        </div>
      </section>
      <footer>
        <div className="wrap">
          <span>© 2026 Giovani Tonarque · feito com React, TypeScript e Vite</span>
          <a href={REPO} target="_blank" rel="noopener">Código-fonte</a>
        </div>
      </footer>
    </>
  );
}
