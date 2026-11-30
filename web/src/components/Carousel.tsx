import { Children, useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { prefersReducedMotion } from '../lib/motion';

export interface CarouselApi {
  goTo: (index: number) => void;
}

interface CarouselProps {
  label: string;
  children: ReactNode;
  /** Slides visíveis por vez no desktop, até 1000px e até 600px. Frações mostram uma prévia do próximo. */
  per?: number;
  perMd?: number;
  perSm?: number;
  /** Rótulos das abas no lugar dos pontos (ex.: nomes das empresas). */
  tabs?: string[];
  apiRef?: { current: CarouselApi | null };
  className?: string;
}

/**
 * Carrossel com rolagem nativa (scroll-snap): funciona com toque, trackpad, mouse e setas do teclado.
 * Os controles só aparecem quando os slides não cabem na largura disponível.
 */
export function Carousel({ label, children, per = 3, perMd = 2, perSm = 1.15, tabs, apiRef, className = '' }: CarouselProps) {
  const track = useRef<HTMLDivElement | null>(null);
  const slides = Children.toArray(children);
  const [stops, setStops] = useState<number[]>([0]);
  const [active, setActive] = useState(0);
  const [overflow, setOverflow] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: true });

  /** Mede as posições em que a rolagem pode parar (um ponto por posição distinta) e o slide ativo. */
  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const items = Array.from(el.children) as HTMLElement[];
    // Posições de parada, ignorando as que ficam a poucos pixels da anterior (o fim da trilha conta uma vez só).
    const positions: number[] = [];
    for (const s of items) {
      const p = Math.min(Math.round(s.offsetLeft - items[0]!.offsetLeft), Math.max(0, Math.round(max)));
      if (positions.every((q) => Math.abs(q - p) > 8)) positions.push(p);
    }
    setStops(positions.length ? positions : [0]);
    setOverflow(max > 2);
    setEdges({ start: el.scrollLeft <= 2, end: el.scrollLeft >= max - 2 });
    let nearest = 0;
    positions.forEach((p, i) => { if (Math.abs(p - el.scrollLeft) < Math.abs((positions[nearest] ?? 0) - el.scrollLeft)) nearest = i; });
    setActive(nearest);
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(onScroll);
    observer.observe(el);
    el.addEventListener('scroll', onScroll, { passive: true });
    measure();
    return () => { observer.disconnect(); el.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  }, [measure, slides.length]);

  const goTo = useCallback((index: number) => {
    const el = track.current;
    if (!el) return;
    const target = stops[Math.max(0, Math.min(index, stops.length - 1))] ?? 0;
    el.scrollTo({ left: target, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [stops]);

  useEffect(() => {
    if (!apiRef) return;
    apiRef.current = { goTo };
    return () => { apiRef.current = null; };
  }, [apiRef, goTo]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(active + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(active - 1); }
  };

  const vars = { '--per': per, '--per-md': perMd, '--per-sm': perSm } as CSSProperties;
  const fades = `${overflow && !edges.start ? ' fade-start' : ''}${overflow && !edges.end ? ' fade-end' : ''}`;

  return (
    <div className={`carousel${overflow ? ' has-overflow' : ''} ${className}`.trim()} role="region" aria-roledescription="carrossel" aria-label={label} style={vars}>
      {tabs && (
        <div className="car-tabs" role="tablist" aria-label={label}>
          {tabs.map((t, i) => (
            <button key={t} type="button" role="tab" aria-selected={i === active} className={i === active ? 'on' : undefined} onClick={() => goTo(i)}>{t}</button>
          ))}
        </div>
      )}
      <div className={`car-track${fades}`} ref={track} tabIndex={0} onKeyDown={onKey} aria-label={`${label}: use as setas para navegar`}>
        {slides.map((child, i) => (
          <div key={i} className="car-slide" role="group" aria-roledescription="slide" aria-label={`${i + 1} de ${slides.length}`}>
            {child}
          </div>
        ))}
      </div>
      {overflow && (
        <div className="car-nav">
          {!tabs && (
            <div className="car-dots">
              {stops.map((_, i) => (
                <button key={i} type="button" aria-label={`Ir para a posição ${i + 1}`} aria-current={i === active} className={i === active ? 'on' : undefined} onClick={() => goTo(i)} />
              ))}
            </div>
          )}
          <span className="car-count" aria-live="polite">{active + 1} / {stops.length}</span>
          <div className="car-arrows">
            <button type="button" aria-label="Anterior" disabled={edges.start} onClick={() => goTo(active - 1)}>←</button>
            <button type="button" aria-label="Próximo" disabled={edges.end} onClick={() => goTo(active + 1)}>→</button>
          </div>
        </div>
      )}
    </div>
  );
}
