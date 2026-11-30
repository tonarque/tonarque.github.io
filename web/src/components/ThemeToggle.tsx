import { useEffect, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'theme';
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Tema salvo pelo usuário; null quando ele ainda segue o tema do sistema. */
export function readStoredTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function storeTheme(theme: Theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Armazenamento indisponível (modo privado, cota): a troca vale só para esta visita.
  }
}

export function ThemeToggle() {
  const [stored, setStored] = useState<Theme | null>(readStoredTheme);
  const [system, setSystem] = useState<Theme>(() => (darkQuery().matches ? 'dark' : 'light'));
  const theme = stored ?? system;
  const dark = theme === 'dark';

  // Enquanto o usuário não escolhe, acompanha a troca de tema do sistema em tempo real.
  useEffect(() => {
    const query = darkQuery();
    const onChange = (e: MediaQueryListEvent) => setSystem(e.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    const next: Theme = dark ? 'light' : 'dark';
    const apply = () => {
      document.documentElement.dataset.theme = next;
      storeTheme(next);
      flushSync(() => setStored(next));
    };

    if (typeof document.startViewTransition !== 'function' || prefersReducedMotion()) {
      apply();
      return;
    }

    // Transição circular que nasce no botão e cobre a tela (View Transitions API).
    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const transition = document.startViewTransition(apply);
    transition.ready
      .then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 650, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' },
        );
      })
      .catch(() => undefined);
  };

  const label = dark ? 'Ativar tema claro' : 'Ativar tema escuro';
  return (
    <button type="button" className={`theme-toggle${dark ? ' is-dark' : ''}`} onClick={toggle} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <mask id="theme-toggle-mask">
          <rect x="0" y="0" width="24" height="24" fill="#fff" />
          <circle className="moon-cut" cx="30" cy="2" r="7" fill="#000" />
        </mask>
        <circle className="sun-core" cx="12" cy="12" r="5.5" fill="currentColor" mask="url(#theme-toggle-mask)" />
        <g className="sun-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => {
            const rad = (angle * Math.PI) / 180;
            const x1 = 12 + Math.cos(rad) * 8.5;
            const y1 = 12 + Math.sin(rad) * 8.5;
            const x2 = 12 + Math.cos(rad) * 10.5;
            const y2 = 12 + Math.sin(rad) * 10.5;
            return <line key={angle} x1={x1.toFixed(2)} y1={y1.toFixed(2)} x2={x2.toFixed(2)} y2={y2.toFixed(2)} />;
          })}
        </g>
      </svg>
    </button>
  );
}
