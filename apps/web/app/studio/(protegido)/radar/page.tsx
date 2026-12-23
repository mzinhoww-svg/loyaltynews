import type { Metadata } from 'next';
import Link from 'next/link';
import type { CounterMove, NextMoveForecast, ResponseForecast } from '@ln/intelligence';
import { api } from '@/lib/studio/rotas-api';
import { ehErro, mensagemErro, naoConfigurado } from '@/lib/studio/backend';
import { checkAccess, findModule } from '@/lib/studio/modules';
import {
  ROTULO_AMEACA, ROTULO_COBERTURA, ROTULO_SINAL, ROTULO_TIPO, ROTULO_VIGENCIA, VISOES,
  dataHora, diaDaSemana, linhasMotor, fimDeSemana, horas, leituraBrier, linhasDaFaixa, mesVizinho, nomeDoMes, nomeFaixa, nomeGrupo, nomePrograma, numeracao, pct,
  type RadarDados,
} from '@/lib/studio/radar-view';
import { AIRLINE_PROGRAMS, TRANSFER_ORIGINS } from '@ln/intelligence';
import { requireModule } from '../../_lib/guard';
import { Flash } from '../../_components/Flash';
import { Icone } from '../../_components/Icone';
import { SemBanco } from '../../_components/SemBanco';
import { QuadroRolavel } from '../../_components/QuadroRolavel';
import { Recarregar } from '../../_components/Recarregar';
import { rotularAction } from './actions';

export const metadata: Metadata = { title: 'Radar de campanhas' };
export const dynamic = 'force-dynamic';

type Busca = { mes?: string; visao?: string; tipo?: string; aviso?: string };

export default async function RadarPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { session } = await requireModule(findModule('radar')!);
  const b = await searchParams;
  const podeRotular = checkAccess(session, ['admin', 'editor_chefe', 'editor']).ok;
  const visao = VISOES.some((v) => v.valor === b.visao) ? b.visao! : 'neutra';
  const mes = b.mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(b.mes) ? b.mes : undefined;
  const r = await api.radar.obter({ ...(mes ? { mes } : {}), visao });
  return (
    <>
      <h1>Radar de campanhas</h1>
      <p>
        Campanhas de fidelidade lidas pela coleta (blogs e páginas oficiais), plotadas no mês, com os contra-ataques táticos entre programas e o que o
        motor prevê. Tudo é probabilidade com o tamanho da amostra: confirme ou descarte cada contra-ataque para o motor aprender. Interno ao Studio.
      </p>
      <Flash tipo={b.tipo} aviso={b.aviso} />
      {naoConfigurado(r) ? (
        <SemBanco modulo="O radar de campanhas" />
      ) : ehErro(r) ? (
        <div className="st-alert err" role="alert">
          {mensagemErro(r)}
          <Recarregar />
        </div>
      ) : (
        <Radar d={r.body.data} visao={visao} podeRotular={podeRotular} />
      )}
    </>
  );
}

function MotorSituacao({ d }: { d: RadarDados }) {
  const linhas = linhasMotor(d.motor);
  const falhas = linhas.filter((l) => !l.ok).length;
  return (
    <section className="st-card" aria-label="Motor do Intelligence">
      <h2>Motor do Intelligence</h2>
      {falhas ? <p className="st-estados__resumo">{falhas} de {linhas.length} {linhas.length === 1 ? 'rotina' : 'rotinas'} {falhas === 1 ? 'pede' : 'pedem'} atenção</p> : null}
      <ul className="st-estados">
        {linhas.map((l) => (
          <li key={l.texto} className={l.ok ? undefined : 'is-erro'}><Icone nome={l.ok ? 'ok' : 'alerta'} tamanho={16} /><span>{l.texto}</span></li>
        ))}
      </ul>
    </section>
  );
}

