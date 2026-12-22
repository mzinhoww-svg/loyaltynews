import { theLoyalInscricaoAberta } from '@/lib/portal-formularios';
import Link from 'next/link';
import { cache, type ReactNode } from 'react';
import { getSource } from '../_lib/source';
import type { AdSlotId } from '../_lib/types';
import { AD_POSITION_OF } from '../_lib/ads';
import { AdSlot, Arrow, loadAdPlan, RankedList } from './ui';

/** Uma leitura por requisição: WithSidebar decide se há lateral e Sidebar a desenha com o mesmo ranking. */
const lerEmAlta = cache(() => getSource().getTrending('24h'));

/**
 * Barra lateral: "Em alta" (só quando há ranking real), anúncios reais e The Loyal (flag). Sem texto de vazio repetido.
 * V-09: nas páginas internas (`compact`) o ranking é só posição + título, para a lateral não ficar mais alta que o conteúdo;
 * `trending={false}` tira o painel onde o próprio ranking é o conteúdo (/em-alta). A home usa a versão completa.
 */
export async function Sidebar({ compact = false, trending: showTrending = true, topo, semTheLoyal = false }: { compact?: boolean; trending?: boolean; topo?: ReactNode; semTheLoyal?: boolean } = {}) {
  const trending = showTrending ? (await lerEmAlta()).slice(0, 5) : [];
  return (
    <aside className={compact ? 'pt-side pt-side--compact' : 'pt-side'} aria-label="Barra lateral">
      {topo}
      <AdSlot slot="sidebar-1" />
      {trending.length > 0 && (
        <section className="pt-panel" aria-labelledby="side-trending">
          <h2 id="side-trending" className="pt-panel-title">
            Em alta
          </h2>
          <RankedList items={trending} />
          <Link href="/em-alta" className="pt-more">
            Ver ranking<Arrow />
          </Link>
        </section>
      )}
      <AdSlot slot="sidebar-2" />
      {!semTheLoyal && theLoyalInscricaoAberta() && (
        <section className="pt-panel" aria-labelledby="side-loyal">
          <h2 id="side-loyal" className="pt-panel-title">
            The Loyal
          </h2>
          <p>A newsletter do mercado de fidelidade ainda não começou a circular. Inscreva-se para a primeira edição.</p>
          <Link href="/the-loyal" className="ln-btn ln-btn--primary">
            Inscrever-se
          </Link>
        </section>
      )}
      <AdSlot slot="sidebar-3" />
    </aside>
  );
}

const SIDE_ADS: AdSlotId[] = ['sidebar-1', 'sidebar-2', 'sidebar-3'];

/**
 * Conteúdo + lateral. A lateral só existe quando tem o que mostrar (anúncio real, "Em alta" com dado ou The Loyal ligado);
 * sem nada, o conteúdo ocupa a largura toda (sem coluna vazia).
 */
export async function WithSidebar({ children, trending: showTrending = true, topo, semTheLoyal = false }: { children: ReactNode; trending?: boolean; topo?: ReactNode; semTheLoyal?: boolean }) {
  const src = getSource();
  const [trending, hasSideAd] = await Promise.all([
    showTrending ? lerEmAlta() : Promise.resolve([]),
    src.kind === 'api'
      ? loadAdPlan().then((plan) => SIDE_ADS.some((s) => plan.has(AD_POSITION_OF[s])))
      : Promise.all(SIDE_ADS.map((s) => src.getAd(s))).then((ads) => ads.some(Boolean)),
  ]);
  if (trending.length === 0 && !hasSideAd && !topo && (semTheLoyal || !theLoyalInscricaoAberta())) return <>{children}</>;
  return (
    <div className="pt-layout">
      <div className="pt-col">{children}</div>
      <Sidebar compact trending={showTrending} topo={topo} semTheLoyal={semTheLoyal} />
    </div>
  );
}
