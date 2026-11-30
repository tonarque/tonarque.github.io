import { useEffect, useRef, useState } from 'react';
import { coreSkills, type IconName } from '../data/profile';

export function Chips({ items, highlightCore = false }: { items: readonly string[]; highlightCore?: boolean }) {
  return (
    <div className="chips">
      {items.map((x) => (
        <span key={x} className={`chip${highlightCore && coreSkills.has(x) ? ' hot' : ''}`}>{x}</span>
      ))}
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
