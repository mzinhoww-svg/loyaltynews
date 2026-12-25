// HTML dos artigos do blog: limpeza, imagens corrigidas e índice. E a leitura da página pública, para conferir o que está no ar.
import { createHash } from 'node:crypto';
import { Parser } from 'htmlparser2';
import sanitizeHtml from 'sanitize-html';
import { corrigirImagem, type RegraImagem } from './tipos';

const TAGS = [
  'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'div', 'section', 'span', 'blockquote', 'pre', 'code', 'cite', 'q', 'abbr', 'time', 'mark', 'small',
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'sub', 'sup', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'details', 'summary',
  'table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'a', 'img', 'figure', 'figcaption',
];

export interface OpcoesHtml { regras?: readonly RegraImagem[]; site?: string }

/** Tira script, evento, iframe, estilo e formulário. O H1 é o título da página: no corpo vira H2. */
export function limparHtml(html: string, { regras, site = 'https://www.loyaltynews.com.br' }: OpcoesHtml = {}): string {
  return sanitizeHtml(html, {
    allowedTags: TAGS,
    allowedAttributes: {
      '*': ['id', 'lang', 'dir', 'title'],
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
      th: ['colspan', 'rowspan', 'scope'], td: ['colspan', 'rowspan'], col: ['span'], colgroup: ['span'],
      ol: ['start', 'reversed', 'type'], li: ['value'], time: ['datetime'], details: ['open'], blockquote: ['cite'], q: ['cite'],
    },
    allowedSchemes: ['https', 'http', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['https', 'http'] },
    allowProtocolRelative: false,
    transformTags: {
      h1: 'h2',
      a: (tagName, a) => ({ tagName, attribs: a.target === '_blank' ? { ...a, rel: [...new Set([...(a.rel ?? '').split(/\s+/).filter(Boolean), 'noopener'])].join(' ') } : a }),
      img: (tagName, a) => {
        const { src, alt } = corrigirImagem({ src: a.src ?? '', alt: a.alt ?? '' }, regras, site);
        return { tagName, attribs: { loading: 'lazy', decoding: 'async', ...a, src, alt } };
      },
    },
    exclusiveFilter: (f) => f.tag === 'img' && !f.attribs.src,
  }).trim();
}

const ENTIDADES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
export const textoDe = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTIDADES[e]!).replace(/\s+/g, ' ').trim();
const ancora = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

/** Dá âncora aos H2 (já limpos) e devolve o índice. */
export function comIndice(html: string): { html: string; titulos: { id: string; texto: string }[] } {
  const titulos: { id: string; texto: string }[] = [];
  const saida = html.replace(/<h2((?:\s[^>]*)?)>([\s\S]*?)<\/h2>/g, (tudo, atributos: string, dentro: string) => {
    const texto = textoDe(dentro);
    if (!texto) return tudo;
    const proprio = /\sid="([^"]+)"/.exec(atributos)?.[1];
    let id = proprio ?? (ancora(texto) || 'parte');
    if (!proprio) for (let n = 2, base = id; titulos.some((t) => t.id === id); n += 1) id = `${base}-${n}`;
    titulos.push({ id, texto });
    return proprio ? tudo : `<h2 id="${id}"${atributos}>${dentro}</h2>`;
  });
  return { html: saida, titulos };
}

/** Marca do corpo em uso, para conferir no HTML público que a versão nova está no ar. */
export const marcaDoCorpo = (html: string): string => createHash('sha256').update(html).digest('hex').slice(0, 16);

export interface PaginaLida {
  title: string | null;
  h1: string[];
  meta_description: string | null;
  canonical: string | null;
  noindex: boolean;
  images: { src: string; alt: string | null }[];
  json_ld: unknown[];
  corpos: string[];
}

const espacos = (s: string) => s.replace(/\s+/g, ' ').trim();

/** O que um robô lê no código-fonte da página. */
export function lerPagina(html: string): PaginaLida {
  const p: PaginaLida = { title: null, h1: [], meta_description: null, canonical: null, noindex: false, images: [], json_ld: [], corpos: [] };
  let svg = 0;
  let captura: { tag: string; texto: string } | null = null;
  const parser = new Parser({
    onopentag(tag, a) {
      if (tag === 'svg') svg += 1;
      else if (tag === 'meta' && a.name === 'description') p.meta_description ??= espacos(a.content ?? '');
      else if (tag === 'meta' && a.name === 'robots' && /noindex/i.test(a.content ?? '')) p.noindex = true;
      else if (tag === 'link' && a.rel === 'canonical') p.canonical ??= a.href ?? null;
      else if (tag === 'img') p.images.push({ src: a.src ?? '', alt: a.alt ?? null });
      if (a['data-corpo']) p.corpos.push(a['data-corpo']);
      if ((tag === 'title' && !svg) || tag === 'h1' || (tag === 'script' && a.type === 'application/ld+json')) captura = { tag, texto: '' };
    },
    ontext(t) { if (captura) captura.texto += t; },
    onclosetag(tag) {
      if (tag === 'svg') svg -= 1;
      if (captura?.tag !== tag) return;
      const { texto } = captura;
      captura = null;
      if (tag === 'title') p.title ??= espacos(texto);
      else if (tag === 'h1') p.h1.push(espacos(texto));
      else try { p.json_ld.push(JSON.parse(texto)); } catch { /* bloco inválido não conta */ }
    },
  }, { decodeEntities: true });
  parser.write(html);
  parser.end();
  return p;
}
