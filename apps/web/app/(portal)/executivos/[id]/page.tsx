import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHead } from '../../_components/ui';
import { formatDate } from '../../_lib/format';
import { SeloLogo } from '@ln/ui';
import { descricaoSeo, primeiroQueCabe } from '../../_lib/corte-texto';
import { tituloSeo } from '../../_lib/seo-textos';
import { lerExecutivo, mesTxt } from '../../_lib/executivos';
import { logoEmpresa } from '../../_lib/executivos-marcas';
import { ROBOTS_LISTA_VAZIA } from '../../_lib/lista-vazia';
import { executivoIndexavel } from '@/lib/executivos-indice';
import { Foto } from '../_foto';
import s from '../executivos.module.css';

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

export default async function ExecutivoPage({ params }: Props) {
  const x = await lerExecutivo((await params).id);
  if (!x) notFound();
  const citaPessoa = x.noticias.filter((n) => n.cita === 'pessoa');
  const citaEmpresa = x.noticias.filter((n) => n.cita === 'empresa');
  const imprensa = x.imprensa ?? [];
  return (
    <div className={s.raiz}>
      <PageHead title={x.nome} crumbs={[{ label: 'Executivos', href: '/executivos' }, { label: x.nome }]} />
      <div className={s.perfil}>
        <aside className={`${s.painel} ${s.lado}`}>
          <Foto nome={x.nome} foto={x.foto} grande logo={logoEmpresa(x.empresa)} empresa={x.empresa} />
          {x.cargo ? <strong className={s.cargo}>{x.cargo}</strong> : null}
          {x.empresa ? (
            <Link className={s.empresaPerfil} href={`/executivos?empresa=${encodeURIComponent(x.empresa)}`}>
              <SeloLogo nome={x.empresa} src={logoEmpresa(x.empresa)} />
              {x.empresa}
            </Link>
          ) : null}
          {x.segmento ? <span className={s.sub}>{x.segmento}</span> : null}
          {x.aConfirmar ? <span className={s.selo}>cargo a confirmar</span> : null}
          {x.perfil ? <a className={s.link} href={x.perfil} target="_blank" rel="noopener noreferrer nofollow">Perfil público no LinkedIn</a> : null}
          {x.coletadoEm ? <span className={s.sub}>Dados de {mesTxt(x.coletadoEm)}</span> : null}
        </aside>
        <div>
          {x.resumo ? (
            <section className={s.painel}>
              <h2>Resumo</h2>
              <p style={{ margin: 0 }}>{x.resumo}</p>
            </section>
          ) : null}
          <section className={s.painel} data-testid="executivo-citacoes">
            <h2>Citado nas notícias</h2>
            {citaPessoa.length || imprensa.length ? (
              <ul className={s.noticias}>
                {citaPessoa.map((n) => (
                  <li key={n.slug}>
                    <Link href={`/noticia/${n.slug}`}>{n.titulo}</Link>
                    <small className={s.fonteLinha}>
                      <span className={s.fonteLn}>Loyalty News</span>
                      {n.publicadaEm ? <> · <time dateTime={n.publicadaEm}>{formatDate(n.publicadaEm)}</time></> : null}
                    </small>
                  </li>
                ))}
                {imprensa.map((n) => (
                  <li key={n.url}>
                    <a href={n.url} target="_blank" rel="noopener noreferrer nofollow">
                      {n.titulo}
                      <span className={s.externo} aria-hidden="true"> ↗</span>
                      <span className="ln-sr-only"> (abre em nova aba)</span>
                    </a>
                    <small className={s.fonteLinha}>
                      {n.fonte}
                      {n.data ? <> · <time dateTime={n.data}>{formatDate(n.data)}</time></> : null}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={s.nota}>Ainda não encontramos notícias que citem {x.nome.split(' ')[0]} pelo nome.</p>
            )}
          </section>
          <section className={s.painel}>
            <h2>Trajetória profissional</h2>
            {x.trajetoria.length ? (
              <ol className={s.tempo}>
                {x.trajetoria.map((t, i) => (
                  <li key={`${t.org}-${t.from ?? i}`}>
                    <SeloLogo nome={t.org} src={logoEmpresa(t.org)} />
                    <div>
                      <strong>{t.title}</strong>
                      <span>{t.org}</span>
                      <small>{mesTxt(t.from)} – {mesTxt(t.to, true)}</small>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={s.nota}>Trajetória ainda não disponível para este perfil.</p>
            )}
          </section>
          {citaEmpresa.length ? (
            <section className={s.painel} data-testid="executivo-noticias-empresa">
              <h2>Notícias {x.empresa ? `da ${x.empresa}` : 'da empresa'} na Loyalty News</h2>
              <ul className={s.noticias}>
                {citaEmpresa.slice(0, 4).map((n) => (
                  <li key={n.slug}>
                    <Link href={`/noticia/${n.slug}`}>{n.titulo}</Link>
                    {n.publicadaEm ? <small className={s.fonteLinha}><time dateTime={n.publicadaEm}>{formatDate(n.publicadaEm)}</time></small> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <p className={s.nota} style={{ marginTop: 16 }}>
            Dados profissionais de perfil público, sem contato pessoal. Para corrigir ou remover, use <Link href="/correcoes" className={s.link}>correções</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
