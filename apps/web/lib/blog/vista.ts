// O artigo como a página mostra: os valores recebidos com as correções de auditoria por cima. Página, cabeçalho e metadados usam a mesma leitura.
import { cache } from 'react';
import { SITE_URL } from '@/app/(portal)/_lib/site';
import { comIndice, limparHtml, marcaDoCorpo, textoDe } from './html';
import { lerArtigo, type Artigo } from './leitura';
import { corrigirImagem, type Correcoes } from './tipos';

const ROTULOS: Readonly<Record<string, { publicado: string; atualizado: string }>> = {
  pt: { publicado: 'Publicado em', atualizado: 'Atualizado em' },
  en: { publicado: 'Published on', atualizado: 'Updated on' },
  es: { publicado: 'Publicado el', atualizado: 'Actualizado el' },
};

const DESCRICAO_MAX = 155;
const encurtar = (t: string) => (t.length <= DESCRICAO_MAX ? t : `${t.slice(0, DESCRICAO_MAX).replace(/\s+\S*$/, '')}…`);

/** As datas dos dados estruturados são sempre as da página, também num bloco enviado pela auditoria. */
function comDatas(ld: object, publicado: string, atualizado: string): object {
  const no = (v: unknown): unknown => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return v;
    const o = v as Record<string, unknown>;
    const artigo = [o['@type']].flat().some((t) => typeof t === 'string' && /(Article|Posting)$/.test(t));
    return { ...o, ...(artigo ? { datePublished: publicado, dateModified: atualizado } : {}), ...(Array.isArray(o['@graph']) ? { '@graph': o['@graph'].map(no) } : {}) };
  };
  return Array.isArray(ld) ? ld.map(no) : (no(ld) as object);
}

export function verArtigo(a: Artigo) {
  const c = a.correcoes as Correcoes;
  const url = `${SITE_URL}/blog/${a.slug}`;
  const { html, titulos } = comIndice(limparHtml(c.content ?? a.contentHtml, { regras: c.images, site: SITE_URL }));
  const foto = a.featuredImageUrl ? corrigirImagem({ src: a.featuredImageUrl, alt: a.featuredImageAlt ?? a.title }, c.images, SITE_URL, true) : null;
  const descricao = c.meta_description ?? (a.metaDescription || encurtar(textoDe(html)));
  const publicado = a.publishedAt.toISOString();
  const atualizado = a.updatedAt.toISOString();
  const organizacao = { '@type': 'Organization', name: a.businessName };
  const padrao = {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.title, description: descricao,
    ...(foto ? { image: [new URL(foto.src, SITE_URL).href] } : {}),
    datePublished: publicado, dateModified: atualizado, inLanguage: a.language,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url }, author: organizacao, publisher: organizacao,
  };
  const dia = new Intl.DateTimeFormat(a.language, { dateStyle: 'long', timeZone: 'America/Sao_Paulo' });
  return {
    url, html, titulos, foto, descricao, marca: marcaDoCorpo(html),
    slug: a.slug, titulo: a.title, titleTag: c.title ?? a.title, h1: c.h1 ?? a.title, idioma: a.language, assina: a.businessName,
    rotulos: ROTULOS[a.language.slice(0, 2).toLowerCase()] ?? ROTULOS.en!,
    publicado: { iso: publicado, texto: dia.format(a.publishedAt) },
    /** Só quando houve mudança depois de publicar. */
    atualizado: a.updatedAt > a.publishedAt ? { iso: atualizado, texto: dia.format(a.updatedAt) } : null,
    modificado: atualizado,
    /** null = a auditoria pediu para tirar. */
    jsonLd: c.json_ld === undefined ? padrao : c.json_ld && comDatas(c.json_ld, publicado, atualizado),
    /** Bloco enviado pela auditoria vale sozinho: a página não acrescenta a trilha. */
    jsonLdProprio: c.json_ld !== undefined,
  };
}

/** Uma leitura por pedido: layout, metadados e página usam a mesma. */
export const lerVista = cache(async (slug: string) => {
  const a = await lerArtigo(slug);
  return a && verArtigo(a);
});
