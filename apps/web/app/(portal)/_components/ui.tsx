import {
  AdSlot as DsAdSlot,
  ArticleCard as DsArticleCard,
  Breadcrumb,
  EmptyState as DsEmptyState,
  MockBadge,
  Pagination,
  type AdPosition,
} from '@ln/ui';
import Link from 'next/link';
import { cache, type ReactNode } from 'react';
import { AD_POSITION_OF, fetchAdPlan, type AdPlan } from '../_lib/ads';
import { portalApiBase } from '../_lib/commercial-source';
import { editoriaName } from '../_lib/editorias';
import { imagemDoCard } from '../_lib/ilustracao';
import { getSource } from '../_lib/source';
import type { AdSlotId, Article, Page } from '../_lib/types';
import { PortalAd } from './PortalAd';

/** Selo compacto: "MOCK" visível; o texto completo para leitor de tela ("· dados de exemplo") vem do `MockBadge` do DS (ln-sr-only). */
export function MockTag() {
  return <MockBadge label="" />;
}

/** Estado vazio honesto (DS `EmptyState`): título, uma frase e até duas ações (links ou botões). Aparência em vazias-ln.css. */
export function EmptyState({ title, children, appearance = 'inline', action }: { title: string; children?: ReactNode; appearance?: 'inline' | 'box'; action?: ReactNode }) {
  return <DsEmptyState title={title} description={children} appearance={appearance} action={action} />;
}

export function PageHead({
  title,
  lead,
  crumbs,
}: {
  title: string;
  lead?: string;
  crumbs?: { label: string; href?: string }[];
}) {
  return (
    <div className="pt-pagehead">
      {crumbs && <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, ...crumbs]} />}
      <h1>{title}</h1>
      {lead && <p className="pt-lead">{lead}</p>}
    </div>
  );
}

/** Seta decorativa dos rótulos "Ver todas/editoria": SVG, não o carácter U+2192 (fora do subset latin da Inter). */
export function Arrow({ direcao = 'direita' }: { direcao?: 'direita' | 'esquerda' } = {}) {
  return (
    <svg className="pt-arrow" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={direcao === 'direita' ? 'M2.5 8h11M9 3.5L13.5 8 9 12.5' : 'M13.5 8h-11M7 3.5L2.5 8 7 12.5'} />
    </svg>
  );
}

