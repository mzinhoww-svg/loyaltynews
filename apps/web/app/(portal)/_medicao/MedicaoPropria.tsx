'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { buildCollectPayload, shouldSend } from '@ln/analytics/client';

/**
 * Medição própria do portal (flag `analytics`): uma visualização por página aberta, enviada ao próprio site com sendBeacon.
 * Sem cookie, sem armazenamento no navegador, sem identificador e sem código de terceiro; o corpo leva só o caminho (sem query),
 * a origem bruta (o servidor guarda só a categoria) e a largura da janela (vira mobile/tablet/desktop). GPC ou DNT ligados: nada sai.
 * Não depende do aceite de cookies (isso é do GA4, em _consentimento). `ativa` vem do servidor (flag lida em execução).
 */
export function MedicaoPropria({ ativa }: { ativa: boolean }) {
  const caminho = usePathname();
  useEffect(() => {
    if (!ativa || !caminho) return;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (!shouldSend({ gpc: nav.globalPrivacyControl === true, dnt: nav.doNotTrack === '1' })) return;
    // A origem só vale na primeira página da visita: nas trocas de rota internas, o document.referrer do navegador não muda.
    const primeira = !(window as Window & { __lnMedido?: boolean }).__lnMedido;
    (window as Window & { __lnMedido?: boolean }).__lnMedido = true;
    const corpo = JSON.stringify(buildCollectPayload({ pathname: caminho, referrer: primeira ? document.referrer : window.location.origin, innerWidth: window.innerWidth }));
    try {
      if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon('/api/analytics/collect', corpo)) return;
      void fetch('/api/analytics/collect', { method: 'POST', body: corpo, keepalive: true, credentials: 'omit' }).catch(() => undefined);
    } catch {
      /* medição nunca quebra a página */
    }
  }, [ativa, caminho]);
  return null;
}
