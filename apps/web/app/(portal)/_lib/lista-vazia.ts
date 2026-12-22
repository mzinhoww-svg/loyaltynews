// Listas públicas que nascem vazias (/webinars, /pro/estudos, /pro/fornecedores): enquanto a redação não publica o primeiro item,
// a página fica fora do índice (noindex, follow), fora do sitemap e sem o atalho da vitrine /pro. Com 1 item publicado, tudo volta
// sozinho, sem flag. Leitura que falhou (null) conta como vazia: sem lista confirmada não há o que indexar.
import type { Metadata } from 'next';

export const ROBOTS_LISTA_VAZIA = { index: false, follow: true } as const;

/** Há ao menos um item publicado? `null`/`undefined` = leitura falhou ou flag desligada. */
export const temPublicado = (total: number | null | undefined): boolean => typeof total === 'number' && total > 0;

/** Metadado `robots` da lista: noindex enquanto vazia; indexável (herda do layout) com 1 item publicado. */
export const robotsDaLista = (total: number | null | undefined): Pick<Metadata, 'robots'> =>
  temPublicado(total) ? {} : { robots: { ...ROBOTS_LISTA_VAZIA } };

/** Recorte por filtro na URL (cidade, segmento, origem...): fora do índice, com os links seguidos. Sem filtro, herda do layout. */
export const robotsDoFiltro = (valores: readonly (string | string[] | undefined)[]): Pick<Metadata, 'robots'> =>
  (valores.some((v) => Boolean(Array.isArray(v) ? v[0] : v)) ? { robots: { ...ROBOTS_LISTA_VAZIA } } : {});
