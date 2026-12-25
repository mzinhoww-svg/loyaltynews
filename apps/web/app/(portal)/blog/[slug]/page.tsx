import { Breadcrumb } from '@ln/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lerVista } from '@/lib/blog/vista';
import { Compartilhar } from '../../_components/Compartilhar';
import { DadosEstruturados } from '../../_components/PaginaLd';
import { trilhaLd } from '../../_lib/seo';
import { ogImagensDaPagina } from '../../_lib/seo-source';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await lerVista((await params).slug);
  if (!v) return { title: 'Página não encontrada', robots: { index: false } };
  const images = v.foto ? [{ url: v.foto.src, alt: v.foto.alt }] : await ogImagensDaPagina();
  return {
    // título exato, sem o nome do site: é o que a auditoria escreve e confere
    title: { absolute: v.titleTag },
    description: v.descricao,
    alternates: { canonical: v.url },
    openGraph: { type: 'article', title: v.titleTag, description: v.descricao, url: v.url, publishedTime: v.publicado.iso, modifiedTime: v.modificado, locale: v.idioma.replace('-', '_'), images },
    twitter: { card: 'summary_large_image', title: v.titleTag, description: v.descricao, images: images.map((i) => i.url) },
  };
}

export default async function ArtigoPage({ params }: Props) {
  const v = await lerVista((await params).slug);
  if (!v) notFound();
  return (
    <>
      {/* o BlogPosting sai no <head>, pelo layout raiz */}
      {v.jsonLdProprio ? null : <DadosEstruturados ld={[trilhaLd([{ label: 'Blog', href: '/blog' }, { label: v.titulo }])]} />}
      <div className="ct-pagina">
        <article className="pt-article" lang={v.idioma}>
          <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: 'Blog', href: '/blog' }, { label: v.titulo }]} />
          <h1>{v.h1}</h1>
          <div className="pt-byline">
            <span>{v.assina}</span>
            <span>{v.rotulos.publicado} <time dateTime={v.publicado.iso}>{v.publicado.texto}</time></span>
            {v.atualizado ? <span>{v.rotulos.atualizado} <time dateTime={v.atualizado.iso}>{v.atualizado.texto}</time></span> : null}
          </div>
          <Compartilhar url={v.url} titulo={v.titulo} />
          {v.foto ? <figure className="pt-figure"><img src={v.foto.src} alt={v.foto.alt} fetchPriority="high" /></figure> : null}
          <div className="pt-body ct-corpo bl-corpo" data-corpo={v.marca} dangerouslySetInnerHTML={{ __html: v.html }} />
        </article>
        {v.titulos.length > 1 ? (
          <nav className="ct-indice" aria-labelledby="ct-indice-t">
            <h2 id="ct-indice-t">Neste artigo</h2>
            <ol>{v.titulos.map((t) => <li key={t.id}><a href={`#${t.id}`}>{t.texto}</a></li>)}</ol>
          </nav>
        ) : null}
      </div>
    </>
  );
}
