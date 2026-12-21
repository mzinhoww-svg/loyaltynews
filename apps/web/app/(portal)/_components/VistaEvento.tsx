'use client';
// Envia um evento LN quando o bloco fica visível (≥ 50 % da área por ≥ 1 s), uma vez por carregamento. Mesma régua de visibilidade
// dos anúncios (trackVisible). Sem aceite de cookies, enviarEvento não envia nada.
import { useEffect, useRef, type ReactNode } from 'react';
import { enviarEvento, type EventoLn, type Props } from '../../../lib/ln/eventos';
import { trackVisible } from '../_lib/ads';

export function VistaEvento({ evento, props, className, children }: { evento: EventoLn; props?: Props; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const chave = JSON.stringify(props ?? {});
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    return trackVisible(el, () => enviarEvento(evento, props), {
      observe(target, onRatio) {
        const io = new IntersectionObserver((entries) => entries.forEach((e) => onRatio(e.intersectionRatio)), { threshold: [0, 0.5, 1] });
        io.observe(target);
        return () => io.disconnect();
      },
      setTimeout: (fn, ms) => window.setTimeout(fn, ms),
      clearTimeout: (t) => window.clearTimeout(t as number),
      pageVisible: () => document.visibilityState === 'visible',
    });
    // `chave` resume props
  }, [evento, chave]);
  return <div ref={ref} className={className}>{children}</div>;
}
