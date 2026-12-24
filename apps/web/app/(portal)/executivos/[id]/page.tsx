import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatDate } from '../../_lib/format';
import { Breadcrumb, SeloLogo, linkFiltro } from '@ln/ui';
import { descricaoSeo, primeiroQueCabe } from '../../_lib/corte-texto';
import { tituloSeo } from '../../_lib/seo-textos';
import { lerExecutivo, lerExecutivos, mesTxt } from '../../_lib/executivos';
import { logoEmpresa } from '../../_lib/executivos-marcas';
import { ROBOTS_LISTA_VAZIA } from '../../_lib/lista-vazia';
import { comparar, seguintesNoAnel } from '../../_lib/anel';
import { executivoIndexavel, executivoNoSitemap } from '@/lib/executivos-indice';
import { Foto } from '../_foto';

// Sempre dinâmica (DP-38): remoção pedida pelo titular vale na próxima visita.
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const x = await lerExecutivo((await params).id);
  if (!x) return { title: 'Página não encontrada' };
  const quem = [x.cargo, x.empresa].filter(Boolean).join(' · ');
  return {
    title: tituloSeo(primeiroQueCabe([quem, x.empresa, x.cargo].filter(Boolean).map((q) => `${x.nome} — ${q}`).concat(x.nome))),
    description: descricaoSeo(x.resumo ?? '', `Trajetória profissional de ${x.nome} e notícias da Loyalty News que o citam.`),
    alternates: { canonical: `/executivos/${x.id}` },
    // perfil incompleto fica aberto ao leitor, fora do índice (mesma regra do sitemap)
    ...(executivoIndexavel(x) ? {} : { robots: { ...ROBOTS_LISTA_VAZIA } }),
  };
}

/** "fev/2014 a abr/2021"; cargo em curso vira "Desde abr/2021"; sem início informado, só o fim. */
function periodo(de: string | null, ate: string | null): string | null {
  if (de && ate) return de === ate ? mesTxt(de) : `${mesTxt(de)} a ${mesTxt(ate)}`;
  return de ? `Desde ${mesTxt(de)}` : ate ? `Até ${mesTxt(ate)}` : null;
}

function Noticia({ href, externa, titulo, fonte, data }: { href: string; externa?: boolean; titulo: string; fonte?: string; data: string | null }) {
  return (
    <li>
      {externa
        ? <a href={href} target="_blank" rel="noopener noreferrer nofollow">{titulo}<span className="ln-sr-only"> (abre em nova aba)</span></a>
        : <Link href={href}>{titulo}</Link>}
      <small>{fonte ? <span>{fonte}</span> : null}{data ? <time dateTime={data}>{formatDate(data)}</time> : null}</small>
    </li>
  );
}

