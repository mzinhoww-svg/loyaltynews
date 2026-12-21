// Analytics do Studio: audiência do portal pela medição própria (@ln/analytics, flag analytics). Contagem agregada, sem cookie e sem
// dado pessoal, de TODOS os leitores com JavaScript (o GA4 só vê quem aceita cookies). Nunca mostra zero falso: sem dado = indisponível.
import type { Metadata } from 'next';
import { EmptyState } from '@ln/ui';
import { buildReport, dayOf, emptyReport, type AnalyticsReport, type Cell } from '@ln/analytics';
import { findModule } from '@/lib/studio/modules';
import { flagAtiva } from '@/lib/studio/flags';
import { getDeps } from '@/app/api/_lib/deps';
import { PgAggregateStore } from '@/app/api/_lib/analytics';
import { requireModule } from '../../_lib/guard';
import { QuadroRolavel } from '../../_components/QuadroRolavel';
import { Recarregar } from '../../_components/Recarregar';
import { lerGa4 } from './ga4';
import type { PortalMetric } from '@ln/commercial';

export const metadata: Metadata = { title: 'Analytics' };
export const dynamic = 'force-dynamic';

const PERIODOS = [7, 30, 90] as const;
const ORIGEM: Record<string, string> = { direto: 'Direto (sem origem)', busca: 'Busca (Google, Bing…)', social: 'Redes sociais', interno: 'Dentro do portal', outro: 'Outros sites' };
const DISPOSITIVO: Record<string, string> = { mobile: 'Celular', tablet: 'Tablet', desktop: 'Computador', desconhecido: 'Não identificado' };
const n = (v: number) => v.toLocaleString('pt-BR');
const diaBr = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

function menosDias(dia: string, dias: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

/** Todos os dias do período (dia sem dado ou abaixo de K aparece como barra vazia, sem número inventado). */
function serie(from: string, to: string, porDia: Cell<string>[]): Array<{ dia: string; views: number | null }> {
  const mapa = new Map(porDia.map((c) => [c.key, c.views]));
  const out: Array<{ dia: string; views: number | null }> = [];
  for (let d = from; d <= to; d = menosDias(d, -1)) out.push({ dia: d, views: mapa.get(d) ?? null });
  return out;
}

function GraficoDiario({ dias }: { dias: Array<{ dia: string; views: number | null }> }) {
  const W = 640; const H = 180; const base = H - 24; const topo = 12;
  const max = Math.max(1, ...dias.map((d) => d.views ?? 0));
  const passo = W / Math.max(dias.length, 1);
  const larg = Math.max(2, Math.min(18, passo - 2));
  const marca = Math.max(1, Math.round(dias.length / 8));
  return (
    <figure className="st-card" aria-label="Visualizações por dia" style={{ margin: 0 }}>
      <figcaption className="st-hint">Visualizações de página por dia (horário de São Paulo). Maior dia: {n(max)}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Visualizações por dia de ${diaBr(dias[0]?.dia ?? '')} a ${diaBr(dias.at(-1)?.dia ?? '')}`}>
        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--st-line)" strokeWidth={1} />
        {dias.map((d, i) => {
          const h = d.views ? Math.max(2, ((base - topo) * d.views) / max) : 0;
          return (
            <g key={d.dia}>
              <title>{`${diaBr(d.dia)}: ${d.views === null ? 'sem dado (ou menos de 5)' : n(d.views)}`}</title>
              <rect x={i * passo} y={topo} width={passo} height={base - topo + 20} fill="transparent" />
              {h > 0 && <rect x={i * passo + (passo - larg) / 2} y={base - h} width={larg} height={h} rx={Math.min(4, larg / 2)} fill="var(--st-accent)" />}
              {(i === 0 || i % marca === 0 || i === dias.length - 1) && (
                <text x={i * passo + passo / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--st-muted)">{diaBr(d.dia)}</text>
              )}
            </g>
          );
        })}
      </svg>
      <details>
        <summary className="st-hint">Ver tabela</summary>
        <table className="st-table">
          <thead><tr><th scope="col">Dia</th><th scope="col">Visualizações</th></tr></thead>
          <tbody>{dias.map((d) => <tr key={d.dia}><th scope="row">{diaBr(d.dia)}</th><td>{d.views === null ? '—' : n(d.views)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

function Tabela({ titulo, coluna, linhas, rotulo }: { titulo: string; coluna: string; linhas: Cell<string>[]; rotulo?: (k: string) => string }) {
  const total = linhas.reduce((s, l) => s + l.views, 0);
  return (
    <section aria-labelledby={`t-${coluna}`}>
      <h2 id={`t-${coluna}`}>{titulo}</h2>
      {linhas.length === 0 ? (
        <p className="st-hint">Nenhum item com 5 visualizações ou mais no período.</p>
      ) : (
        <QuadroRolavel rotulo={titulo}>
          <table className="st-table">
            <thead><tr><th scope="col">{coluna}</th><th scope="col">Visualizações</th><th scope="col">Parte</th></tr></thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.key}>
                  <th scope="row">{rotulo ? rotulo(l.key) : l.key === ':outros' ? 'Outras páginas' : <a href={l.key} target="_blank" rel="noreferrer">{l.key}</a>}</th>
                  <td>{n(l.views)}</td>
                  <td>{total ? `${Math.round((l.views / total) * 100)}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </QuadroRolavel>
      )}
    </section>
  );
}

const ESTADO_GA4: Record<PortalMetric['state'], string> = { ok: '', stale: ' (desatualizado)', unavailable: '' };

