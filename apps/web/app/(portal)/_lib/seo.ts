import { createHash } from 'node:crypto';
import type { Metadata } from 'next';
import { podeGerarOgCard } from '../../../lib/og-card';
import { getEditoria } from './editorias';
import { SITE_NAME, SITE_URL } from './site';

/**
 * SEO técnico do portal (lançamento com domínio próprio): imagens de compartilhamento por editoria, robots de produção, canonical de listagens
 * paginadas e dados estruturados reutilizáveis. Tudo relativo ao domínio do release (`SITE_URL` = NEXT_PUBLIC_SITE_URL do build).
 */

export const OG_LARGURA = 1200;
export const OG_ALTURA = 630;
/** Imagem de compartilhamento padrão (pacote de marca do lançamento, public/og/padrao.png, 1200×630). */
export const OG_PADRAO_URL = '/og/padrao.png';
/** Logo QUADRADO da marca (512×512) para o Organization: o Google exige logo quadrado, não o banner de compartilhamento. */
export const LOGO_QUADRADO_URL = '/brand/icon-512.png';

/** Assets de og:image por editoria (pacote de marca ft/brand-assets-lancamento): public/og/editoria-<slug>.png, 1200×630. Slug sem asset cai no padrão. */
export const OG_EDITORIA_ASSETS: Readonly<Record<string, string>> = Object.fromEntries(
  ['mercado', 'programas', 'pontos', 'bancos', 'varejo', 'travel', 'tech', 'crm', 'global', 'regulacao'].map((s) => [s, `/og/editoria-${s}.png`]),
);

export interface OgImagem {
  url: string;
  width: number;
  height: number;
  alt: string;
}

export function ogImagemPadrao(): OgImagem {
  return { url: OG_PADRAO_URL, width: OG_LARGURA, height: OG_ALTURA, alt: SITE_NAME };
}

/** og:image da editoria (asset próprio quando existir; senão o padrão), com alt da editoria. */
export function ogImagemDaEditoria(slug: string): OgImagem {
  const nome = getEditoria(slug)?.name;
  return { url: OG_EDITORIA_ASSETS[slug] ?? OG_PADRAO_URL, width: OG_LARGURA, height: OG_ALTURA, alt: nome ? `${SITE_NAME}: ${nome}` : SITE_NAME };
}

/** Rota do card de OG por matéria (PNG gerado em app/og/noticia/[slug]/route.tsx). */
export const OG_MATERIA_PREFIXO = '/og/noticia/';
/** Foto da matéria servida pelo próprio site (app/og/foto/[slug]). */
export const OG_FOTO_PREFIXO = '/og/foto/';

/** Tipo mínimo da matéria para escolher a imagem: o publicado vence, o card gerado é o fallback. */
export interface MateriaParaOg {
  slug: string;
  title: string;
  editoriaSlug: string;
  authorLabel?: string;
  publishedAt?: string;
  image?: { src: string; alt: string } | null;
}

/**
 * Imagem de compartilhamento da matéria, na ordem de precedência:
 *  1. imagem publicada (Studio/API) — nunca é substituída por um card gerado;
 *  2. card de OG por matéria, quando a manchete cabe em 4 linhas;
 *  3. imagem da editoria — quando a manchete não cabe, para nunca publicar texto cortado.
 * A foto de outro site sai pela rota /og/foto, do próprio domínio, já em 1200×630: há portal que recusa o robô do LinkedIn.
 * Imagem do próprio site (caminho relativo) segue direta, sem declarar dimensões que não conhecemos.
 */
export type OgImagemMateria = { url: string; alt: string; width?: number; height?: number };

export function ogImagemDaMateria(a: MateriaParaOg): OgImagemMateria {
  if (a.image?.src && /^https:\/\//i.test(a.image.src)) {
    // `v` muda quando a foto muda, para a rede social não guardar a antiga
    const v = createHash('sha256').update(a.image.src).digest('hex').slice(0, 8);
    return { url: `${OG_FOTO_PREFIXO}${encodeURIComponent(a.slug)}?v=${v}`, width: OG_LARGURA, height: OG_ALTURA, alt: a.image.alt || a.title };
  }
  if (a.image?.src) return { url: a.image.src, alt: a.image.alt || a.title };
  const editoria = getEditoria(a.editoriaSlug)?.name ?? a.editoriaSlug;
  const cabe = podeGerarOgCard({ title: a.title, editoria, credit: a.authorLabel, publishedAt: a.publishedAt });
  if (cabe) return { url: `${OG_MATERIA_PREFIXO}${encodeURIComponent(a.slug)}`, width: OG_LARGURA, height: OG_ALTURA, alt: a.title };
  return { ...ogImagemDaEditoria(a.editoriaSlug), alt: `${SITE_NAME}: ${editoria}` };
}

