'use client';
// Filtros de /campanhas: abertos no desktop, recolhidos numa gaveta "Filtros (n)" no celular. Sem JavaScript, ficam abertos
// (o formulário funciona do mesmo jeito: tudo vai na URL).
import { useEffect, useRef, type ReactNode } from 'react';

export function GavetaFiltros({ ativos, children }: { ativos: number; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current && window.matchMedia('(max-width: 767px)').matches) ref.current.open = false;
  }, []);
  return (
    <details ref={ref} className="lnk-detalhes lnk-gaveta-filtros" open>
      <summary className="lnk-btn lnk-btn--quieto">Filtros{ativos ? ` (${ativos})` : ''}</summary>
      {children}
    </details>
  );
}
