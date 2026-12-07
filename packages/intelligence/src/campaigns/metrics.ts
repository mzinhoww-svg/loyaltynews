// Métricas de desempenho do radar: é o que mostra se o motor está acertando (e o que sustenta vendê-lo depois).
//  - Cobertura da coleta: leituras, campanhas, fontes, quantas com hora exata e quantas confirmadas pela página oficial.
//  - Precisão do contra-ataque: dos pares que o editor rotulou, quantos o motor apontou (≥ 0,5) e quantos estavam certos.
//  - Previsão de resposta, testada contra o passado (backtest sem olhar o futuro): para cada gatilho agressivo já encerrado, o modelo é
//    reajustado só com o que existia antes dele, a probabilidade prevista é comparada com o que aconteceu (Brier: 0 = perfeito, 0,25 = moeda).
import { aggressiveness, candidatePairs, detectCounterMoves, fitModel, RESPONSE_WINDOW_H, type CounterMove } from './model';
import { AIRLINE_GROUPS } from './programs';
import type { Campaign, CampaignSignal, TacticalFeedback } from './types';

export interface RadarMetrics {
  coleta: { leituras: number; campanhas: number; fontes: number; horaExata: number; confirmadasOficial: number };
  contraAtaque: { rotulados: number; confirmados: number; descartados: number; precisao: number | null; revocacao: number | null };
  previsao: { avaliadas: number; brier: number | null; acertos: number | null; baseRate: number | null };
}

const H = 3_600_000;

export function radarMetrics(signals: CampaignSignal[], campaigns: Campaign[], counters: CounterMove[], feedback: TacticalFeedback[], now: string): RadarMetrics {
  const latest = new Map<string, boolean>();
  for (const f of [...feedback].sort((a, b) => a.at.localeCompare(b.at))) latest.set(`${f.triggerId}>${f.responseId}`, f.tactical);
  const flagged = new Set(counters.filter((c) => c.probability >= 0.5).map((c) => `${c.trigger.id}>${c.response.id}`));
  let tp = 0, fp = 0, fn = 0;
  for (const [k, v] of latest) {
    if (flagged.has(k) && v) tp++;
    else if (flagged.has(k) && !v) fp++;
    else if (!flagged.has(k) && v) fn++;
  }
  const confirmados = [...latest.values()].filter(Boolean).length;

  // backtest: só gatilhos cuja janela já fechou
  const t = Date.parse(now);
  const sorted = [...campaigns].sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt));
  const pairs = candidatePairs(campaigns);
  const evals: Array<{ p: number; y: number }> = [];
  // custo: cada gatilho reajusta o modelo; fica nos 40 gatilhos mais recentes
  const triggers = sorted.filter((c) => c.beneficiary && t - Date.parse(c.firstSeenAt) >= RESPONSE_WINDOW_H * H).slice(-40);
  for (const a of triggers) {
    const past = sorted.filter((c) => c.firstSeenAt < a.firstSeenAt);
    if (past.length < 5) continue;
    const m = fitModel(past, feedback.filter((f) => f.at < a.firstSeenAt), a.firstSeenAt);
    if (aggressiveness(a, m.bonusByKind) < 0.6) continue;
    const full = fitModel(sorted.filter((c) => Date.parse(c.firstSeenAt) <= Date.parse(a.firstSeenAt) + RESPONSE_WINDOW_H * H), feedback, now);
    const answers = detectCounterMoves(sorted, full, feedback, 0.5).filter((cm) => cm.trigger.id === a.id);
    for (const responder of AIRLINE_GROUPS) {
      if (responder === a.beneficiary) continue;
      const st = m.pairs.find((p) => p.trigger === a.beneficiary && p.responder === responder)!;
      const p = st.alpha / (st.alpha + st.beta);
      const y = answers.some((cm) => cm.response.beneficiary === responder) || pairs.some(([x, r]) => x.id === a.id && r.beneficiary === responder && latest.get(`${x.id}>${r.id}`) === true) ? 1 : 0;
      evals.push({ p, y });
    }
  }
  const n = evals.length;
  return {
    coleta: {
      leituras: signals.length, campanhas: campaigns.length, fontes: new Set(signals.map((s) => s.sourceId)).size,
      horaExata: campaigns.filter((c) => c.firstSeenPrecision === 'exact').length, confirmadasOficial: campaigns.filter((c) => c.officialConfirmed).length,
    },
    contraAtaque: {
      rotulados: latest.size, confirmados, descartados: latest.size - confirmados,
      precisao: tp + fp ? Number((tp / (tp + fp)).toFixed(3)) : null, revocacao: tp + fn ? Number((tp / (tp + fn)).toFixed(3)) : null,
    },
    previsao: {
      avaliadas: n,
      brier: n ? Number((evals.reduce((s, e) => s + (e.p - e.y) ** 2, 0) / n).toFixed(3)) : null,
      acertos: n ? Number((evals.filter((e) => (e.p >= 0.5 ? 1 : 0) === e.y).length / n).toFixed(3)) : null,
      baseRate: n ? Number((evals.filter((e) => e.y === 1).length / n).toFixed(3)) : null,
    },
  };
}