export function Section({
  title,
  href,
  moreLabel = 'Ver mais',
  id,
  editoria,
  tituloProprio,
  children,
}: {
  title: string;
  href?: string;
  moreLabel?: string;
  id?: string;
  /** Seção de uma editoria só: o título já diz a editoria, então os cartões não a repetem. */
  editoria?: boolean;
  /** O título foi escrito pela redação no Studio (não é o padrão): marca a seção para o visual nunca escondê-lo. */
  tituloProprio?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={['pt-section', editoria && 'pt-section--editoria', tituloProprio && 'pt-section--titulo-proprio'].filter(Boolean).join(' ')} aria-labelledby={id ? `${id}-t` : undefined} id={id}>
      <div className="pt-section-head">
        <h2 id={id ? `${id}-t` : undefined}>{title}</h2>
        {href && (
          <Link href={href} className="pt-more">
            {moreLabel}
            <Arrow />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

type CardSize = 'lg' | 'md' | 'sm' | 'compact';

/** Adapta o `Article` do portal ao `ArticleCard` do design system. */
export function ArticleCard({
  article,
  size = 'md',
  rank,
  headingLevel = 3,
  withImage = true,
  hideEditoria = false,
  semPlaca = false,
}: {
  article: Article;
  size?: CardSize;
  rank?: number;
  headingLevel?: 2 | 3 | 4;
  /** `false` força a variante só-texto. */
  withImage?: boolean;
  /** Esconde o selo da editoria (na página da própria editoria). */
  hideEditoria?: boolean;
  /** Matéria sem foto fica só com o texto, sem a placa da marca no lugar. */
  semPlaca?: boolean;
}) {
  const nome = editoriaName(article.editoriaSlug);
  const imagem = imagemDoCard(article);
  return (
    <DsArticleCard
      title={article.title}
      href={`/noticia/${article.slug}`}
      size={size}
      editoria={{ slug: article.editoriaSlug, nome }}
      excerpt={article.summary}
      publishedAt={article.publishedAt}
      readingMinutes={article.readingMinutes}
      author={article.authorLabel}
      imageSrc={withImage ? imagem?.src : undefined}
      imageAlt={withImage ? imagem?.alt : undefined}
      imageLabel={withImage ? (imagem?.label ?? undefined) : undefined}
      headingLevel={headingLevel}
      rank={rank}
      isMock={article.mock}
      linkAs={Link}
      hideEditoria={hideEditoria}
      // Redesenho (16/12): cartão único em todo o portal. Sem foto (ou foto que não carrega), reserva tipográfica com a editoria.
      mediaFallback={withImage && !semPlaca && size !== 'compact' ? nome : undefined}
    />
  );
}

/** `headingLevel`: use 2 quando a grade vem logo abaixo do h1 (listagens); 3 dentro de uma Section (h2). */
export function ArticleGrid({ items, cols = 4, headingLevel = 3, hideEditoria = false }: { items: Article[]; cols?: 3 | 4; headingLevel?: 2 | 3 | 4; hideEditoria?: boolean }) {
  // Uma única variante de card por grade, sempre com a área de imagem: matéria sem foto mostra a reserva tipográfica (redesenho, 16/12).
  const withImage = items.length > 0;
  // A grade se ajusta ao número de itens: 1 item = linha única (miniatura ao lado), 2 itens = 2 colunas.
  const n = Math.min(items.length, cols);
  const cls = ['pt-grid', cols === 3 && 'pt-grid-3', n <= 2 && `pt-grid--n${n}`].filter(Boolean).join(' ');
  return (
    <div className={cls}>
      {items.map((a) => (
        <ArticleCard key={a.slug} article={a} headingLevel={headingLevel} withImage={withImage} hideEditoria={hideEditoria} size={n === 1 && withImage ? 'sm' : 'md'} />
      ))}
    </div>
  );
}

export function RankedList({ items, headingLevel = 3 }: { items: Article[]; headingLevel?: 2 | 3 | 4 }) {
  return (
    <ol className="pt-list">
      {items.map((a, i) => (
        <li key={a.slug}>
          <ArticleCard article={a} size="compact" rank={i + 1} headingLevel={headingLevel} />
        </li>
      ))}
    </ol>
  );
}

/** Paginação por querystring com links reais (DS `Pagination`). */
export function Pager({ page, basePath, query }: { page: Page<unknown>; basePath: string; query?: Record<string, string> }) {
  const pages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const href = (n: number) => {
    const p = new URLSearchParams(query);
    if (n > 1) p.set('page', String(n));
    const qs = p.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  return <Pagination page={page.page} totalPages={pages} hrefFor={href} linkAs={Link} />;
}

const AD_POSITION: Record<AdSlotId, AdPosition> = {
  topo: 'TOP',
  'entre-secoes': 'HOME_BETWEEN',
  'sidebar-1': 'SIDEBAR_1',
  'sidebar-2': 'SIDEBAR_2',
  'sidebar-3': 'SIDEBAR_3',
  'in-article': 'ARTICLE_INLINE',
  rodape: 'FOOTER',
};

/** Plano das posições (modo api): uma leitura por requisição, cacheável por 60 s. O servidor nunca chama o serve (impressão só no navegador). */
export const loadAdPlan = cache((): Promise<AdPlan> => fetchAdPlan(portalApiBase()));

/**
 * Espaço publicitário. Só criativo real aparece; sem criativo a posição fica oculta, sem espaço reservado.
 *  - Modo api: o servidor consulta o PLANO (posição disponível ou não). Disponível reserva a dimensão do plano e entrega a um componente
 *    cliente que, depois de hidratar, pede o anúncio, rotula como "Publicidade" e reporta a visibilidade. Indisponível não renderiza nada.
 *  - Demais modos: `getAd` (sem criativo no inventário, nada é renderizado).
 */
export async function AdSlot({ slot }: { slot: AdSlotId }) {
  const src = getSource();
  if (src.kind === 'api') {
    const planned = (await loadAdPlan()).get(AD_POSITION_OF[slot]);
    if (!planned) return null;
    return <PortalAd position={planned.positionId as AdPosition} width={planned.width} height={planned.height} desktop={planned.desktop} mobileFormats={planned.mobile} />;
  }
  const ad = await src.getAd(slot);
  if (!ad) return null;
  return (
    <DsAdSlot position={AD_POSITION[slot]}>
      <a href={ad.href} rel="sponsored noopener">
        <img src={ad.imageSrc} alt={ad.alt} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
      </a>
    </DsAdSlot>
  );
}
