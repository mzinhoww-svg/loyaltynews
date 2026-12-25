// Correções de auditoria de um artigo do blog e comparação de endereços. Sem banco nem Next: vale no proxy e nos testes.

/** Regra de imagem: vale para o <img> com este `src` (ou para a foto principal, com `hero`). */
export interface RegraImagem { src: string; new_src?: string; alt?: string; hero?: boolean }

/** Só os campos presentes valem. `json_ld: null` tira os dados estruturados da página. */
export interface Correcoes {
  title?: string;
  h1?: string;
  meta_description?: string;
  content?: string;
  images?: RegraImagem[];
  json_ld?: object | null;
}

/** Cabeçalho interno: o proxy diz ao layout raiz qual artigo do blog foi pedido (o que o visitante mandar é descartado). */
export const CABECALHO_ARTIGO = 'x-ln-blog-artigo';

/** Slug de `/blog/<slug>` (com ou sem barra final), ou null. */
export const slugDoCaminho = (pathname: string): string | null => /^\/blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(pathname)?.[1] ?? null;

const semWww = (h: string) => h.toLowerCase().replace(/^www\./, '');
const noSite = (u: URL, site: string) => /^https?:$/.test(u.protocol) && semWww(u.host) === semWww(new URL(site).host);

/** Slug do artigo de uma URL deste site (com ou sem www, barra final e consulta); null se for outra página ou outro domínio. */
export function slugDaUrl(url: string, site: string): string | null {
  try {
    const u = new URL(url, site);
    return noSite(u, site) ? slugDoCaminho(u.pathname) : null;
  } catch { return null; }
}

/** Endereço da imagem, para comparar `/foto.png` com `https://site/foto.png` (com ou sem www). */
export function enderecoDaImagem(src: string, site: string): string {
  try {
    const u = new URL(src.trim(), site);
    return noSite(u, site) ? `${u.pathname}${u.search}` : u.href;
  } catch { return src.trim(); }
}

/** Aplica as regras, em ordem, a uma imagem do artigo. */
export function corrigirImagem<T extends { src: string; alt: string }>(img: T, regras: readonly RegraImagem[] | undefined, site: string, hero = false): T {
  let atual = img;
  for (const r of regras ?? []) {
    const vale = (hero && r.hero) || (r.src !== '' && enderecoDaImagem(r.src, site) === enderecoDaImagem(atual.src, site));
    if (vale) atual = { ...atual, src: r.new_src ?? atual.src, alt: r.alt ?? atual.alt };
  }
  return atual;
}

const mesmaImagem = (a: RegraImagem, b: RegraImagem) => (a.hero && b.hero) || (a.src !== '' && a.src === b.src);

/** Soma uma correção às que já valem. Regra da mesma imagem é atualizada no lugar. */
export function somarCorrecoes(antes: Correcoes, novas: Correcoes): Correcoes {
  const { images, ...resto } = novas;
  const soma: Correcoes = { ...antes, ...resto };
  if (images?.length) {
    const lista = [...(antes.images ?? [])];
    for (const r of images) {
      const i = lista.findIndex((x) => mesmaImagem(x, r));
      if (i < 0) lista.push(r);
      else lista[i] = { ...lista[i]!, ...r, ...(lista[i]!.hero ? { hero: true } : {}) };
    }
    soma.images = lista;
  }
  return soma;
}

/** Nome do arquivo de chave do IndexNow (`/<chave>.txt`), quando o caminho tem esse formato. */
export const chaveDoArquivo = (pathname: string): string | null => /^\/([A-Za-z0-9-]{8,128})\.txt$/.exec(pathname)?.[1] ?? null;