/** Robots de produção indexável: o Google Discover e o Google Notícias pedem prévia grande de imagem. */
export const ROBOTS_INDEXAVEL: NonNullable<Metadata['robots']> = {
  index: true,
  follow: true,
  googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
};

/** Página pedida na URL (?page=N), mínimo 1. */
export const paginaDe = (raw: string | undefined): number => {
  const n = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(n) && n > 1 ? n : 1;
};

/** Canonical de listagem paginada: a 1ª página é o caminho puro; as demais apontam para si mesmas (?page=N), nunca para a 1ª. */
export const canonicalPaginado = (path: string, page: number): string => (page > 1 ? `${path}?page=${page}` : path);

/** Título único por página da listagem ("Análises — página 2"). */
export const tituloPaginado = (titulo: string, page: number): string => (page > 1 ? `${titulo} — página ${page}` : titulo);

/** Descrição única por página da listagem. */
export const descricaoPaginada = (descricao: string, page: number): string => (page > 1 ? `${descricao} Página ${page}.` : descricao);

/** Publisher (Organization com logo quadrado da marca) dos dados estruturados. */
export const PUBLISHER_LD = {
  '@type': 'Organization',
  name: SITE_NAME,
  url: SITE_URL,
  logo: { '@type': 'ImageObject', url: `${SITE_URL}${LOGO_QUADRADO_URL}`, width: 512, height: 512 },
} as const;

/** Página oficial da marca no LinkedIn (rodapé e dados estruturados). */
export const LINKEDIN_URL = 'https://www.linkedin.com/company/loyalty-news';

/** BreadcrumbList (schema.org); `path` ausente = página atual. */
export function breadcrumbLd(trilha: { nome: string; path?: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trilha.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.nome, ...(t.path ? { item: `${SITE_URL}${t.path}` } : {}) })),
  };
}

export interface Migalha { label: string; href?: string }
/** BreadcrumbList a partir da mesma trilha que a página mostra (`crumbs` do PageHead, sem o "Início"). */
export const trilhaLd = (trilha: readonly Migalha[]) => breadcrumbLd([{ nome: 'Início', path: '/' }, ...trilha.map((t) => ({ nome: t.label, path: t.href }))]);

/** Assinatura institucional das matérias; a página "Quem somos" explica quem assina. */
const ASSINATURA_REDACAO = 'Redação Loyalty News';
export const autorLd = (nome: string) => ({ '@type': 'Organization', name: nome, ...(nome === ASSINATURA_REDACAO ? { url: `${SITE_URL}/sobre` } : {}) });

export type TipoDePagina = 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage';
export interface DadosDaPagina { tipo?: TipoDePagina; nome: string; path: string; descricao?: string }

/** Página (schema.org). `nome` e `descricao` são o h1 e a abertura visíveis, não os textos da busca. */
export const paginaLd = ({ tipo = 'WebPage', nome, path, descricao }: DadosDaPagina) => ({
  '@context': 'https://schema.org',
  '@type': tipo,
  name: nome,
  ...(descricao ? { description: descricao } : {}),
  url: `${SITE_URL}${path}`,
  inLanguage: 'pt-BR',
  isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE_URL },
});

export interface ItemDeLista { nome: string; path: string }
/** Lista: `itens` são os que a página mostra, na ordem em que aparecem. */
export const colecaoLd = ({ itens = [], ...pagina }: Omit<DadosDaPagina, 'tipo'> & { itens?: readonly ItemDeLista[] }) => ({
  ...paginaLd({ ...pagina, tipo: 'CollectionPage' }),
  ...(itens.length ? { mainEntity: { '@type': 'ItemList', numberOfItems: itens.length, itemListElement: itens.map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE_URL}${x.path}`, name: x.nome })) } } : {}),
});

/** Série pública: só para página que mostra os registros e a fonte de cada um. */
export const datasetLd = (d: { nome: string; descricao: string; path: string; de: string; ate: string; medidas: readonly string[]; fontes: readonly string[] }) => ({
  '@context': 'https://schema.org',
  '@type': 'Dataset',
  name: d.nome,
  description: d.descricao,
  url: `${SITE_URL}${d.path}`,
  inLanguage: 'pt-BR',
  isAccessibleForFree: true,
  creator: PUBLISHER_LD,
  temporalCoverage: `${d.de}/${d.ate}`,
  variableMeasured: d.medidas,
  isBasedOn: [...new Set(d.fontes)],
});
