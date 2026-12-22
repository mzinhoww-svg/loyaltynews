import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { dataHora } from '@/lib/studio/radar-view';
import { programName } from '@ln/intelligence';
import { requireModule } from '../../../../_lib/guard';
import { Flash } from '../../../../_components/Flash';
import { SemBanco } from '../../../../_components/SemBanco';
import { QuadroRolavel } from '../../../../_components/QuadroRolavel';
import { Recarregar } from '../../../../_components/Recarregar';
import { FormCliente } from '../_form';
import { AcessoCliente } from '../_acesso';

export const metadata: Metadata = { title: 'Briefing do cliente' };
export const dynamic = 'force-dynamic';

const b = (v: number | null) => (v === null ? 'n/c' : `${String(v).replace('.', ',')}%`);
const dia = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export default async function ClientePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('radar')!);
  const { id } = await params;
  const s = await searchParams;
  const podeEditar = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  const r = await api.radar.cliente(id);
  if (!naoConfigurado(r) && ehErro(r) && r.status === 404) notFound();
  if (naoConfigurado(r)) return <SemBanco modulo="O briefing do cliente" />;
  if (ehErro(r)) return <div className="st-alert err" role="alert">{mensagemErro(r)}<Recarregar /></div>;
  const { cliente: c, briefing: br, briefingEm, paineis, acesso, assinantesLigado } = r.body.data;
  return (
    <>
      <h1>{c.nome}</h1>
      <p><Link href="/studio/radar/clientes">Todos os clientes</Link>. Programas: {c.programas.map(programName).join(', ')}. Concorrentes: {c.concorrentes.map(programName).join(', ')}.{c.ativo ? '' : ' Pausado.'}</p>
      <Flash tipo={s.tipo} aviso={s.aviso} />
      <section className="st-card" aria-label="Briefing da semana">
        <h2>Briefing da semana {br?.week ?? ''}</h2>
        {!br ? <p>O briefing sai na próxima rodada do motor.</p> : (
          <>
            <p className="st-muted">Calculado em {dataHora(briefingEm!)}. Envio desligado.</p>
            <p><strong>{br.headline}</strong></p>
            <h3>Concorrentes</h3>
            {br.competitors.length ? <ul>{br.competitors.map((x) => <li key={x.url + x.firstSeenAt} className={x.attention ? 'st-alert' : undefined}>{x.label}: {b(x.bonusPct)}{x.score !== null ? `, nota ${x.score}` : ''}, {dia(x.firstSeenAt)} (<a href={x.url} target="_blank" rel="noopener noreferrer">fonte</a>)</li>)}</ul> : <p>Nada novo.</p>}
            <h3>Campanhas envolvendo {c.nome}</h3>
            {br.own.length ? <ul>{br.own.map((x) => <li key={x.url + x.firstSeenAt}>{x.label}: {b(x.bonusPct)}{x.score !== null ? `, nota ${x.score}` : ''}, {dia(x.firstSeenAt)}</li>)}</ul> : <p>Nenhuma nesta semana.</p>}
            {br.watch.length ? (<><h3>Fique de olho (próximos 30 dias)</h3><ul>{br.watch.map((w) => <li key={w.label}>{w.label}: chance {w.band === 'alta' ? 'alta' : 'média'}, bônus típico {b(w.typicalBonus)}</li>)}</ul></>) : null}
            {br.rules.length ? (<><h3>Mudanças de regra</h3><ul>{br.rules.map((x) => <li key={x.url + x.detectedAt}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.sourceId}</a>: {x.added} frase(s) nova(s), {x.removed} retirada(s){x.topics.length ? ` (${x.topics.join(', ')})` : ''}</li>)}</ul></>) : null}
            {br.regulatory?.length ? (<><h3>Regulação (todas as contas)</h3><ul>{br.regulatory.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a>{x.bill ? ` (${x.bill})` : ''}</li>)}</ul></>) : null}
            {br.milheiro.length ? (<><h3>Milheiro citado (mediana de 30 dias)</h3><ul>{br.milheiro.map((m) => <li key={m.program}>{m.name}: R$ {m.median30d?.toFixed(2).replace('.', ',')} ({m.quotes} citação(ões))</li>)}</ul></>) : null}
          </>
        )}
      </section>
      {paineis.map((p) => (
        <section key={p.quarter} className="st-card" aria-label={`Painel ${p.quarter}`}>
          <h2>Painel trimestral {p.quarter}</h2>
          <QuadroRolavel rotulo={`Painel ${p.quarter}`}>
            <table className="st-table">
              <thead><tr><th>Programa</th><th>Campanhas</th><th>Bônus médio</th><th>Maior bônus</th><th>Nota média</th><th>Ofertas fortes</th><th>Participação nas notas</th></tr></thead>
              <tbody>
                {p.programs.map((x) => (
                  <tr key={x.program}><td>{x.name}{x.own ? ' (cliente)' : ''}</td><td>{x.campaigns}</td><td>{b(x.meanBonus)}</td><td>{b(x.maxBonus)}</td><td>{x.meanScore ?? '—'}</td><td>{x.strongOffers}</td>
                    <td>{Math.round((p.shareOfVoice.find((s) => s.program === x.program)?.share ?? 0) * 100)}%</td></tr>
                ))}
              </tbody>
            </table>
          </QuadroRolavel>
        </section>
      ))}
      {podeEditar ? <AcessoCliente id={c.id} nome={c.nome} inicial={acesso} ligado={assinantesLigado} ativo={c.ativo} /> : null}
      {podeEditar ? <FormCliente c={c} /> : null}
    </>
  );
}
