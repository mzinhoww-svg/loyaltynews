import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { requireModule } from '../../../_lib/guard';
import { Flash } from '../../../_components/Flash';
import { SemBanco } from '../../../_components/SemBanco';
import { Recarregar } from '../../../_components/Recarregar';
import { FotoExecutivo, rotuloSegmento } from '../_foto';
import { revisarSinalAction } from '../actions';

export const metadata: Metadata = { title: 'Executivo' };
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mes = (ym: string | null) => {
  if (!ym) return '?';
  const [y, m] = ym.split('-');
  return `${MESES[Number(m) - 1] ?? ''}/${y}`;
};
const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');

export default async function ExecutivoCardPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('executivos')!);
  const { id } = await params;
  const b = await searchParams;
  if (!UUID.test(id)) notFound();
  const r = await api.intelligence.cardExecutivo(id);
  if (naoConfigurado(r)) return <SemBanco modulo="Os cards de executivos" />;
  if (ehErro(r)) {
    if (r.status === 404) notFound();
    return (
      <div className="st-alert err" role="alert">
        {mensagemErro(r)}
        <Recarregar />
      </div>
    );
  }
  const { card, summary, signals, news } = r.body;
  const podeRevisar = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  const pendentes = signals.filter((s) => s.status === 'pendente');
  const revisados = signals.filter((s) => s.status !== 'pendente');

  return (
    <div className="ln-exec">
      <p><Link href="/studio/executivos">← Executivos</Link></p>
      <Flash tipo={b.tipo} aviso={b.aviso} />
      <div className="lx-perfil">
        <aside className="lx-painel lx-card" aria-label="Resumo">
          <FotoExecutivo nome={card.name} foto={card.photo} grande />
          <h1 style={{ fontSize: 24 }}>{card.name}</h1>
          {card.title ? <span className="lx-cargo">{card.title}</span> : null}
          {card.organization ? <span className="lx-empresa">{card.organization}</span> : null}
          <span className="lx-selos">
            <span className="lx-selo">{rotuloSegmento(card.segment)}</span>
            {card.certainty === 'inferred' ? <span className="lx-selo">cargo a confirmar</span> : null}
          </span>
          {summary ? <p className="lx-resumo">{summary}</p> : null}
          <div className="lx-acoes">
            {card.profileUrl ? <a className="lx-botao lx-botao--leve" href={card.profileUrl} target="_blank" rel="noopener noreferrer">Perfil no LinkedIn</a> : null}
            <Link className="lx-botao lx-botao--leve" href={`/studio/entidades/pessoa/${card.id}`}>Cargos e evidências</Link>
          </div>
          {card.collectedAt ? <p className="lx-nota">Dados do perfil coletados em {data(card.collectedAt)}.</p> : null}
        </aside>
        <div>
          <section className="lx-painel" aria-labelledby="sinais">
            <h2 id="sinais">Sinais de troca de empresa</h2>
            {pendentes.length === 0 ? (
              <p className="lx-nota">Nenhum sinal pendente. O motor procura notícias de mudança deste executivo uma vez por mês.</p>
            ) : (
              <ul className="lx-lista">
                {pendentes.map((s) => (
                  <li key={s.id}>
                    <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer"><strong>{s.sourceTitle}</strong></a>
                    {s.excerpt ? <p className="lx-nota">{s.excerpt}</p> : null}
                    <span className="lx-periodo">Detectado em {data(s.detectedAt)}</span>
                    {podeRevisar ? (
                      <form action={revisarSinalAction} className="lx-acoes">
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="pessoa" value={card.id} />
                        <button className="lx-botao" name="status" value="confirmado" type="submit">Confirmar mudança</button>
                        <button className="lx-botao lx-botao--leve" name="status" value="descartado" type="submit">Descartar</button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {revisados.length > 0 ? <p className="lx-nota">{revisados.length} sinal(is) já revisado(s).</p> : null}
          </section>
          <section className="lx-painel" aria-labelledby="trajetoria">
            <h2 id="trajetoria">Trajetória profissional</h2>
            {card.career.length === 0 ? (
              <p className="lx-nota">Sem trajetória registrada para este executivo.</p>
            ) : (
              <ol className="lx-linha-tempo">
                {card.career.map((c, i) => (
                  <li key={`${c.org}-${c.from}-${i}`} data-atual={c.to === null}>
                    <strong>{c.title}</strong> · <span className="lx-empresa">{c.org}</span>
                    <div className="lx-periodo">{mes(c.from)} – {c.to ? mes(c.to) : 'atual'}</div>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section className="lx-painel" aria-labelledby="noticias">
            <h2 id="noticias">Notícias no Loyalty News</h2>
            {news.length === 0 ? (
              <p className="lx-nota">Nenhuma matéria publicada cita este executivo ou a empresa ainda.</p>
            ) : (
              <ul className="lx-lista">
                {news.map((n) => (
                  <li key={n.slug}>
                    <a href={`/noticia/${encodeURIComponent(n.slug)}`} target="_blank" rel="noopener noreferrer">{n.title}</a>
                    <div className="lx-periodo">{data(n.publishedAt)} · {n.match === 'pessoa' ? 'cita o executivo' : `cita ${card.organization ?? 'a empresa'}`}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
