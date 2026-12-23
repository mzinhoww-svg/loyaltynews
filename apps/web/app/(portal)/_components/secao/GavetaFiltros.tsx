'use client';
// Campos de filtro das seções: abertos no computador, recolhidos em "Filtros (n)" no celular. Sem JavaScript, ficam abertos
// (o formulário funciona do mesmo jeito: tudo vai na URL). `data-inicial` deixa o CSS recolher antes da hidratação, sem a página pular.
import { useEffect, useRef, type ReactNode } from 'react';

export function GavetaFiltros({ ativos, children }: { ativos: number; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (window.matchMedia('(max-width: 767px)').matches) d.open = false;
    d.removeAttribute('data-inicial');
  }, []);
  return (
    <details ref={ref} className="lnk-detalhes lnk-gaveta-filtros" open data-inicial="">
      <summary className="lnk-btn lnk-btn--quieto">Filtros{ativos ? ` (${ativos})` : ''}</summary>
      {children}
    </details>
  );
}
