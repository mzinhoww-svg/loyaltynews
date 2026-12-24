import type { Metadata } from 'next';
import Link from 'next/link';
import { parsePage } from '../_components/Listing';
import { SearchInput } from '../_components/ds-client';
import { ProgramasNaBusca } from '../_components/ProgramasNaBusca';
import { GuiasNaBusca } from '../_components/conteudo/Chamadas';
import { WithSidebar } from '../_components/Sidebar';
import { AtalhosEditorias, ListaLeitura } from '../_components/ListaLeitura';
import { contar } from '../_lib/contagem';
import { ErrorState } from '../_components/states';
import { EmptyState, PageHead, Pager } from '../_components/ui';
import { getSource } from '../_lib/source';

export const metadata: Metadata = {
  title: 'Busca',
  description: 'Busque matérias, editorias e temas no Loyalty News.',
  // Resultados de busca não são indexáveis (evita URLs duplicadas, Blueprint §2).
  robots: { index: false, follow: true },
  alternates: { canonical: '/busca' },
};

export default async function BuscaPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 100);
  const result = q ? await getSource().search(q, parsePage(sp.page)) : null;
  return (
    <div className="lt lt-busca">
      <PageHead title="Busca" lead="Pesquise por matérias, empresas, programas ou temas." crumbs={[{ label: 'Busca' }]} />
      {/* Sem termo o campo já vem com foco (autofocus do HTML): a lupa do cabeçalho sem JavaScript leva a esta página e cai direto no campo. */}
      <SearchInput action="/busca" defaultValue={q} label="Buscar no portal" autoFocus={!q} />
      <WithSidebar>
        <div aria-live="polite">
          {q && !result?.unavailable && <ProgramasNaBusca q={q} />}
          {q && <GuiasNaBusca q={q} />}
          {!result ? (
            <>
              <EmptyState title="Digite um termo para buscar">Os resultados vêm da busca no título e no resumo das matérias publicadas, da mais recente para a mais antiga.</EmptyState>
              <AtalhosEditorias titulo="Ou navegue pelas editorias" />
            </>
          ) : result.unavailable ? (
            <ErrorState title="Não conseguimos buscar agora" retryHref={`/busca?q=${encodeURIComponent(q)}`}>
              A busca não respondeu; isso não significa que não haja resultados para “{q}”. Tente novamente em instantes.
            </ErrorState>
          ) : result.items.length ? (
            <>
              <p className="lt-busca__total" data-testid="result-count">{contar(result.total, 'resultado', 'resultados')} para “{q}”</p>
              <ListaLeitura itens={result.items} />
              <Pager page={result} basePath="/busca" query={{ q }} />
            </>
          ) : (
            <>
              <EmptyState title={`Nenhum resultado para “${q}”`} action={<><Link className="lnk-btn lnk-btn--quieto" href="/noticias">Ver as últimas notícias</Link><Link className="lnk-btn lnk-btn--quieto" href="/em-alta">Ver as mais lidas</Link></>}>
                Tente outro termo: a busca procura no título e no resumo das matérias publicadas.
              </EmptyState>
              <AtalhosEditorias titulo="Ou navegue pelas editorias" />
            </>
          )}
        </div>
      </WithSidebar>
    </div>
  );
}
