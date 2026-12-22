import type { Metadata } from 'next';
import Link from 'next/link';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { checkAccess, findModule } from '@/lib/studio/modules';
import { AIRLINE_PROGRAMS, CARD_PROGRAMS, CARD_STALE_DAYS, TRANSFER_ORIGINS, programName } from '@ln/intelligence';
import { dataHora, pct } from '@/lib/studio/radar-view';
import type { ProdutosDados } from '@/app/api/_lib/radar-produtos';
import { requireModule } from '../../../_lib/guard';
import { SemBanco } from '../../../_components/SemBanco';
import { Flash } from '../../../_components/Flash';
import { alertaVistoAction, cartaoAction, paridadeAction } from './actions';
import { QuadroRolavel } from '../../../_components/QuadroRolavel';
import { Recarregar } from '../../../_components/Recarregar';

export const metadata: Metadata = { title: 'Produtos do radar' };
export const dynamic = 'force-dynamic';

const PAR = /^[a-z_]+\|[a-z0-9*?]+\|[a-z0-9?]+$/;
const FAIXA = { baixa: 'baixa', media: 'média', alta: 'alta' } as const;
const POSICAO = { acima: 'acima da média', na_media: 'na média', abaixo: 'abaixo da média' } as const;
const TIPO_REG = { projeto_de_lei: 'projeto de lei', decisao: 'decisão', norma: 'norma', noticia: 'notícia' } as const;
const brl = (v: number | null) => (v === null ? '—' : `R$ ${v.toFixed(2).replace('.', ',')}`);
const bonus = (v: number | null) => (v === null ? 'n/c' : `${String(v).replace('.', ',')}%`);
const dia = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export default async function ProdutosPage({ searchParams }: { searchParams: Promise<{ par?: string; tipo?: string; aviso?: string }> }) {
  const { session } = await requireModule(findModule('radar')!);
  const b = await searchParams;
  const podeEditar = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  const par = b.par && b.par.length <= 80 && PAR.test(b.par) ? b.par : undefined;
  const r = await api.radar.produtos(par ? { par } : {});
  return (
    <>
      <h1>Produtos do radar</h1>
      <p>
        Histórico por par com o próximo bônus provável, índice de agressividade da semana e mapa de parcerias, calculados pelo motor a partir das
        campanhas consolidadas. Interno ao Studio: o índice só pode sair para o leitor depois de 4 semanas de observação. <Link href="/studio/radar">Voltar ao radar</Link>
      </p>
      <Flash tipo={b.tipo} aviso={b.aviso} />
      {naoConfigurado(r) ? (
        <SemBanco modulo="Os produtos do radar" />
      ) : ehErro(r) ? (
        <div className="st-alert err" role="alert">
          {mensagemErro(r)}
          <Recarregar />
        </div>
      ) : (
        <Produtos d={r.body.data} podeEditar={podeEditar} />
      )}
    </>
  );
}

