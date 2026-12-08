import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { findModule } from '@/lib/studio/modules';
import { dataHora, pct } from '@/lib/studio/radar-view';
import type { ProdutosDados } from '@/app/api/_lib/radar-produtos';
import { requireModule } from '../../../_lib/guard';
import { SemBanco } from '../../../_components/SemBanco';
import { QuadroRolavel } from '../../../_components/QuadroRolavel';
import { Recarregar } from '../../../_components/Recarregar';

export const metadata: Metadata = { title: 'Produtos do radar' };
export const dynamic = 'force-dynamic';

const PAR = /^[a-z_]+\|[a-z0-9*?]+\|[a-z0-9?]+$/;
const FAIXA = { baixa: 'baixa', media: 'média', alta: 'alta' } as const;
const POSICAO = { acima: 'acima da média', na_media: 'na média', abaixo: 'abaixo da média' } as const;
const bonus = (v: number | null) => (v === null ? 'n/c' : `${v}%`);
const dia = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export default async function ProdutosPage({ searchParams }: { searchParams: Promise<{ par?: string }> }) {
  await requireModule(findModule('radar')!);
  const b = await searchParams;
  const par = b.par && b.par.length <= 80 && PAR.test(b.par) ? b.par : undefined;
  const r = await api.radar.produtos(par ? { par } : {});
  return (
    <>
      <h1>Produtos do radar</h1>
      <p>
        Histórico por par com o próximo bônus provável, índice de agressividade da semana e mapa de parcerias, calculados pelo motor a partir das
        campanhas consolidadas. Interno ao Studio: o índice só pode sair para o leitor depois de 4 semanas de observação. <Link href="/studio/radar">Voltar ao radar</Link>
      </p>
      {naoConfigurado(r) ? (
        <SemBanco modulo="Os produtos do radar" />
      ) : ehErro(r) ? (
        <div className="st-alert err" role="alert">
          {mensagemErro(r)}
          <Recarregar />
        </div>
      ) : (
        <Produtos d={r.body.data} />
      )}
    </>
  );
}

