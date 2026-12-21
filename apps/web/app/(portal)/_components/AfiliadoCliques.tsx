'use client';
// afiliado_clique: qualquer link do portal marcado com data-ln-afiliado="<id do link>" envia o evento ao ser clicado (pagina = caminho
// atual). Hoje o portal ainda não tem link de afiliado; quem criar um só precisa marcar o atributo. Sem aceite de cookies, nada sai.
import { useEffect } from 'react';
import { enviarEvento } from '../../../lib/ln/eventos';

export function AfiliadoCliques() {
  useEffect(() => {
    const clique = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[data-ln-afiliado]');
      const id = a?.getAttribute('data-ln-afiliado');
      if (id) enviarEvento('afiliado_clique', { link_id: id, pagina: window.location.pathname });
    };
    document.addEventListener('click', clique);
    return () => document.removeEventListener('click', clique);
  }, []);
  return null;
}
