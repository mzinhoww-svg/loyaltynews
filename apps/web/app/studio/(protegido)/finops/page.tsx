import type { Metadata } from 'next';
import { flagAtiva } from '@/lib/studio/flags';
import { gateConfigFromPolicy, isUncappedMonth, microToUsd, monthKey, readMonthSnapshot, type SqlDatabase } from '@ln/modelops';
import { findModule } from '@/lib/studio/modules';
import { POLITICA_ROTULO, carregarPolitica } from '@/lib/studio/modelops';
import { requireModule } from '../../_lib/guard';
import { QuadroRolavel } from '../../_components/QuadroRolavel';
import { Recarregar } from '../../_components/Recarregar';
import { GraficoCustoDiario } from '../../_components/GraficoCustoDiario';
import { getDeps } from '@/app/api/_lib/deps';
import { custoPorDia, diaSP, marcaDoMes, projetar, publicadasNoMes, type DiaDeCusto } from '@/lib/studio/custo';

export const metadata: Metadata = { title: 'FinOps' };
export const dynamic = 'force-dynamic';

const usd = (micro: number) => `US$ ${microToUsd(micro).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function FinOpsPage() {
  await requireModule(findModule('finops')!);
  const pol = carregarPolitica();
  if (!pol.ok) {
    return (
      <>
        <h1>FinOps</h1>
        <div className="st-alert err" role="alert">
          Política de modelos inválida ou ausente: orçamento indisponível. {pol.erros.join(' ')}
          <Recarregar />
        </div>
      </>
    );
  }
  const cfg = gateConfigFromPolicy(pol.policy);
  const agora = new Date();
  // mês sem teto (decisão do dono, 21/12/2026): os limites da configuração viram um número gigante; a tela diz "sem teto" no lugar
  const semTeto = isUncappedMonth(monthKey(agora));
  const limite = (micro: number) => (semTeto && micro > 0 ? 'sem teto' : usd(micro));
  const deps = getDeps();
  let snap: Awaited<ReturnType<typeof readMonthSnapshot>> | null = null;
  let falha: string | null = deps ? null : 'Banco de dados não configurado: o consumo do mês não pode ser lido.';
  if (deps) {
    try {
      snap = await readMonthSnapshot(deps.db as unknown as SqlDatabase, monthKey(agora));
    } catch {
      falha = 'Não foi possível ler o ledger de orçamento no banco agora.'; // sem detalhe técnico na tela
    }
  }
  // ritmo do mês: gasto por dia, projeção e custo por matéria publicada (mesmo ledger; falha aqui não derruba a tela)
  let dias: DiaDeCusto[] | null = null; let publicadas: number | null = null;
  if (deps && snap) {
    try { [dias, publicadas] = await Promise.all([custoPorDia(deps.db, agora), publicadasNoMes(deps.db, agora)]); } catch { dias = null; publicadas = null; }
  }
  const proj = snap ? projetar(snap.totalMicro, cfg.capMicro, agora) : null;
  const pct = snap ? Math.min(100, (snap.totalMicro / cfg.capMicro) * 100) : 0;
  const marca = marcaDoMes(agora);
  const { diasNoMes } = diaSP(agora);
  const gasto = (v: number | undefined) => (snap ? usd(v ?? 0) : 'indisponível');
  const provedores = Object.entries(cfg.providerAllocationMicro);
  return (
    <>
      <h1>FinOps</h1>
      <p>
        Orçamento e consumo do mês, no horário de Brasília. {POLITICA_ROTULO}. Chamadas de modelo: <strong>{flagAtiva('modelosHabilitados') ? 'habilitadas' : 'desabilitadas'}</strong>.
      </p>
      {falha && (
        <div className="st-alert err" role="alert">
          Consumo indisponível. {falha}
          <Recarregar />
        </div>
      )}
      <dl className="st-faixa" aria-label="Resumo do mês">
        <div>
          <dt className="st-faixa__r">Teto do mês</dt>
          <dd className="st-faixa__n" data-teto>{semTeto ? 'Sem teto neste mês' : usd(cfg.capMicro)}</dd>
          <dd className="st-faixa__r">Soma de todos os provedores</dd>
        </div>
        <div>
          <dt className="st-faixa__r">Consumo{snap ? ` em ${snap.monthKey.slice(5)}/${snap.monthKey.slice(0, 4)}` : ''}</dt>
          <dd className="st-faixa__n" data-consumo>{gasto(snap?.totalMicro)}</dd>
          {snap ? <dd className="st-faixa__r">{snap.totalMicro === 0 ? 'Sem consumo: nenhuma chamada foi feita.' : `Reservas: ${snap.openReservations} abertas, ${snap.pendingReservations} pendentes`}</dd> : null}
        </div>
        {snap && proj ? (
          <>
            <div>
              <dt className="st-faixa__r">Projeção do mês</dt>
              <dd className="st-faixa__n" data-projecao>{usd(proj.projetadoMicro)}</dd>
              <dd className="st-faixa__r">{semTeto ? 'No ritmo atual de gasto' : proj.diaEstouro ? `Teto atingido por volta do dia ${proj.diaEstouro}/${diasNoMes}` : 'Dentro do teto no ritmo atual'}</dd>
            </div>
            <div>
              <dt className="st-faixa__r">Matérias publicadas</dt>
              <dd className="st-faixa__n" data-publicadas>{publicadas ?? 'indisponível'}</dd>
              <dd className="st-faixa__r">Neste mês</dd>
            </div>
            <div>
              <dt className="st-faixa__r">Custo por matéria</dt>
              <dd className="st-faixa__n" data-custo-materia>{publicadas ? usd(Math.round(snap.totalMicro / publicadas)) : '—'}</dd>
              <dd className="st-faixa__r">Inclui pautas barradas e a varredura do Intelligence</dd>
            </div>
          </>
        ) : null}
      </dl>

      {snap && proj && (
        <section aria-label="Ritmo do mês">
          {semTeto ? (
            <p className="st-hint" data-sem-teto>{marca}% do mês decorrido. Sem teto neste mês: a Fábrica não para por gasto.</p>
          ) : (
            <div className="st-teto">
              <div className="st-teto__trilho">
                <div role="meter" aria-label="Uso do teto mensal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
                  <div className={pct >= 90 ? 'st-teto__uso is-alto' : 'st-teto__uso'} style={{ width: `${pct}%` }} />
                </div>
                <span className="st-teto__mes" style={{ left: `${marca}%` }} aria-hidden="true" />
              </div>
              <p className="st-teto__legenda">
                <span>
                  Uso do teto: <strong>{pct.toFixed(1).replace('.', ',')}%</strong> ({usd(snap.totalMicro)} de {usd(cfg.capMicro)})
                </span>
                <span>O traço marca o ponto do mês: {marca}% decorrido</span>
              </p>
              {proj.diaEstouro ? <p className="st-teto__legenda">Nesse ritmo, a Fábrica para de redigir ao chegar no teto, por volta do dia {proj.diaEstouro}.</p> : null}
            </div>
          )}
          {dias ? <GraficoCustoDiario dias={dias} /> : <p className="st-hint">Gasto por dia indisponível agora.</p>}
        </section>
      )}

      <div className={semTeto ? undefined : 'st-duas st-duas--larga'}>
      <section>
      <h2>Verbas por provedor</h2>
      <QuadroRolavel rotulo="Verbas por provedor">
      <table className="st-table">
        <thead>
          <tr>
            <th scope="col">Provedor</th>
            <th scope="col">Verba</th>
            <th scope="col">Consumido</th>
          </tr>
        </thead>
        <tbody>
          {provedores.map(([p, micro]) => (
            <tr key={p} data-provedor={p}>
              <th scope="row">{p}</th>
              <td>{limite(micro)}</td>
              <td>{gasto(snap?.providerMicro[p])}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">imagens</th>
            <td>{limite(cfg.imageAllocationMicro)}</td>
            <td>—</td>
          </tr>
          <tr>
            <th scope="row">reserva (auditoria e errata)</th>
            <td>{limite(cfg.reserveMicro)}</td>
            <td>{gasto(snap?.reserveMicro)}</td>
          </tr>
          <tr>
            <th scope="row">escalonamento (Opus/Fable, dentro da Anthropic)</th>
            <td>{limite(cfg.escalationSublimitMicro)}</td>
            <td>{gasto(snap?.escalationMicro)}</td>
          </tr>
        </tbody>
      </table>
      </QuadroRolavel>

      </section>
      {semTeto ? null : (
        <section>
          <h2>Degraus de gasto</h2>
          <ul className="st-linhas st-degraus" aria-label="Degraus de gasto">
            <li>Premium e experimentos até <strong>{usd(cfg.ceilingMicro.premium)}</strong></li>
            <li>Não essencial até <strong>{usd(cfg.ceilingMicro.non_essential)}</strong></li>
            <li>Essencial até <strong>{usd(cfg.ceilingMicro.essential)}</strong></li>
            <li>Reserva de auditoria até <strong>{usd(cfg.ceilingMicro.reserve)}</strong></li>
          </ul>
        </section>
      )}
      </div>
      <p className="st-hint">A projeção é linear pelo gasto do mês até agora.</p>
    </>
  );
}