function Radar({ d, visao, podeRotular }: { d: RadarDados; visao: string; podeRotular: boolean }) {
  const hoje = d.generatedAt;
  return (
    <>
      <form method="get" className="st-card ln-radar__filtros" aria-label="Mês e ponto de vista">
        <label>
          Mês <input type="month" name="mes" defaultValue={d.month} />
        </label>
        <label>
          Ponto de vista{' '}
          <select name="visao" defaultValue={visao}>
            {VISOES.map((v) => (
              <option key={v.valor} value={v.valor}>{v.rotulo}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="st-btn sec">Ver</button>
        <span className="ln-radar__nota">
          Atualizado {dataHora(hoje)} (Brasília) · {d.sync.novas} {d.sync.novas === 1 ? 'leitura nova' : 'leituras novas'}
          {d.sync.apagadas ? ` · ${d.sync.apagadas} retirada(s)` : ''}
          {d.sync.peloMotor ? ' · histórico mantido pelo motor do worker' : ''}
        </span>
      </form>
      <MotorSituacao d={d} />
      <p><Link href="/studio/radar/produtos">Produtos do radar: histórico por par, próximo bônus provável, índice de agressividade e mapa de parcerias</Link> · <Link href="/studio/radar/anuario">Anuário das campanhas</Link> · <Link href="/studio/radar/clientes">Clientes do piloto</Link></p>

      <Metricas d={d} />
      <Hoje d={d} />
      <Agenda d={d} visao={visao} />
      <ContraAtaques d={d} visao={visao} podeRotular={podeRotular} />
      <Previsoes d={d} />
      <Principais d={d} />
      <Cobertura d={d} />
    </>
  );
}

function Metricas({ d }: { d: RadarDados }) {
  const m = d.metrics;
  const exata = m.coleta.campanhas ? m.coleta.horaExata / m.coleta.campanhas : null;
  return (
    <section aria-labelledby="metricas">
      <h2 id="metricas">Desempenho do motor</h2>
      <div className="ln-radar__kpis">
        <div className="st-card"><strong>{m.coleta.campanhas}</strong><span>campanhas no histórico ({m.coleta.leituras} leituras, {m.coleta.fontes} fontes)</span></div>
        <div className="st-card"><strong>{pct(exata)}</strong><span>com hora exata de publicação (é o que permite ler o 9h → 13h)</span></div>
        <div className="st-card"><strong>{pct(m.contraAtaque.precisao)}</strong><span>precisão do contra-ataque ({m.contraAtaque.rotulados} rotulados: {m.contraAtaque.confirmados} confirmados, {m.contraAtaque.descartados} descartados)</span></div>
        <div className="st-card">
          <strong>{m.previsao.brier === null ? '—' : m.previsao.brier.toFixed(3).replace('.', ',')}</strong>
          <span>Brier da previsão de resposta, testada contra o passado: {leituraBrier(m.previsao.brier)} ({m.previsao.avaliadas} previsões; acertos {pct(m.previsao.acertos)})</span>
        </div>
      </div>
    </section>
  );
}

function Hoje({ d }: { d: RadarDados }) {
  const itens = [...d.today].sort((a, b) => ['critica', 'alta', 'media', 'baixa', 'propria'].indexOf(a.ameaca) - ['critica', 'alta', 'media', 'baixa', 'propria'].indexOf(b.ameaca));
  return (
    <section aria-labelledby="hoje">
      <h2 id="hoje">Vigentes hoje</h2>
      {itens.length === 0 ? (
        <p className="st-empty">Nenhuma campanha vigente lida pela coleta hoje. Isso não quer dizer que não haja oferta: o radar só vê o que as fontes publicaram.</p>
      ) : (
        <QuadroRolavel rotulo="Campanhas vigentes hoje">
          <table className="st-table">
            <thead><tr><th>Campanha</th><th>Primeira publicação</th><th>Vigência</th><th>Ameaça</th><th>Fontes</th></tr></thead>
            <tbody>
              {itens.map(({ campaign: c, vigencia, ameaca }) => (
                <tr key={c.id} data-campanha={c.id}>
                  <td>{c.label}{c.officialConfirmed ? <span className="st-badge aprovado"> oficial</span> : null}</td>
                  <td>{dataHora(c.firstSeenAt, c.firstSeenPrecision === 'exact')}{c.firstSeenPrecision !== 'exact' ? ' (sem hora)' : ''}</td>
                  <td>{vigencia === 'ativa' && c.validTo ? `até ${dataHora(c.validTo, false)}` : ROTULO_VIGENCIA[vigencia]}</td>
                  <td><span className={`st-badge ln-radar__ameaca--${ameaca}`}>{ROTULO_AMEACA[ameaca]}</span></td>
                  <td>
                    {c.signals.slice(0, 3).map((s, i) => (
                      <span key={s.id}>{i ? ', ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.sourceId}</a></span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </QuadroRolavel>
      )}
    </section>
  );
}

function Agenda({ d, visao }: { d: RadarDados; visao: string }) {
  const cal = d.calendar;
  const nums = numeracao(cal);
  const hojeDia = new Date(Date.parse(d.generatedAt) - 3 * 3_600_000).toISOString().slice(0, 10);
  const faixas = cal.lanes.filter((l) => l.bars.length);
  const legenda = cal.lanes.flatMap((l) => l.bars.map((b) => ({ b, lane: l.lane }))).sort((x, y) => (nums.get(x.b.campaignId) ?? 0) - (nums.get(y.b.campaignId) ?? 0));
  return (
    <section aria-labelledby="agenda">
      <h2 id="agenda">Agenda de {nomeDoMes(cal.month)}</h2>
      <p className="ln-radar__nota">
        <Link href={`/studio/radar?mes=${mesVizinho(cal.month, -1)}&visao=${visao}`}>← mês anterior</Link> ·{' '}
        <Link href={`/studio/radar?mes=${mesVizinho(cal.month, 1)}&visao=${visao}`}>próximo mês →</Link> · Cada barra cobre a vigência da campanha; fim marcado com ~ é
        estimado (a fonte não disse). ⚡ = provável contra-ataque.
      </p>
      {faixas.length === 0 ? (
        <p className="st-empty">Nenhuma campanha lida neste mês.</p>
      ) : (
        <QuadroRolavel rotulo={`Agenda de campanhas de ${nomeDoMes(cal.month)}`}>
          <table className="ln-radar__agenda">
            <thead>
              <tr>
                <th scope="col" className="ln-radar__faixa">Programa</th>
                {cal.days.map((dia) => (
                  <th key={dia} scope="col" className={dia === hojeDia ? 'hoje' : fimDeSemana(dia) ? 'fds' : undefined}>
                    {Number(dia.slice(8))}<br /><small>{diaDaSemana(dia)}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {faixas.flatMap((f) =>
                linhasDaFaixa(f.bars, cal.days, (id) => nums.get(id) ?? 0).map((linha, i) => (
                  <tr key={`${f.lane}-${i}`}>
                    {i === 0 ? <th scope="row" className="ln-radar__faixa" rowSpan={linhasDaFaixa(f.bars, cal.days, () => 0).length}>{nomeFaixa(f.lane)}</th> : null}
                    {linha.map((c) =>
                      c.tipo === 'vazia' ? (
                        <td key={c.dia} className={c.dia === hojeDia ? 'hoje' : fimDeSemana(c.dia) ? 'fds' : undefined} />
                      ) : (
                        <td key={c.barra.campaignId} colSpan={c.span} className={`ln-radar__barra ln-radar__barra--${f.lane.toLowerCase()}`} title={c.barra.label}>
                          <span className="ln-radar__num">{c.numero}</span> {c.barra.tactical ? '⚡ ' : ''}{c.span > 3 ? c.barra.label : ''}
                        </td>
                      ),
                    )}
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </QuadroRolavel>
      )}
      {legenda.length ? (
        <ol className="ln-radar__legenda" aria-label="Campanhas do mês">
          {legenda.map(({ b }) => (
            <li key={b.campaignId} value={nums.get(b.campaignId)}>
              <strong>{b.label}</strong> · {dataHora(b.startDay + 'T15:00:00Z', false)} a {b.endEstimated ? '~' : ''}{dataHora(b.endDay + 'T15:00:00Z', false)}
              {b.firstSeenTime ? ` · 1ª publicação ${b.firstSeenTime}` : ''} · {b.sources} {b.sources === 1 ? 'fonte' : 'fontes'}
              {b.tactical ? ` · contra-ataque provável (${pct(b.tactical.probability)})` : ''}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

function ContraAtaques({ d, visao, podeRotular }: { d: RadarDados; visao: string; podeRotular: boolean }) {
  return (
    <section aria-labelledby="contra-ataques-titulo" id="contra-ataques">
      <h2 id="contra-ataques-titulo">Contra-ataques táticos</h2>
      <p className="ln-radar__nota">Pares em que um programa lançou campanha logo depois de uma campanha agressiva do rival. O rótulo do editor reajusta o motor na hora.</p>
      {d.counterMoves.length === 0 ? (
        <p className="st-empty">Nenhum par provável no histórico.</p>
      ) : (
        <ul className="ln-radar__pares">
          {d.counterMoves.slice(0, 30).map((cm) => (
            <Par key={`${cm.trigger.id}>${cm.response.id}`} cm={cm} mes={d.month} visao={visao} podeRotular={podeRotular} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Par({ cm, mes, visao, podeRotular }: { cm: CounterMove; mes: string; visao: string; podeRotular: boolean }) {
  const why = cm.why.filter((w) => w.contribution > 0).slice(0, 3).map((w) => ROTULO_SINAL[w.feature] ?? w.feature);
  return (
    <li className="st-card" data-par={`${cm.trigger.id}>${cm.response.id}`}>
      <p>
        <strong>{pct(cm.probability)}</strong> de ser resposta ·{' '}
        {cm.label === true ? <span className="st-badge aprovado">confirmado</span> : cm.label === false ? <span className="st-badge rascunho">descartado</span> : <span className="st-badge em_checagem">a rotular</span>}
      </p>
      <p>
        <span className="ln-radar__hora">{dataHora(cm.trigger.firstSeenAt, cm.trigger.firstSeenPrecision === 'exact')}</span> {cm.trigger.label}
        <br />
        <span className="ln-radar__hora">{dataHora(cm.response.firstSeenAt, cm.response.firstSeenPrecision === 'exact')}</span> {cm.response.label}{' '}
        <small>({horas(cm.lagH)} depois; {nomeGrupo(cm.response.beneficiary)} responde a {nomeGrupo(cm.trigger.beneficiary)})</small>
      </p>
      {why.length ? <p className="ln-radar__nota">Pesou: {why.join(', ')}.</p> : null}
      {podeRotular ? (
        <form action={rotularAction} className="ln-radar__rotulo">
          <input type="hidden" name="gatilho" value={cm.trigger.id} />
          <input type="hidden" name="resposta" value={cm.response.id} />
          <input type="hidden" name="mes" value={mes} />
          <input type="hidden" name="visao" value={visao} />
          <button type="submit" name="decisao" value="sim" className="st-btn">É contra-ataque</button>
          <button type="submit" name="decisao" value="nao" className="st-btn sec">Não é</button>
        </form>
      ) : null}
    </li>
  );
}

function Previsoes({ d }: { d: RadarDados }) {
  const resp = d.forecasts.filter((f): f is ResponseForecast => f.kind === 'response').sort((a, b) => b.probability - a.probability);
  const prox = d.forecasts.filter((f): f is NextMoveForecast => f.kind === 'next_move');
  return (
    <section aria-labelledby="previsoes">
      <h2 id="previsoes">Previsões</h2>
      {resp.length ? (
        <>
          <h3>Respostas possíveis a campanhas abertas agora</h3>
          <ul>
            {resp.map((f) => (
              <li key={`${f.trigger.id}-${f.responder}`}>
                <strong>{pct(f.probability)}</strong> de {nomeGrupo(f.responder)} responder a &quot;{f.trigger.label}&quot;, mais provável entre {dataHora(f.likelyFrom)} e {dataHora(f.likelyTo)}{' '}
                <small>(confiança {f.confidence}, {f.sampleSize} casos)</small>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="ln-radar__nota">Nenhuma campanha agressiva aberta agora sem resposta do rival.</p>
      )}
      <h3>Próximos movimentos (7 dias)</h3>
      <ul>
        {prox.map((f) => (
          <li key={f.group}>
            <strong>{nomeGrupo(f.group)}</strong>: {pct(f.probability)} de lançar campanha{f.likelyKind ? `, mais provável ${ROTULO_TIPO[f.likelyKind].toLowerCase()}` : ''}
            {f.preferredDays.length ? `; costuma lançar nos dias ${f.preferredDays.join(', ')}` : ''} <small>(confiança {f.confidence}, {f.sampleSize} campanhas)</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Principais({ d }: { d: RadarDados }) {
  return (
    <section aria-labelledby="principais">
      <h2 id="principais">Principais da semana</h2>
      {d.top.length === 0 ? (
        <p className="st-empty">Nada nos últimos 7 dias.</p>
      ) : (
        <ol>
          {d.top.map(({ campaign: c }) => (
            <li key={c.id}>
              <a href={c.signals[0]!.url} target="_blank" rel="noopener noreferrer">{c.label}</a> · {dataHora(c.firstSeenAt, c.firstSeenPrecision === 'exact')} ·{' '}
              {new Set(c.signals.map((s) => s.sourceId)).size} fonte(s){c.officialConfirmed ? ' · confirmada na página oficial' : ''}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Cobertura({ d }: { d: RadarDados }) {
  const cel = new Map(d.coverage.map((c) => [`${c.program}|${c.origin}`, c]));
  return (
    <section aria-labelledby="cobertura">
      <h2 id="cobertura">Cobertura de transferências (12 origens × 3 programas)</h2>
      <p className="ln-radar__nota">
        &quot;Não vista&quot; é lacuna, não ausência de oferta: o radar só lê o que as fontes publicaram. Para afirmar &quot;sem bônus&quot;, confira a página oficial.
      </p>
      <QuadroRolavel rotulo="Cobertura de transferências">
        <table className="st-table">
          <thead>
            <tr><th scope="col">Origem</th>{AIRLINE_PROGRAMS.map((p) => <th key={p} scope="col">{nomePrograma(p)}</th>)}</tr>
          </thead>
          <tbody>
            {TRANSFER_ORIGINS.map((o) => (
              <tr key={o}>
                <th scope="row">{nomePrograma(o)}</th>
                {AIRLINE_PROGRAMS.map((p) => {
                  const c = cel.get(`${p}|${o}`);
                  const st = c?.state ?? 'nao_vista';
                  return <td key={p}><span className={`st-badge ln-radar__cob--${st}`}>{ROTULO_COBERTURA[st]}</span></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </QuadroRolavel>
    </section>
  );
}
