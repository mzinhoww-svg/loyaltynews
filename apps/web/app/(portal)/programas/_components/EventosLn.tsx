'use client';
// Envia o evento de abertura da página e escuta cliques em elementos com data-ln-evento (fontes, filtros, "só diferenças").
// Tudo passa por enviarEvento, que só envia com o aceite de cookies analíticos.
import { useEffect } from 'react';
import { enviarEvento, origemDe, type EventoLn, type Props } from '@/lib/ln/eventos';

export function EventosLn({ evento, props, comOrigem }: { evento: EventoLn; props?: Props; comOrigem?: boolean }) {
  useEffect(() => {
    // Espera o consentimento carregar o gtag (o banner pode estar decidindo agora).
    const t = window.setTimeout(() => {
      enviarEvento(evento, comOrigem ? { ...props, origem: origemDe(document.referrer, window.location.host) } : props);
    }, 600);
    const clique = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-ln-evento]');
      if (!el) return;
      let p: Props = {};
      try { p = JSON.parse(el.getAttribute('data-ln-props') ?? '{}') as Props; } catch { /* ignora */ }
      enviarEvento(el.getAttribute('data-ln-evento') as EventoLn, p);
    };
    document.addEventListener('click', clique);
    return () => { window.clearTimeout(t); document.removeEventListener('click', clique); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- um envio por página
  }, []);
  return null;
}
