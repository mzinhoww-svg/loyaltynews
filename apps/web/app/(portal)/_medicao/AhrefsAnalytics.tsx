'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { AHREFS_CHAVE, AHREFS_SRC, podeMedirAhrefs } from './ahrefs';

type Janela = Window & { AhrefsAnalytics?: { sendEvent: (nome: string) => void } };

/**
 * Ahrefs Web Analytics (regras em ahrefs.ts). O script fica com a contagem automática desligada (data-no-pageview-auto) e a página é
 * contada aqui, uma vez por caminho: é o que permite deixar de fora as páginas do leitor também nas trocas de rota sem recarga.
 * O próprio script tira da URL tudo que não é parâmetro de campanha (utm etc.).
 */
export function AhrefsAnalytics({ producao }: { producao: boolean }) {
  const caminho = usePathname();
  const tag = useRef<HTMLScriptElement | null>(null);

  useEffect(() => {
    if (!caminho) return;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    const pode = podeMedirAhrefs({
      producao,
      host: window.location.hostname,
      caminho,
      referrer: document.referrer,
      sinalNaoRastrear: nav.globalPrivacyControl === true || nav.doNotTrack === '1',
    });
    // Script já carregado: cliques em links e envios de formulário também param nas páginas do leitor (o script lê estes atributos na hora).
    for (const a of ['data-no-link-click', 'data-no-form-submit']) tag.current?.toggleAttribute(a, !pode);
    if (!pode) return;
    const contar = () => (window as Janela).AhrefsAnalytics?.sendEvent('pageview');
    if (tag.current) {
      contar();
      return;
    }
    const s = document.createElement('script');
    s.async = true;
    s.src = AHREFS_SRC;
    s.dataset.key = AHREFS_CHAVE;
    s.setAttribute('data-no-pageview-auto', '');
    // Se o leitor trocar de página antes de o script chegar, conta a página em que ele está, desde que ela possa ser medida.
    s.addEventListener('load', () => {
      if (!s.hasAttribute('data-no-link-click')) contar();
    });
    tag.current = s;
    document.head.appendChild(s);
  }, [caminho, producao]);
  return null;
}
