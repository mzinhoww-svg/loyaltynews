import type { Metadata } from 'next';
import Link from 'next/link';
import { FiltroGrupo, Filtros } from '../_components/Filtros';
import { WithSidebar } from '../_components/Sidebar';
import { PaginaLd } from '../_components/PaginaLd';
import { EmptyState, PageHead, RankedList } from '../_components/ui';
import { robotsDaLista } from '../_lib/lista-vazia';
import { getSource } from '../_lib/source';
import type { TrendingWindow } from '../_lib/types';

// Dinâmica: a fonte api lê com cache 'no-store'; com revalidate o Next congelaria no build a cópia sem API ("Page changed from static to dynamic at runtime").
export const dynamic = 'force-dynamic';
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ janela?: string }> }): Promise<Metadata> {
  const total = (await searchParams).janela ? 0 : (await getSource().getTrending('24h')).length;
  return {
    title: 'Notícias de fidelidade mais lidas',
    description: 'As matérias mais lidas do Loyalty News nas últimas 24 horas, 7 e 30 dias.',
    alternates: { canonical: '/em-alta' },
    // ranking vazio ou recorte de período: fora do índice
    ...robotsDaLista(total),
  };
}

const TITULO = 'Em alta';
const LEAD = 'As matérias mais abertas no portal em cada período, pela nossa contagem de visitas.';
const TRILHA = [{ label: TITULO }];

const WINDOWS: { id: TrendingWindow; label: string }[] = [
  { id: '24h', label: '24h' },
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' },
];

export default async function EmAltaPage({ searchParams }: { searchParams: Promise<{ janela?: string }> }) {
  const sp = await searchParams;
  const win = (WINDOWS.find((w) => w.id === sp.janela)?.id ?? '24h') as TrendingWindow;
  const items = await getSource().getTrending(win);
  return (
    <div className="lt">
      <PaginaLd tipo="CollectionPage" nome={TITULO} descricao={LEAD} path="/em-alta" trilha={TRILHA} itens={items.map((a) => ({ nome: a.title, path: `/noticia/${a.slug}` }))} />
      <PageHead title={TITULO} lead={LEAD} crumbs={TRILHA} />
      <Filtros rotulo="Período do ranking">
        <FiltroGrupo
          rotulo="Período"
          rotuloOculto
          rotuloLista="Janela de tempo"
          atual="true"
          opcoes={WINDOWS.map((w) => ({ rotulo: w.label, href: w.id === '24h' ? '/em-alta' : `/em-alta?janela=${w.id}`, ativo: w.id === win, padrao: w.id === '24h' }))}
        />
      </Filtros>
      <WithSidebar trending={false}>
        <div className="lt-ranking">
          {items.length ? (
            <RankedList items={items} headingLevel={2} />
          ) : (
            <EmptyState title="Ranking em formação" action={<Link className="lnk-btn lnk-btn--quieto" href="/noticias">Ver as últimas notícias</Link>}>
              Ainda não há visitas suficientes neste período para montar o ranking.
            </EmptyState>
          )}
        </div>
      </WithSidebar>
    </div>
  );
}
