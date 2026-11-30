import { useEffect, useRef, useState } from 'react';
import { coreSkills, type IconName } from '../data/profile';

/** Ícones por categoria de tecnologia (desenhos próprios, não as marcas das ferramentas). */
type TechKind = 'lang' | 'ui' | 'data' | 'cloud' | 'container' | 'pipeline' | 'observe' | 'security' | 'automation' | 'protocol' | 'ai' | 'test' | 'docs' | 'legacy';

const TECH_PATHS: Record<TechKind, string[]> = {
  lang: ['M8 7l-5 5 5 5', 'M16 7l5 5-5 5', 'M13.5 5l-3 14'],
  ui: ['M4 5h16v14H4z', 'M4 9h16', 'M9 9v10'],
  data: ['M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z', 'M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6', 'M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3'],
  cloud: ['M7 18h10.5a3.5 3.5 0 0 0 .4-7A6 6 0 0 0 6.3 12 3 3 0 0 0 7 18z'],
  container: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5', 'M12 12v9'],
  pipeline: ['M6 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', 'M6 16a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', 'M18 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', 'M6 8v8', 'M18 10c0 4-6 3-11 6.5'],
  observe: ['M3 12h4l3-7 4 14 3-7h4'],
  security: ['M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', 'M9 12l2 2 4-4'],
  automation: ['M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', 'M19 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', 'M19 16a2 2 0 1 1 0 4 2 2 0 0 1 0-4z', 'M7 12h4l6-6', 'M11 12l6 6'],
  protocol: ['M4 8h14l-3.5-3.5', 'M20 16H6l3.5 3.5'],
  ai: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z', 'M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z'],
  test: ['M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', 'M8 12.5l2.7 2.7L16 9.5'],
  docs: ['M7 3h7l4 4v14H7z', 'M14 3v4h4', 'M10 12h5', 'M10 16h5'],
  legacy: ['M4 5h16v11H4z', 'M9 20h6', 'M12 16v4'],
};

const TECH_KIND: Record<string, TechKind> = {
  'C#': 'lang', '.NET': 'lang', '.NET 10': 'lang', 'ASP.NET Core': 'lang', 'Web API': 'lang', 'MVC': 'lang', 'Minimal API': 'lang',
  'TypeScript': 'lang', 'JavaScript': 'lang', 'HTML5': 'lang', 'CSS3': 'lang', 'PL/SQL': 'lang', 'Async/Await': 'lang', 'Paralelismo': 'lang',
  'React': 'ui', 'React Query': 'ui', 'Material UI': 'ui', 'Vite': 'ui',
  'Oracle': 'data', 'Oracle tuning': 'data', 'Redis': 'data', 'SQL Server': 'data', 'MySQL': 'data', 'Firebird': 'data', 'Dapper': 'data', 'Entity Framework': 'data',
  'Azure': 'cloud', 'Key Vault': 'cloud', 'API Management': 'cloud',
  'Docker': 'container', 'Kubernetes': 'container',
  'Azure DevOps': 'pipeline', 'CI/CD': 'pipeline', 'Git': 'pipeline', 'GitHub Actions': 'pipeline',
  'Datadog': 'observe', 'Grafana': 'observe', 'Troubleshooting': 'observe', 'Performance tuning': 'observe',
  'Entra ID': 'security', 'Trivy': 'security', 'OAuth2 / JWT': 'security', 'JWT': 'security',
  'n8n': 'automation', 'Code Effects': 'automation', 'Clean Architecture': 'automation', 'Microsserviços': 'automation',
  'ISO 8583': 'protocol', 'Sockets': 'protocol', 'Sockets TCP': 'protocol', 'REST / SOAP': 'protocol', 'Integrações': 'protocol',
  'ChatGPT API': 'ai', 'IBM Watson': 'ai',
  'xUnit': 'test', 'Vitest': 'test',
  'OpenAPI': 'docs', 'OpenAPI / Swagger': 'docs', 'Asp.Versioning': 'docs', 'Versionamento de APIs': 'docs', 'NF-e': 'docs',
  'Delphi': 'legacy', 'VB6': 'legacy',
};

function TechIcon({ kind }: { kind: TechKind }) {
  return (
    <svg className="chip-ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {TECH_PATHS[kind].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

export function Chips({ items, highlightCore = false }: { items: readonly string[]; highlightCore?: boolean }) {
  return (
    <div className="chips">
      {items.map((x) => {
        const kind = TECH_KIND[x];
        return (
          <span key={x} className={`chip${highlightCore && coreSkills.has(x) ? ' hot' : ''}${kind ? ` k-${kind}` : ''}`}>
            {kind && <TechIcon kind={kind} />}
            {x}
          </span>
        );
      })}
    </div>
  );
}

const ICON_PATHS: Record<IconName, string[]> = {
  tx: ['M4 8h14l-3.5-3.5', 'M20 16H6l3.5 3.5'],
  perf: ['M4 17a8 8 0 1 1 16 0', 'M12 17l4.5-5.5'],
  k8s: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M12 8v8M8.5 10l7 4M15.5 10l-7 4'],
  sec: ['M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', 'M9 12l2 2 4-4'],
  arq: ['M12 4l8 4-8 4-8-4z', 'M4 12l8 4 8-4M4 16l8 4 8-4'],
  leg: ['M20 12a8 8 0 1 1-2.4-5.7', 'M20 4v4.5h-4.5'],
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/** Mede um elemento com ResizeObserver para desenhar SVGs no tamanho real em pixels. */
export function useElementSize<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

export const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatCents = (cents: number) => brl.format(cents / 100);
