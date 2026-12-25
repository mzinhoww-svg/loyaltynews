import { EstadoErro, EstadoVazio, Indicador, LinhaDeIndicadores } from '@ln/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { listarArtigos } from '@/lib/blog/leitura';
import { PaginaLd } from '../_components/PaginaLd';
import { Abertura, TopoSecao } from '../_components/secao/Secao';
import { formatDate } from '../_lib/format';
import { robotsDaLista } from '../_lib/lista-vazia';
import { ogImagensDaPagina } from '../_lib/seo-source';
import { tituloSeo } from '../_lib/seo-textos';

export const dynamic = 'force-dynamic';
const TITULO = 'Blog de pontos, milhas e fidelidade';
const LEAD = 'Artigos sobre pontos, milhas, cartões e programas de fidelidade, dos mais novos aos mais antigos.';

const curta = (d: Date) => formatDate(d.toISOString(), { day: '2-digit', month: 'short' });

export async function generateMetadata(): Promise<Metadata> {
  const artigos = await listarArtigos();
  return {
    title: tituloSeo(TITULO), description: LEAD, alternates: { canonical: '/blog' }, ...robotsDaLista(artigos?.length),
    openGraph: { title: TITULO, description: LEAD, url: '/blog', images: await ogImagensDaPagina() },
  };
}

export default async function BlogPage() {
  const artigos = await listarArtigos();
  return (
    <>
      <PaginaLd tipo="CollectionPage" nome="Blog" path="/blog" descricao={LEAD} trilha={[{ label: 'Blog' }]} itens={(artigos ?? []).map((a) => ({ nome: a.title, path: `/blog/${a.slug}` }))} />
      <div className="lnk-tela ct-tela">
        <TopoSecao titulo="Blog" lead={LEAD} trilha={[{ label: 'Blog' }]} />
        {artigos === null ? <EstadoErro href="/blog">Não foi possível carregar os artigos agora.</EstadoErro> : null}
        {artigos?.length === 0 ? <EstadoVazio icone="newspaper" titulo="Nenhum artigo publicado ainda">Os artigos aparecem aqui assim que forem publicados.</EstadoVazio> : null}
        {artigos?.length ? (
          <>
            <Abertura resposta={{ rotulo: 'Artigos no ar', numero: String(artigos.length), titulo: 'Pontos, milhas e programas de fidelidade', apoio: 'Do mais novo ao mais antigo.' }}>
              <LinhaDeIndicadores rotulo="Números do blog"><Indicador rotulo="Último artigo" valor={curta(artigos[0]!.publishedAt)} /></LinhaDeIndicadores>
            </Abertura>
            <div className="ct-grupos ct-grupos--aberta">
              <ul className="ct-linhas">
                {artigos.map((a) => (
                  <li key={a.slug}>
                    <div><h2><Link href={`/blog/${a.slug}`}>{a.title}</Link></h2><p>{a.metaDescription}</p></div>
                    <p className="ct-linhas__lado"><time dateTime={a.publishedAt.toISOString()}>{curta(a.publishedAt)}</time></p>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}
