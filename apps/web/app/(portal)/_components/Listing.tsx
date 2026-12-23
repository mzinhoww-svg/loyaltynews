import Link from 'next/link';
import type { ReactNode } from 'react';
import { FiltroGrupo, Filtros } from './Filtros';
import { EDITORIAS } from '../_lib/editorias';
import { getSource } from '../_lib/source';
import type { ContentType } from '../_lib/types';
import { contar } from '../_lib/contagem';
import { canonicalPaginado } from '../_lib/seo';
import { PaginaLd } from './PaginaLd';
import { WithSidebar } from './Sidebar';
import { ErrorState } from './states';
import { AtalhosEditorias, ListaLeitura } from './ListaLeitura';
import { AdSlot, ArticleCard, EmptyState, PageHead, Pager } from './ui';

export function parsePage(raw: string | string[] | undefined): number {
  const v = Array.isArray(raw) ? raw[0] : raw;
  const n = Number.parseInt(v ?? '1', 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

interface ListingProps {
  title: string;
  lead?: string;
  basePath: string;
  page: number;
  crumbs?: { label: string; href?: string }[];
  editoriaSlug?: string;
  contentType?: ContentType;
  emptyTitle?: string;
  emptyText?: string;
  showEditoriaChips?: boolean;
  /** Atalho ao lado do título. */
  acao?: ReactNode;
  /** Redesenho (16/12): na 1ª página, a matéria mais recente vira manchete acima da grade. */
  manchete?: boolean;
}

/** Listagem paginada com estado vazio honesto. Usada por /noticias, formatos e editorias. */
export async function Listing(p: ListingProps) {
  const data = await getSource().getLatest({
    page: p.page,
    pageSize: 12,
    editoriaSlug: p.editoriaSlug,
    contentType: p.contentType,
  });
  const comManchete = (p.manchete ?? true) && p.page === 1 && data.items.length >= 4;
  const crumbs = p.crumbs ?? [{ label: p.title }];
  const hideEditoria = Boolean(p.editoriaSlug);
  return (
    <div className="lt">
      <PaginaLd
        tipo="CollectionPage"
        nome={p.title}
        descricao={p.lead}
        path={canonicalPaginado(p.basePath, p.page)}
        trilha={p.editoriaSlug ? undefined : crumbs /* a editoria emite a própria trilha, sem o nível "Editorias" */}
        itens={data.unavailable ? [] : data.items.map((a) => ({ nome: a.title, path: `/noticia/${a.slug}` }))}
      />
      <AdSlot slot="topo" />
      <div className="lt-topo">
        <PageHead title={p.title} lead={p.lead} crumbs={crumbs} />
        {p.acao}
      </div>
      {(p.showEditoriaChips || p.editoriaSlug) && (
        <Filtros rotulo="Editorias">
          <FiltroGrupo
            rotulo="Editoria"
            rotuloOculto
            opcoes={[
              { rotulo: 'Todas', href: '/noticias', ativo: !p.editoriaSlug, padrao: true },
              ...EDITORIAS.map((e) => ({ rotulo: e.name, href: `/editoria/${e.slug}`, ativo: e.slug === p.editoriaSlug })),
            ]}
          />
        </Filtros>
      )}
      <WithSidebar>
        <div>
          {data.unavailable ? (
            <ErrorState title="Não conseguimos carregar as matérias agora" retryHref={p.page > 1 ? `${p.basePath}?page=${p.page}` : p.basePath}>
              Isso não significa que não haja matérias aqui: tente novamente em instantes.
            </ErrorState>
          ) : data.total > 0 && data.items.length === 0 ? (
            <EmptyState title="Não há matérias nesta página" action={<Link className="lnk-btn lnk-btn--quieto" href={p.basePath}>Voltar à primeira página</Link>}>
              A listagem tem {contar(data.total, 'matéria', 'matérias')} em outras páginas.
            </EmptyState>
          ) : data.items.length ? (
            <>
              {comManchete ? (
                <div className="pt-manchete" data-testid="manchete">
                  <ArticleCard article={data.items[0]!} size="lg" headingLevel={2} hideEditoria={hideEditoria} semPlaca />
                </div>
              ) : null}
              <ListaLeitura itens={comManchete ? data.items.slice(1) : data.items} colunas hideEditoria={hideEditoria} />
              <Pager page={data} basePath={p.basePath} />
            </>
          ) : (
            <EmptyState
              title={p.emptyTitle ?? 'Em breve: primeiras matérias'}
              action={p.basePath === '/noticias' ? undefined : <Link className="lnk-btn lnk-btn--quieto" href="/noticias">Ver as últimas notícias</Link>}
            >
              {p.emptyText ?? 'Ainda não há matérias publicadas aqui. Quando houver, elas aparecerão em ordem de publicação.'}
            </EmptyState>
          )}
          {/* Formato com pouca ou nenhuma matéria: as editorias levam o leitor adiante. */}
          {p.contentType && !data.unavailable && data.total < 4 ? <AtalhosEditorias titulo="Navegue pelas editorias" /> : null}
        </div>
        </WithSidebar>
      <AdSlot slot="rodape" />
    </div>
  );
}
