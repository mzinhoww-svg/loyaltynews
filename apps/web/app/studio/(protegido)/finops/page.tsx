import type { Metadata } from 'next';
import { flagAtiva } from '@/lib/studio/flags';
import { gateConfigFromPolicy, microToUsd, type BudgetGate } from '@ln/modelops';
import { findModule } from '@/lib/studio/modules';
import { POLITICA_ROTULO, carregarPolitica, getPortao } from '@/lib/studio/modelops';
import { requireModule } from '../../_lib/guard';
import { SemRotaBackend } from '../../_components/SemBanco';
import { QuadroRolavel } from '../../_components/QuadroRolavel';
import { Recarregar } from '../../_components/Recarregar';
import { GraficoCustoDiario } from '../../_components/GraficoCustoDiario';
import { getDeps } from '@/app/api/_lib/deps';
import { custoPorDia, diaSP, projetar, publicadasNoMes, type DiaDeCusto } from '@/lib/studio/custo';

export const metadata: Metadata = { title: 'FinOps' };
export const dynamic = 'force-dynamic';

const usd = (micro: number) => `US$ ${microToUsd(micro).toFixed(2)}`;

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
  const portao = getPortao(pol.policy);
  let snap: Awaited<ReturnType<BudgetGate['snapshot']>> | null = null;
  let falha: string | null = portao.ok ? null : portao.motivo;
  if (portao.ok) {
    try {
      snap = await portao.gate.snapshot(new Date());
    } catch {
      falha = 'Não foi possível ler o ledger de orçamento no banco agora.'; // sem detalhe técnico na tela
    }
  }
  // ritmo do mês: gasto por dia, projeção e custo por matéria publicada (mesmo ledger; falha aqui não derruba a tela)
  const agora = new Date();
  let dias: DiaDeCusto[] | null = null; let publicadas: number | null = null;
  const deps = getDeps();
  if (deps && snap) {
    try { [dias, publicadas] = await Promise.all([custoPorDia(deps.db, agora), publicadasNoMes(deps.db, agora)]); } catch { dias = null; publicadas = null; }
  }
  const proj = snap ? projetar(snap.totalMicro, cfg.capMicro, agora) : null;
  const pct = snap ? Math.min(100, (snap.totalMicro / cfg.capMicro) * 100) : 0;
  const { diasNoMes } = diaSP(agora);
  const gasto = (v: number | undefined) => (snap ? usd(v ?? 0) : 'indisponível');
  const provedores = Object.entries(cfg.providerAllocationMicro);
  return (
    <>
      <h1>FinOps</h1>
      <SemRotaBackend o_que="Orçamento e teto vêm da configuração (@ln/modelops); o consumo é o livro-razão do gateway." />
      <p>Orçamento, consumo e degraus do mês (America/Sao_Paulo). Só o admin altera limites; agentes não alteram o teto mensal.</p>
      <div className="st-alert" role="status">
        {POLITICA_ROTULO}. Chamadas de modelo: <strong>{flagAtiva('modelosHabilitados') ? 'habilitadas' : 'desabilitadas'}</strong>.
      </div>
      {falha && (
        <div className="st-alert err" role="alert">
          Consumo indisponível. {falha}
          <Recarregar />
        </div>
      )}
      <div className="st-grid" aria-label="Resumo do mês">
        <section className="st-card" aria-label="Teto mensal">
          <p className="st-hint">Teto mensal agregado</p>
          <p className="st-stat" data-teto>
            {usd(cfg.capMicro)}
          </p>
        </section>
        <section className="st-card" aria-label="Consumo registrado">
          <p className="st-hint">Consumo registrado{snap ? ` (${snap.monthKey})` : ''}</p>
          <p className="st-stat" data-consumo>
            {gasto(snap?.totalMicro)}
          </p>
          <p className="st-hint">Origem: ledger de orçamento do gateway (PostgreSQL). {snap && snap.totalMicro === 0 ? 'Sem consumo: nenhuma chamada foi feita.' : ''}</p>
        </section>
        <section className="st-card" aria-label="Reservas">
          <p className="st-hint">Reservas abertas / pendentes</p>
          <p className="st-stat">
            {snap ? `${snap.openReservations} / ${snap.pendingReservations}` : 'indisponível'}
          </p>
        </section>
      </div>

      {snap && proj && (
        <section aria-label="Ritmo do mês" style={{ marginTop: 16 }}>
          <h2>Ritmo do mês</h2>
          <div className="st-card">
            <p className="st-hint">Uso do teto: <strong>{pct.toFixed(1)}%</strong> ({usd(snap.totalMicro)} de {usd(cfg.capMicro)}); {Math.round(proj.fracaoDecorrida * 100)}% do mês decorrido</p>
            <div role="meter" aria-label="Uso do teto mensal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
              style={{ height: 10, borderRadius: 5, background: 'var(--st-line)', overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', borderRadius: 5, background: pct >= 90 ? 'var(--st-danger)' : 'var(--st-accent)' }} />
            </div>
          </div>
          <div className="st-grid" aria-label="Projeção e custo por matéria">
            <section className="st-card" aria-label="Projeção do mês">
              <p className="st-hint">Projeção até o fim do mês (ritmo atual)</p>
              <p className="st-stat" data-projecao>{usd(proj.projetadoMicro)}</p>
              <p className="st-hint">{proj.diaEstouro ? `⚠ Nesse ritmo, o teto é atingido por volta do dia ${proj.diaEstouro}/${diasNoMes}; a fábrica para de redigir ao chegar nele.` : 'Dentro do teto no ritmo atual.'}</p>
            </section>
            <section className="st-card" aria-label="Matérias publicadas no mês">
              <p className="st-hint">Matérias publicadas no mês</p>
              <p className="st-stat" data-publicadas>{publicadas ?? 'indisponível'}</p>
            </section>
            <section className="st-card" aria-label="Custo por matéria publicada">
              <p className="st-hint">Custo por matéria publicada</p>
              <p className="st-stat" data-custo-materia>{publicadas ? usd(Math.round(snap.totalMicro / publicadas)) : '—'}</p>
              <p className="st-hint">Inclui o gasto com pautas barradas e a varredura do Intelligence.</p>
            </section>
          </div>
          {dias ? <GraficoCustoDiario dias={dias} /> : <p className="st-hint">Gasto por dia indisponível agora.</p>}
        </section>
      )}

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
              <td>{usd(micro)}</td>
              <td>{gasto(snap?.providerMicro[p])}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">imagens</th>
            <td>{usd(cfg.imageAllocationMicro)}</td>
            <td>—</td>
          </tr>
          <tr>
            <th scope="row">reserva (auditoria e errata)</th>
            <td>{usd(cfg.reserveMicro)}</td>
            <td>{gasto(snap?.reserveMicro)}</td>
          </tr>
          <tr>
            <th scope="row">escalonamento (Opus/Fable, dentro da Anthropic)</th>
            <td>{usd(cfg.escalationSublimitMicro)}</td>
            <td>{gasto(snap?.escalationMicro)}</td>
          </tr>
        </tbody>
      </table>
      </QuadroRolavel>

      <h2 style={{ marginTop: 24 }}>Degraus</h2>
      <ul aria-label="Degraus de gasto">
        <li>Premium e experimentos até {usd(cfg.ceilingMicro.premium)}</li>
        <li>Não essencial até {usd(cfg.ceilingMicro.non_essential)}</li>
        <li>Essencial até {usd(cfg.ceilingMicro.essential)}</li>
        <li>Reserva de auditoria até {usd(cfg.ceilingMicro.reserve)}</li>
      </ul>
      <p className="st-hint">A projeção é linear pelo gasto do mês até agora. Kill switch: acionado pelo admin no gateway (não disponível nesta tela).</p>
    </>
  );
}