/** Quadro do GA4 ao lado da medição própria: só quem aceitou cookies; sem coleta = "—" e o motivo. */
function QuadroGa4({ cartoes, falha }: { cartoes: PortalMetric[] | null; falha: boolean }) {
  const algum = (cartoes ?? []).some((c) => c.value !== null);
  return (
    <section aria-labelledby="t-ga4" data-testid="studio-ga4">
      <h2 id="t-ga4">Google Analytics (GA4)</h2>
      <p className="st-hint">
        Números do GA4, coletados pelo worker (tempo real a cada 5 min, relatório a cada hora). Contam só quem aceitou os cookies, por isso ficam abaixo da medição própria.
      </p>
      {falha || cartoes === null ? (
        <p className="st-hint">{falha ? 'Não foi possível ler os números do GA4 agora.' : 'Banco não configurado neste ambiente: sem números do GA4.'}</p>
      ) : (
        <div className="st-card" style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
          {cartoes.map((c) => (
            <div key={c.label} data-state={c.state}>
              <p className="st-hint">{c.label}{ESTADO_GA4[c.state]}</p>
              <p style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>{c.value ?? '—'}</p>
              {c.collectedAt ? <p className="st-hint">{c.window} · coletado em {new Date(c.collectedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p> : null}
            </div>
          ))}
        </div>
      )}
      {!falha && cartoes !== null && !algum ? <p className="st-hint">Ainda sem dado do GA4: a conta começa quando alguém aceita os cookies no portal.</p> : null}
    </section>
  );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  await requireModule(findModule('analytics')!);
  const q = await searchParams;
  const dias = (PERIODOS as readonly number[]).includes(Number(q.dias)) ? Number(q.dias) : 30;
  const agora = new Date();
  const to = dayOf(agora);
  const from = menosDias(to, dias - 1);
  const ligada = flagAtiva('analytics');
  const deps = getDeps();
  let rel: AnalyticsReport;
  let falha = false;
  if (!ligada) rel = emptyReport({ from, to, fetchedAt: agora.toISOString(), reason: 'a medição própria está desligada (flag analytics)' });
  else if (!deps) rel = emptyReport({ from, to, fetchedAt: agora.toISOString(), reason: 'banco não configurado neste ambiente' });
  else {
    try {
      rel = buildReport(await new PgAggregateStore(deps.db).rows(from, to), { from, to, fetchedAt: agora.toISOString() });
    } catch {
      falha = true;
      rel = emptyReport({ from, to, fetchedAt: agora.toISOString(), reason: 'não foi possível ler as contagens no banco agora' });
    }
  }
  let ga4: PortalMetric[] | null = null;
  let falhaGa4 = false;
  if (deps) {
    try { ga4 = await lerGa4(deps.db, agora); } catch { falhaGa4 = true; }
  }
  const mediaDia = rel.totalViews !== null ? Math.round(rel.totalViews / dias) : null;
  return (
    <>
      <h1>Analytics</h1>
      <p>
        Audiência do portal pela medição própria: conta cada página aberta por leitores, <strong>sem cookie e sem dado pessoal</strong>, então não depende do aviso de
        cookies. O Google Analytics continua no site, mas só vê quem clica em “Aceitar”. Robôs que não rodam JavaScript não entram na conta.
      </p>
      <nav aria-label="Período" className="st-hint" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {PERIODOS.map((p) => (
          <a key={p} href={`/studio/analytics?dias=${p}`} aria-current={p === dias ? 'page' : undefined} style={p === dias ? { fontWeight: 700 } : undefined}>
            Últimos {p} dias
          </a>
        ))}
      </nav>
      <QuadroGa4 cartoes={ga4} falha={falhaGa4} />
      <h2>Medição própria</h2>
      {falha ? (
        <div className="st-alert err" role="alert">
          Não foi possível ler as contagens no banco agora.
          <Recarregar />
        </div>
      ) : null}
      {rel.status === 'unavailable' ? (
        <EmptyState
          kind="unavailable"
          title="Nenhum dado disponível"
          description={`Sem números de ${diaBr(from)} a ${diaBr(to)}: ${rel.reason ?? 'sem dados no período'}. Nada aqui é simulado; a contagem começa quando a medição está ligada e alguém abre o portal.`}
        />
      ) : (
        <>
          <div className="st-card" style={{ display: 'flex', gap: 32, flexWrap: 'wrap' }}>
            <div><p className="st-hint">Visualizações ({diaBr(from)} a {diaBr(to)})</p><p style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>{n(rel.totalViews ?? 0)}</p></div>
            <div><p className="st-hint">Média por dia</p><p style={{ fontSize: 28, fontWeight: 700, margin: 0 }}>{mediaDia === null ? '—' : n(mediaDia)}</p></div>
          </div>
          <GraficoDiario dias={serie(from, to, rel.byDay)} />
          <Tabela titulo="Páginas mais lidas" coluna="Página" linhas={rel.topPaths.slice(0, 25)} />
          <Tabela titulo="De onde vêm os leitores" coluna="Origem" linhas={rel.referrers} rotulo={(k) => ORIGEM[k] ?? k} />
          <Tabela titulo="Dispositivo" coluna="Dispositivo" linhas={rel.devices} rotulo={(k) => DISPOSITIVO[k] ?? k} />
          <p className="st-hint">
            Para proteger a privacidade, itens com menos de {rel.k} visualizações não aparecem por linha ({n(rel.suppressedViews)} visualizações de páginas assim no período);
            o total sempre inclui tudo. Fonte: medição própria ({rel.methodology_version}), lida em {new Date(rel.fetched_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.
          </p>
        </>
      )}
    </>
  );
}
