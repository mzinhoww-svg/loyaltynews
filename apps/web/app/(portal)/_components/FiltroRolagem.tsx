'use client';

import { useEffect, useRef } from 'react';

/**
 * No celular cada grupo de filtros é uma linha que rola de lado. Ao abrir (ou trocar de filtro), traz a opção ativa
 * para a área visível da sua linha, sem mexer na rolagem vertical da página. Também marca as linhas que têm mais
 * conteúdo à direita/esquerda (data-rola), para o CSS mostrar o esmaecido só onde há o que rolar.
 */
export function RolarFiltroAtivo() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const raiz = ref.current?.closest('.lnf');
    if (!raiz) return;
    const trilhos = [...raiz.querySelectorAll<HTMLElement>('.lnf-trilho')];
    const marcar = (t: HTMLElement) => {
      const fim = t.scrollWidth - t.clientWidth;
      const rola = fim <= 1 ? '' : t.scrollLeft <= 1 ? 'fim' : t.scrollLeft >= fim - 1 ? 'inicio' : 'ambos';
      if (rola) t.dataset.rola = rola;
      else delete t.dataset.rola;
    };
    const limpeza: (() => void)[] = [];
    for (const t of trilhos) {
      const ativo = t.querySelector<HTMLElement>('[aria-current]');
      if (ativo && t.scrollWidth > t.clientWidth) {
        t.scrollLeft = Math.max(0, ativo.offsetLeft - (t.clientWidth - ativo.offsetWidth) / 2);
      }
      marcar(t);
      const f = () => marcar(t);
      t.addEventListener('scroll', f, { passive: true });
      limpeza.push(() => t.removeEventListener('scroll', f));
    }
    const ro = new ResizeObserver(() => trilhos.forEach(marcar));
    trilhos.forEach((t) => ro.observe(t));
    return () => {
      limpeza.forEach((f) => f());
      ro.disconnect();
    };
  });
  return <span ref={ref} hidden />;
}
