import { useEffect, useRef, useState } from 'react';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Blocos que entram com animação ao aparecer na tela. */
const REVEAL_SELECTOR = [
  '.head2', '.side', '.arrow', '.stations', '.detail', '.sim-form', '.sim-out', '.iso',
  '.area', '.tr', '.job', '.voice', '.sk', '.ec', '.contract', '.versioning',
].join(',');

/**
 * Revela os blocos ao rolar a página. É melhoria progressiva: sem JavaScript, sem IntersectionObserver
 * ou com "reduzir movimento" ativo, tudo aparece normalmente desde o início.
 */
export function useRevealOnScroll() {
  useEffect(() => {
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) return;
    const root = document.documentElement;
    const targets = Array.from(document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    for (const el of targets) {
      const siblings = el.parentElement ? Array.from(el.parentElement.children).filter((c) => c.matches(REVEAL_SELECTOR)) : [];
      el.style.setProperty('--d', `${Math.min(Math.max(siblings.indexOf(el), 0), 6) * 80}ms`);
    }
    root.classList.add('reveal-on');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
    );
    targets.forEach((t) => observer.observe(t));
    return () => {
      observer.disconnect();
      root.classList.remove('reveal-on');
    };
  }, []);
}

/** Conta de 0 até o número do texto (ex.: "8+ anos") quando o elemento aparece na tela. */
export function useCountUp(text: string, durationMs = 1200) {
  const match = /^(\d+)(.*)$/.exec(text);
  const target = match ? Number(match[1]) : null;
  const suffix = match ? (match[2] ?? '') : '';
  const ref = useRef<HTMLElement | null>(null);
  const [value, setValue] = useState<number | null>(target);

  useEffect(() => {
    const el = ref.current;
    if (target === null || !el || prefersReducedMotion() || !('IntersectionObserver' in window)) return;
    let frame = 0;
    setValue(0);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min((now - start) / durationMs, 1);
        setValue(Math.round(target * (1 - (1 - t) ** 3)));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [target, durationMs]);

  return { ref, display: target === null ? text : `${value ?? target}${suffix}` };
}

/** Indica se a página já rolou, para a barra de navegação ganhar sombra. */
export function useScrolled(offset = 8) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > offset);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [offset]);
  return scrolled;
}

/** True enquanto o elemento está visível (não se desliga depois da primeira vez, ao contrário do reveal). */
export function useInView(ref: { current: Element | null }, threshold = 0.2) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), { threshold });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, threshold]);
  return inView;
}