function Produtos({ d, podeEditar }: { d: ProdutosDados; podeEditar: boolean }) {
  return (
    <>
      <p className="st-muted">
        {d.pelaFoto ? `Foto do motor de ${dataHora(d.calculadoEm)}.` : `Calculado agora (${dataHora(d.calculadoEm)}): o motor ainda não gravou a primeira foto.`}
      </p>
      <section className="st-card" aria-label="Ofertas fortes">
        <h2>Ofertas fortes (nota 80 ou mais)</h2>
        <p>Campanhas que entraram com nota 80 ou mais. Cada uma avisa uma vez e fica na lista até alguém marcar como vista; a data é a do dia em que ela apareceu.</p>
        {d.alertas.length === 0 ? <p>Nenhum alerta ainda.</p> : (
          <ul>
            {d.alertas.map((a) => (
              <li key={a.campaignId} className={a.vista ? undefined : 'st-alert'}>
                <Link href={`/studio/radar/produtos?par=${encodeURIComponent(a.pairKey)}`}>{a.label}</Link>: nota {a.score}, {bonus(a.bonusPct)}, vista em {dataHora(a.firstSeenAt)}
                {!a.vista && podeEditar ? (
                  <form action={alertaVistoAction} style={{ display: 'inline', marginLeft: 8 }}>
                    <input type="hidden" name="campanha" value={a.campaignId} />
                    <button type="submit" className="st-btn sec">Marcar como visto</button>
                  </form>
                ) : a.vista ? ' (visto)' : null}
              </li>
            ))}
          </ul>
        )}
      </section>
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
        <p>Pares de transferência com bônus nos últimos 12 meses e pares com paridade conferida. A paridade só aparece depois que alguém da redação a confere na fonte (formulário abaixo).</p>
        {d.mapa.edges.length === 0 ? (
          <p>Nenhuma transferência consolidada ainda.</p>
        ) : (
          <QuadroRolavel rotulo="Mapa de parcerias">
            <table className="st-table">
              <thead><tr><th>Origem</th><th>Destino</th><th>Bônus em 12 meses</th><th>Último bônus</th><th>Última vez</th><th>Situação</th><th>Paridade padrão</th></tr></thead>
              <tbody>
                {d.mapa.edges.map((e) => (
                  <tr key={`${e.origin}|${e.destination}`}>
                    <td>{e.originName}</td><td>{e.destinationName}</td><td>{e.count12m}</td><td>{bonus(e.lastBonus)}</td><td>{e.lastAt ? dia(e.lastAt) : '—'}</td>
                    <td>{e.count12m === 0 && !e.lastAt ? 'sem bônus registrado' : e.newThisMonth ? 'par novo no mês' : e.silent ? 'sem campanha há 180+ dias' : 'ativo'}</td>
                    <td>{e.parity ? <a href={e.parity.sourceUrl} target="_blank" rel="noopener noreferrer">{e.parity.pointsFrom}:{e.parity.milesTo} (conferida em {dia(e.parity.verifiedAt)})</a> : 'não conferida'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </QuadroRolavel>
        )}
        {podeEditar ? <FormParidade /> : null}
      </section>
      <Regras r={d.regras} />
      <section className="st-card" aria-label="Monitor regulatório">
        <h2>Monitor regulatório</h2>
        <p>Publicações de reguladores, Congresso, defesa do consumidor e órgãos de concorrência sobre fidelidade, tiradas do que a coleta já trouxe.</p>
        {d.regulatorio.length === 0 ? <p>Nada registrado ainda.</p> : (
          <ul>
            {d.regulatorio.map((x) => (
              <li key={x.id}>
                <a href={x.url} target="_blank" rel="noopener noreferrer">{x.title}</a> ({x.sourceId}{x.publishedAt ? `, ${dataHora(x.publishedAt, false)}` : ''}): {TIPO_REG[x.kind as keyof typeof TIPO_REG] ?? x.kind}{x.bill ? `, ${x.bill}` : ''}{x.topics.length ? ` · ${x.topics.join(', ')}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="st-card" aria-label="Termômetro do milheiro">
        <h2>Termômetro do milheiro (preço citado)</h2>
        <p>Preço do milheiro citado em blogs e páginas de campanha, não cotação de mercado. Público só com 5+ citações em 30 dias.</p>
        {!d.termometro || d.termometro.rows.length === 0 ? <p>Nenhuma citação ainda.</p> : (
          <QuadroRolavel rotulo="Termômetro do milheiro">
            <table className="st-table">
              <thead><tr><th>Programa</th><th>Mediana 7 dias</th><th>Mediana 30 dias</th><th>Mín.–máx. 30 dias</th><th>Citações</th><th>4 semanas</th><th>Tendência</th></tr></thead>
              <tbody>
                {d.termometro.rows.map((r) => (
                  <tr key={r.program} className={r.publicable ? undefined : 'st-muted'}>
                    <td>{r.name}</td><td>{brl(r.median7d)}</td><td>{brl(r.median30d)}</td><td>{brl(r.min30d)} – {brl(r.max30d)}</td><td>{r.quotes30d}</td>
                    <td>{r.weekly.map((w) => (w === null ? '·' : w.toFixed(2).replace('.', ','))).join(' / ')}</td><td>{r.trend ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </QuadroRolavel>
        )}
      </section>
      <section className="st-card" aria-label="The Loyal Pro">
        <h2>The Loyal Pro (prévia da semana)</h2>
        <p>Edição semanal para profissionais. Preço, assinatura e envio desligados até decisão do dono.</p>
        {d.edicaoPro ? <pre style={{ whiteSpace: 'pre-wrap' }}>{d.edicaoPro.text}</pre> : <p>A prévia sai na próxima foto do motor.</p>}
      </section>
      <section className="st-card" aria-label="Benchmark de cartões">
        <h2>Benchmark de cartões</h2>
        <p>Cartões conferidos pela redação na página do emissor, ordenados por pontos por dólar (desempate pela anuidade menor). Conferência com mais de {CARD_STALE_DAYS} dias fica vencida e sai da visão pública, que segue desligada.</p>
        {d.cartoes.rows.length === 0 ? <p>Nenhum cartão cadastrado ainda.</p> : (
          <QuadroRolavel rotulo="Benchmark de cartões">
            <table className="st-table">
              <thead><tr><th>#</th><th>Cartão</th><th>Programa</th><th>Pontos por US$</th><th>Anuidade</th><th>Renda mínima</th><th>Destaques</th><th>Conferido</th><th>Id</th></tr></thead>
              <tbody>
                {d.cartoes.rows.map((c) => (
                  <tr key={c.id}>
                    <td>{c.rank}</td><td>{c.issuer} {c.name}</td><td>{c.programName}</td><td>{c.pointsPerUsd.toLocaleString('pt-BR')}</td>
                    <td>{c.annualFeeBrl === null ? '—' : `R$ ${c.annualFeeBrl.toLocaleString('pt-BR')}`}</td><td>{c.minIncomeBrl === null ? '—' : `R$ ${c.minIncomeBrl.toLocaleString('pt-BR')}`}</td>
                    <td>{c.perks ?? '—'}</td><td><a href={c.sourceUrl} target="_blank" rel="noopener noreferrer">{dia(c.verifiedAt)}</a>{c.stale ? ' (vencida)' : ''}</td><td>{c.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </QuadroRolavel>
        )}
        {podeEditar ? <FormCartao /> : null}
      </section>
      <section className="st-card" aria-label="Bloco da newsletter">
        <h2>Bloco da newsletter (The Loyal)</h2>
        <p>Pronto para copiar a cada semana. A newsletter segue desligada; o índice só entra no bloco quando já pode ir a público.</p>
        {d.newsletter ? <pre style={{ whiteSpace: 'pre-wrap' }}>{d.newsletter.text}</pre> : <p>O bloco sai na primeira foto do motor.</p>}
      </section>
    </>
  );
}

function Regras({ r }: { r: ProdutosDados['regras'] }) {
  return (
    <section className="st-card" aria-label="Mudanças de regra">
      <h2>Mudanças de regra nas páginas oficiais</h2>
      <p>Páginas de regulamento dos programas lidas uma vez por dia (a partir das 4h). A mudança mostra até 5 frases novas: confira sempre na fonte antes de publicar.</p>
      {r.mudancas.length === 0 ? <p>Nenhuma mudança detectada ainda.</p> : (
        <ul>
          {r.mudancas.map((m) => (
            <li key={m.id}>
              <strong>{dataHora(m.detectedAt)}</strong>, <a href={m.url} target="_blank" rel="noopener noreferrer">{m.sourceId}</a>: {m.added} frase(s) nova(s), {m.removed} retirada(s)
              {m.topics.length ? ` (assuntos: ${m.topics.join(', ')})` : ''}
              {m.excerpts.length ? <ul>{m.excerpts.map((x) => <li key={x}>{x}</li>)}</ul> : null}
            </li>
          ))}
        </ul>
      )}
      {r.paginas.length ? (
        <QuadroRolavel rotulo="Páginas vigiadas">
          <table className="st-table">
            <thead><tr><th>Fonte</th><th>Página</th><th>Última leitura</th><th>Última mudança</th><th>Situação</th></tr></thead>
            <tbody>
              {r.paginas.map((p) => (
                <tr key={p.url}>
                  <td>{p.sourceId}</td><td><a href={p.url} target="_blank" rel="noopener noreferrer">{new URL(p.url).pathname}</a></td>
                  <td>{dataHora(p.checkedAt)}</td><td>{p.changedAt ? dataHora(p.changedAt) : '—'}</td>
                  <td>{p.lastError ? `falhou: ${p.lastError}` : p.baseline ? 'ok' : 'sem leitura ainda'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </QuadroRolavel>
      ) : <p>Nenhuma página lida ainda (as fontes oficiais precisam estar habilitadas no Studio).</p>}
    </section>
  );
}

function FormCartao() {
  return (
    <form action={cartaoAction} className="ln-radar__filtros" aria-label="Cartão do benchmark">
      <h3>Gravar cartão conferido</h3>
      <label>Id (ex.: itau-azul-infinite) <input type="text" name="id" required pattern="[a-z0-9-]{3,60}" maxLength={60} /></label>
      <label>Emissor <input type="text" name="emissor" maxLength={60} /></label>
      <label>Cartão <input type="text" name="cartao" maxLength={80} /></label>
      <label>Programa dos pontos <select name="programa">{CARD_PROGRAMS.map((o) => <option key={o} value={o}>{programName(o)}</option>)}</select></label>
      <label>Pontos por US$ <input type="number" name="pontos" min={0.1} max={20} step={0.1} /></label>
      <label>Anuidade (R$) <input type="number" name="anuidade" min={0} max={100000} /></label>
      <label>Renda mínima (R$) <input type="number" name="renda" min={0} max={1000000} /></label>
      <label>Destaques <input type="text" name="destaques" maxLength={200} /></label>
      <label>Link da fonte (página do emissor) <input type="url" name="fonte" pattern="https://.*" maxLength={500} /></label>
      <button type="submit" name="acao" value="gravar" className="st-btn">Gravar</button>
      <button type="submit" name="acao" value="remover" className="st-btn sec">Remover cartão</button>
    </form>
  );
}

function FormParidade() {
  return (
    <form action={paridadeAction} className="ln-radar__filtros" aria-label="Paridade padrão">
      <h3>Gravar paridade conferida</h3>
      <label>Origem <select name="origem" required>{TRANSFER_ORIGINS.map((o) => <option key={o} value={o}>{programName(o)}</option>)}</select></label>
      <label>Destino <select name="destino" required>{AIRLINE_PROGRAMS.map((o) => <option key={o} value={o}>{programName(o)}</option>)}</select></label>
      <label>Pontos <input type="number" name="pontos" min={1} max={100000} defaultValue={1} /></label>
      <label>Milhas <input type="number" name="milhas" min={1} max={100000} defaultValue={1} /></label>
      <label>Link da fonte (regulamento ou página do programa) <input type="url" name="fonte" pattern="https://.*" maxLength={500} /></label>
      <label>Observação <input type="text" name="nota" maxLength={200} /></label>
      <button type="submit" name="acao" value="gravar" className="st-btn">Gravar</button>
      <button type="submit" name="acao" value="remover" className="st-btn sec">Remover paridade do par</button>
    </form>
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
