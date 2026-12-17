import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHead } from '../../_components/ui';
import { formatDate } from '../../_lib/format';
import { SeloLogo } from '@ln/ui';
import { lerExecutivo, mesTxt } from '../../_lib/executivos';
import { logoEmpresa } from '../../_lib/executivos-marcas';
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
    title: `${x.nome}${quem ? ` — ${quem}` : ''}`,
    description: x.resumo ?? `Trajetória profissional de ${x.nome} e notícias da Loyalty News que o citam.`,
    alternates: { canonical: `/executivos/${x.id}` },
  };
}

export default async function ExecutivoPage({ params }: Props) {
  const x = await lerExecutivo((await params).id);
  if (!x) notFound();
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
          <section className={s.painel}>
            <h2>Notícias relacionadas</h2>
            {x.noticias.length ? (
              <ul className={s.noticias}>
                {x.noticias.map((n) => (
                  <li key={n.slug}>
                    <Link href={`/noticia/${n.slug}`}>{n.titulo}</Link>
                    <br />
                    <small className={s.nota}>
                      {n.publicadaEm ? <time dateTime={n.publicadaEm}>{formatDate(n.publicadaEm)}</time> : null}
                      {n.cita === 'empresa' ? ' · cita a empresa' : ''}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={s.nota}>Nenhuma matéria da Loyalty News cita este executivo ainda.</p>
            )}
          </section>
          <p className={s.nota} style={{ marginTop: 16 }}>
            Dados profissionais de perfil público, sem contato pessoal. Para corrigir ou remover, use <Link href="/correcoes" className={s.link}>correções</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