function Produtos({ d }: { d: ProdutosDados }) {
  return (
    <>
      <p className="st-muted">
        {d.pelaFoto ? `Foto do motor de ${dataHora(d.calculadoEm)}.` : `Calculado agora (${dataHora(d.calculadoEm)}): o motor ainda não gravou a primeira foto.`}
      </p>
      {d.par ? <HistoricoPar par={d.par} resumo={d.pares.find((p) => p.pairKey === d.par!.chave)} /> : null}
      <section className="st-card" aria-label="Índice de agressividade">
        <h2>Índice de agressividade, semana {d.indice.week}</h2>
        <p>
          Soma das notas das campanhas da semana por programa, em relação à semana mais forte das últimas 12 (= 100). Semanas observadas: {d.indice.weeksObserved}.{' '}
          {d.indice.publicavel ? 'Pronto para publicar.' : 'Ainda não publicável.'}
        </p>
        {d.indice.notas.length ? <ul>{d.indice.notas.map((n) => <li key={n}>{n}</li>)}</ul> : null}
        {d.indice.rows.length === 0 ? (
          <p>Nenhuma campanha com nota nesta semana.</p>
        ) : (
          <QuadroRolavel rotulo="Índice de agressividade">
            <table className="st-table">
              <thead><tr><th>#</th><th>Programa</th><th>Índice</th><th>Campanhas</th><th>Bônus médio</th><th>Todos os parceiros</th><th>Relâmpago</th></tr></thead>
              <tbody>
                {d.indice.rows.map((x) => (
                  <tr key={x.program}><td>{x.rank}</td><td>{x.name}</td><td>{x.index}</td><td>{x.campaigns}</td><td>{bonus(x.meanBonus)}</td><td>{x.allPartners}</td><td>{x.flash}</td></tr>
                ))}
              </tbody>
            </table>
          </QuadroRolavel>
        )}
      </section>
      <section className="st-card" aria-label="Histórico por par">
        <h2>Histórico por par (12 meses)</h2>
        <p>Probabilidade de um novo bônus em 30 dias pela frequência histórica do par; abaixo de 3 campanhas não há estimativa.</p>
        {d.pares.length === 0 ? (
          <p>Nenhuma campanha consolidada ainda.</p>
        ) : (
          <QuadroRolavel rotulo="Histórico por par">
            <table className="st-table">
              <thead><tr><th>Par</th><th>Campanhas</th><th>Média</th><th>Máximo</th><th>Agora</th><th>Próximo bônus (30 dias)</th></tr></thead>
              <tbody>
                {d.pares.map((p) => (
                  <tr key={p.pairKey}>
                    <td><Link href={`/studio/radar/produtos?par=${encodeURIComponent(p.pairKey)}`}>{p.label}</Link></td>
                    <td>{p.count12m}</td>
                    <td>{bonus(p.mean12m)}</td>
                    <td>{bonus(p.max12m)}</td>
                    <td>{p.current ? `${bonus(p.current.bonusPct)}${p.current.vsMean ? `, ${POSICAO[p.current.vsMean]}` : ''}${p.current.score !== null ? `, nota ${p.current.score}` : ''}` : '—'}</td>
                    <td>{p.next30d.probability === null ? `sem amostra (${p.next30d.sample})` : `${pct(p.next30d.probability)} (${FAIXA[p.next30d.band!]}), típico ${bonus(p.next30d.typicalBonus)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </QuadroRolavel>
        )}
      </section>
      <section className="st-card" aria-label="Mapa de parcerias">
        <h2>Mapa de parcerias, {d.mapa.month}</h2>
        <p>Pares de transferência com bônus nos últimos 12 meses. Paridade padrão entra quando houver tabela curada com fonte.</p>
        {d.mapa.edges.length === 0 ? (
          <p>Nenhuma transferência consolidada ainda.</p>
        ) : (
          <QuadroRolavel rotulo="Mapa de parcerias">
            <table className="st-table">
              <thead><tr><th>Origem</th><th>Destino</th><th>Bônus em 12 meses</th><th>Último bônus</th><th>Última vez</th><th>Situação</th></tr></thead>
              <tbody>
                {d.mapa.edges.map((e) => (
                  <tr key={`${e.origin}|${e.destination}`}>
                    <td>{e.originName}</td><td>{e.destinationName}</td><td>{e.count12m}</td><td>{bonus(e.lastBonus)}</td><td>{dia(e.lastAt)}</td>
                    <td>{e.newThisMonth ? 'par novo no mês' : e.silent ? 'sem campanha há 180+ dias' : 'ativo'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </QuadroRolavel>
        )}
      </section>
    </>
  );
}

function HistoricoPar({ par, resumo }: { par: NonNullable<ProdutosDados['par']>; resumo: ProdutosDados['pares'][number] | undefined }) {
  return (
    <section className="st-card" aria-label="Histórico do par">
      <h2>{resumo?.label ?? par.chave}</h2>
      {par.campanhas.length === 0 ? (
        <p>Nenhuma campanha deste par no histórico.</p>
      ) : (
        <QuadroRolavel rotulo="Campanhas do par">
          <table className="st-table">
            <thead><tr><th>Visto em</th><th>Bônus</th><th>Até</th><th>Situação</th><th>Nota</th><th>Fonte</th></tr></thead>
            <tbody>
              {par.campanhas.map((c) => (
                <tr key={c.id}>
                  <td>{dia(c.firstSeenAt)}</td><td>{bonus(c.bonusPct)}</td><td>{c.validTo ? dia(c.validTo) : 'n/c'}</td>
                  <td>{c.status === 'encerrada' ? 'encerrada' : c.status === 'vigente' ? 'vigente' : 'vigente (estimada)'}{c.retroactive ? ', histórica' : ''}</td>
                  <td>{c.score ?? '—'}{c.scoreBadge ? ` (${c.scoreBadge.replace('_', ' ')})` : ''}</td>
                  <td><a href={c.firstUrl} target="_blank" rel="noopener noreferrer">abrir</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </QuadroRolavel>
      )}
      <p><Link href="/studio/radar/produtos">Fechar</Link></p>
    </section>
  );
}