export default async function ExecutivoPage({ params }: Props) {
  const x = await lerExecutivo((await params).id);
  if (!x) notFound();
  const citaPessoa = x.noticias.filter((n) => n.cita === 'pessoa');
  const citaEmpresa = x.noticias.filter((n) => n.cita === 'empresa');
  const imprensa = x.imprensa ?? [];
  const base = await lerExecutivos();
  const ordem = (a: { slug: string }, b: { slug: string }) => comparar(a.slug, b.slug);
  const perfis = base && base !== 'erro' ? base.items.filter((p) => executivoNoSitemap(p)).map((p) => ({ ...p, slug: p.id })).sort(ordem) : [];
  const outros = seguintesNoAnel(perfis, { ...x, slug: x.id }, ordem, 6);
  return (
    <div data-estilo="ln" className="lnk-tela pes">
      <header className="pt-pagehead ex-topo">
        <Breadcrumb linkAs={Link} items={[{ label: 'Início', href: '/' }, { label: 'Executivos', href: '/executivos' }, { label: x.nome }]} />
        <div className="ex-topo__linha">
          <Foto nome={x.nome} foto={x.foto} grande />
          <div className="ex-topo__quem">
            <h1>{x.nome}</h1>
            {x.cargo ? <p className="ex-topo__cargo">{x.cargo}{x.aConfirmar ? <span className="pes-selo">cargo a confirmar</span> : null}</p> : null}
            <p className="ex-topo__meta">
              {x.segmento ? <span>{x.segmento}</span> : null}
              {x.coletadoEm ? <span>Dados de {mesTxt(x.coletadoEm)}</span> : null}
              {x.perfil ? <a href={x.perfil} target="_blank" rel="noopener noreferrer nofollow">Perfil público no LinkedIn</a> : null}
            </p>
          </div>
          {x.empresa ? (
            <Link className="ex-topo__empresa" {...linkFiltro(`/executivos?empresa=${encodeURIComponent(x.empresa)}`)}>
              <SeloLogo nome={x.empresa} src={logoEmpresa(x.empresa)} />
              <span><strong>{x.empresa}</strong><small>Ver a equipe</small></span>
            </Link>
          ) : null}
        </div>
        {x.resumo ? <p className="ex-topo__resumo">{x.resumo}</p> : null}
      </header>
      <div className="ex-perfil">
        <section className="ex-perfil__citado" data-testid="executivo-citacoes">
          <h2>Citado nas notícias</h2>
          {citaPessoa.length || imprensa.length ? (
            <ul className="pes-noticias">
              {citaPessoa.map((n) => <Noticia key={n.slug} href={`/noticia/${n.slug}`} titulo={n.titulo} fonte="Loyalty News" data={n.publicadaEm} />)}
              {imprensa.map((n) => <Noticia key={n.url} href={n.url} externa titulo={n.titulo} fonte={n.fonte} data={n.data} />)}
            </ul>
          ) : <p className="pes-nada">Ainda não encontramos notícias que citem {x.nome.split(' ')[0]} pelo nome.</p>}
        </section>
        <section className="ex-perfil__trajetoria">
          <h2>Trajetória profissional</h2>
          {x.trajetoria.length ? (
            <ol className="ex-tempo">
              {x.trajetoria.map((t, i) => (
                <li key={`${t.org}-${t.from ?? i}`}>
                  <SeloLogo nome={t.org} src={logoEmpresa(t.org)} />
                  <div>
                    <strong>{t.title}</strong>
                    <span>{t.org}</span>
                    {periodo(t.from, t.to) ? <small>{periodo(t.from, t.to)}</small> : null}
                  </div>
                </li>
              ))}
            </ol>
          ) : <p className="pes-nada">Trajetória ainda não disponível para este perfil.</p>}
        </section>
        {citaEmpresa.length ? (
          <section className="ex-perfil__empresa" data-testid="executivo-noticias-empresa">
            <h2>Notícias {x.empresa ? `da ${x.empresa}` : 'da empresa'} na Loyalty News</h2>
            <ul className="pes-noticias">
              {citaEmpresa.slice(0, 4).map((n) => <Noticia key={n.slug} href={`/noticia/${n.slug}`} titulo={n.titulo} data={n.publicadaEm} />)}
            </ul>
          </section>
        ) : null}
      </div>
      {outros.length ? (
        <section className="ex-outros" aria-labelledby="ex-mais">
          <h2 id="ex-mais">Outros executivos do setor</h2>
          <ul className="ex-pessoas">
            {outros.map((p) => (
              <li key={p.id}>
                <Link className="ex-pessoa" href={`/executivos/${p.id}`} prefetch={false}>
                  <Foto nome={p.nome} foto={p.foto} />
                  <span><strong>{p.nome}</strong><span>{p.cargo}</span><small>{p.empresa}</small></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <p className="pes-nota">
        Dados profissionais de perfil público, sem contato pessoal. Para corrigir ou remover, use <Link href="/correcoes">correções</Link>.
      </p>
    </div>
  );
}
