import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { findModule } from '@/lib/studio/modules';
import { dataHora } from '@/lib/studio/radar-view';
import type { Yearbook } from '@ln/intelligence';
import { requireModule } from '../../../_lib/guard';
import { SemBanco } from '../../../_components/SemBanco';
import { QuadroRolavel } from '../../../_components/QuadroRolavel';
import { Recarregar } from '../../../_components/Recarregar';

export const metadata: Metadata = { title: 'Anuário das campanhas' };
export const dynamic = 'force-dynamic';

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const ETAPA = { parcial: 'parcial (ano em curso)', rascunho: 'rascunho (fecha em 15/01)', final: 'pronto para a redação' } as const;
const b = (v: number | null) => (v === null ? 'n/c' : `${String(v).replace('.', ',')}%`);
const dia = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export default async function AnuarioPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  await requireModule(findModule('radar')!);
  const { ano } = await searchParams;
  const r = await api.radar.anuario(ano && /^20\d{2}$/.test(ano) ? { ano } : {});
  return (
    <>
      <h1>Anuário das campanhas</h1>
      <p>
        O ano de campanhas de fidelidade em números, recalculado pelo motor a cada hora. Rascunho do ano anterior a partir de 15/01;
        publicação em fevereiro por decisão do dono (patrocínio desligado). <Link href="/studio/radar/produtos">Produtos do radar</Link>
      </p>
      {naoConfigurado(r) ? <SemBanco modulo="O anuário" /> : ehErro(r) ? (
        <div className="st-alert err" role="alert">{mensagemErro(r)}<Recarregar /></div>
      ) : (
        <>
          {r.body.data.anos.length > 1 ? (
            <p>Anos: {r.body.data.anos.map((a) => <Link key={a} href={`/studio/radar/anuario?ano=${a}`} style={{ marginRight: 8 }}>{a}</Link>)}</p>
          ) : null}
          {r.body.data.anuario ? <Anuario a={r.body.data.anuario} em={r.body.data.calculadoEm!} /> : <p>O motor ainda não calculou o anuário.</p>}
        </>
      )}
    </>
  );
}

function Anuario({ a, em }: { a: Yearbook; em: string }) {
  const t = a.totals;
  return (
    <>
      <section className="st-card" aria-label="Resumo do ano">
        <h2>{a.year}: {ETAPA[a.stage]}</h2>
        <p className="st-muted">Calculado em {dataHora(em)}. {Math.round(t.retroactiveShare * 100)}% das campanhas vieram da carga retroativa.</p>
        <ul>
          <li>{t.campaigns} campanhas: {t.transfers} de transferência, {t.purchases} de compra de pontos, {t.clubs} de clube</li>
          <li>{t.flash} relâmpago, {t.allPartners} para todos os parceiros, {t.officialConfirmed} confirmadas pelo programa</li>
          <li>Por mês: {a.byMonth.map((n, i) => `${MESES[i]} ${n}`).join(', ')}</li>
        </ul>
      </section>
      <section className="st-card" aria-label="Programas">
        <h2>Programas</h2>
        <QuadroRolavel rotulo="Programas do ano">
          <table className="st-table">
            <thead><tr><th>Programa</th><th>Campanhas</th><th>Bônus médio</th><th>Maior bônus</th><th>Ofertas fortes (80+)</th></tr></thead>
            <tbody>{a.programs.map((p) => <tr key={p.program}><td>{p.name}</td><td>{p.campaigns}</td><td>{b(p.meanBonus)}</td><td>{b(p.maxBonus)}</td><td>{p.strongOffers}</td></tr>)}</tbody>
          </table>
        </QuadroRolavel>
      </section>
      <section className="st-card" aria-label="Melhores ofertas">
        <h2>Melhores ofertas do ano (pela nota)</h2>
        <ol>{a.top.map((x) => <li key={`${x.url}${x.firstSeenAt}`}>{x.label}: {b(x.bonusPct)}, nota {x.score}, {dia(x.firstSeenAt)} (<a href={x.url} target="_blank" rel="noopener noreferrer">fonte</a>)</li>)}</ol>
        {a.records.length ? (<><h3>Recordes de 12 meses</h3><ul>{a.records.map((x) => <li key={`${x.label}${x.firstSeenAt}`}>{x.label}: {b(x.bonusPct)} em {dia(x.firstSeenAt)}</li>)}</ul></>) : null}
      </section>
      <section className="st-card" aria-label="Parcerias">
        <h2>Parcerias de transferência mais ativas</h2>
        <ul>{a.partnerships.map((p) => <li key={`${p.origin}>${p.destination}`}>{p.origin} → {p.destination}: {p.campaigns} campanhas, maior bônus {b(p.maxBonus)}</li>)}</ul>
      </section>
    </>
  );
}
