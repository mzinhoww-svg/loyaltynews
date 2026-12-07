// Motor do radar: aprende com o histórico de campanhas e com o rótulo do editor, e devolve PROBABILIDADES (com o tamanho da amostra),
// nunca um "sim/não" fixo. Três partes, todas reconstruídas a cada rodada a partir do histórico inteiro (mesma entrada, mesmo modelo:
// dá para auditar; o que muda o modelo é o histórico crescer e o editor rotular):
//  1. Classificador de contra-ataque tático (regressão logística). Começa com pesos que traduzem a leitura de mercado
//     (resposta rápida, "todos os cartões", relâmpago, fora da cadência, bônus que cobre o do rival) e é reajustado pelo rótulo
//     do editor (MAP com prior gaussiano nos pesos iniciais: com poucos rótulos, fica perto da intuição; com muitos, segue os dados).
//  2. Propensão de resposta por par de grupos (Beta-Binomial): "quando a LATAM abre campanha agressiva, a GOL responde em X% das vezes",
//     com a distribuição empírica do atraso (em horas).
//  3. Cadência por grupo (intervalos entre campanhas, dias do mês preferidos), para prever o próximo movimento e medir "surpresa".
import { AIRLINE_GROUPS, type AirlineGroup } from './programs';
import type { Campaign, CampaignKind, TacticalFeedback } from './types';

const H = 3_600_000;
/** Janela em que uma campanha do rival ainda pode ser resposta a um gatilho. */
export const RESPONSE_WINDOW_H = 36;

export const FEATURES = ['bias', 'quick', 'allPartners', 'flash', 'shortValidity', 'outOfCadence', 'coversBonus', 'triggerAggressive', 'drainMechanism', 'exactClock'] as const;
export type Feature = (typeof FEATURES)[number];
export type FeatureVector = Record<Feature, number>;

/** Pesos iniciais (a "intuição" do analista). O rótulo do editor os move. */
export const PRIOR_WEIGHTS: FeatureVector = {
  bias: -3.2, quick: 2.2, allPartners: 1.6, flash: 1.0, shortValidity: 0.8, outOfCadence: 1.0, coversBonus: 0.9, triggerAggressive: 1.2, drainMechanism: 0.7, exactClock: 0.3,
};
const PRIOR_SIGMA2 = 1.0;

export interface PairStats { trigger: AirlineGroup; responder: AirlineGroup; alpha: number; beta: number; lagsH: number[] }
export interface GroupCadence { group: AirlineGroup; gapsH: number[]; dayOfMonth: number[]; kinds: Partial<Record<CampaignKind, number>>; ratePerH: number; count: number; last: string | null }

export interface RadarModel {
  version: 1;
  fittedAt: string;
  weights: FeatureVector;
  feedbackUsed: number;
  pairs: PairStats[];
  cadence: GroupCadence[];
  durationsH: Partial<Record<CampaignKind, number[]>>;
  bonusByKind: Partial<Record<CampaignKind, number[]>>;
}

export interface CounterMove {
  trigger: Campaign;
  response: Campaign;
  lagH: number;
  probability: number;
  features: FeatureVector;
  /** Contribuição de cada sinal (peso × valor), para a tela explicar o porquê. */
  why: Array<{ feature: Feature; contribution: number }>;
  label: boolean | null;
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));
const dot = (w: FeatureVector, x: FeatureVector): number => FEATURES.reduce((s, f) => s + w[f] * x[f], 0);
const lagOf = (a: Campaign, b: Campaign): number => (Date.parse(b.firstSeenAt) - Date.parse(a.firstSeenAt)) / H;

function percentile(sample: number[], v: number): number {
  if (!sample.length) return 0.5;
  const below = sample.filter((x) => x < v).length, eq = sample.filter((x) => x === v).length;
  return (below + eq / 2) / sample.length;
}

/** Quão agressiva é a campanha frente ao histórico do mesmo tipo (0..1). Sem histórico: régua fixa (≥ 80% = agressiva). */
export function aggressiveness(c: Campaign, bonusByKind: RadarModel['bonusByKind']): number {
  if (c.bonusPct === null) return c.kind === 'transfer_bonus' || c.kind === 'points_purchase' ? 0.4 : 0.2;
  const sample = bonusByKind[c.kind] ?? [];
  if (sample.length < 5) return Math.min(1, Math.max(0, (c.bonusPct - 30) / 70));
  return percentile(sample, c.bonusPct);
}

const isDrain = (k: CampaignKind): boolean => k === 'transfer_bonus' || k === 'points_purchase';

function features(a: Campaign, b: Campaign, m: Pick<RadarModel, 'cadence' | 'bonusByKind'>): FeatureVector {
  const lag = lagOf(a, b);
  const cad = m.cadence.find((c) => c.group === b.beneficiary);
  const chance = cad ? 1 - Math.exp(-cad.ratePerH * Math.max(lag, 0.5)) : 0.5;
  const validH = b.validTo ? (Date.parse(b.validTo) - Date.parse(b.firstSeenAt)) / H : null;
  const covers = a.bonusPct && b.bonusPct ? Math.min(1, b.bonusPct / a.bonusPct) : 0;
  return {
    bias: 1,
    quick: Math.exp(-lag / 8),
    allPartners: b.allPartners ? 1 : 0,
    flash: b.flash ? 1 : 0,
    shortValidity: validH !== null && validH <= 72 ? 1 : 0,
    outOfCadence: 1 - chance,
    coversBonus: covers,
    triggerAggressive: aggressiveness(a, m.bonusByKind),
    drainMechanism: isDrain(a.kind) && isDrain(b.kind) ? 1 : 0,
    exactClock: a.firstSeenPrecision === 'exact' && b.firstSeenPrecision === 'exact' ? 1 : 0,
  };
}

/** Pares candidatos: B de outro grupo aéreo, publicada depois de A, dentro da janela. */
export function candidatePairs(campaigns: Campaign[]): Array<[Campaign, Campaign]> {
  const out: Array<[Campaign, Campaign]> = [];
  const byTime = [...campaigns].filter((c) => c.beneficiary).sort((x, y) => x.firstSeenAt.localeCompare(y.firstSeenAt));
  for (let i = 0; i < byTime.length; i++) {
    const a = byTime[i]!;
    for (let j = i + 1; j < byTime.length; j++) {
      const b = byTime[j]!;
      const lag = lagOf(a, b);
      if (lag > RESPONSE_WINDOW_H) break;
      // mesmo instante só conta com hora exata nos dois; "só o dia" não prova ordem
      if (lag <= 0 && !(a.firstSeenPrecision === 'exact' && b.firstSeenPrecision === 'exact')) continue;
      if (b.beneficiary !== a.beneficiary) out.push([a, b]);
    }
  }
  return out;
}

function fitWeights(examples: Array<{ x: FeatureVector; y: number }>): FeatureVector {
  const w: FeatureVector = { ...PRIOR_WEIGHTS };
  if (!examples.length) return w;
  const lr = 0.1;
  for (let it = 0; it < 400; it++) {
    const g = Object.fromEntries(FEATURES.map((f) => [f, (w[f] - PRIOR_WEIGHTS[f]) / PRIOR_SIGMA2])) as FeatureVector;
    for (const { x, y } of examples) {
      const err = sigmoid(dot(w, x)) - y;
      for (const f of FEATURES) g[f] += err * x[f];
    }
    for (const f of FEATURES) w[f] -= (lr * g[f]) / Math.max(1, examples.length / 10);
  }
  for (const f of FEATURES) w[f] = Number(w[f].toFixed(4));
  return w;
}

function fitCadence(campaigns: Campaign[], now: string): GroupCadence[] {
  return AIRLINE_GROUPS.map((group) => {
    const cs = campaigns.filter((c) => c.beneficiary === group).sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt));
    const gapsH: number[] = [];
    for (let i = 1; i < cs.length; i++) gapsH.push(lagOf(cs[i - 1]!, cs[i]!));
    const dayOfMonth = Array.from({ length: 31 }, () => 0);
    const kinds: GroupCadence['kinds'] = {};
    for (const c of cs) {
      dayOfMonth[new Date(Date.parse(c.firstSeenAt) - 3 * H).getUTCDate() - 1]! += 1;
      kinds[c.kind] = (kinds[c.kind] ?? 0) + 1;
    }
    const spanH = cs.length ? Math.max(24 * 7, (Date.parse(now) - Date.parse(cs[0]!.firstSeenAt)) / H) : 0;
    // taxa com prior fraco (1 campanha a cada 10 dias) para não zerar com pouco histórico
    const ratePerH = (cs.length + 1) / (spanH + 240);
    return { group, gapsH, dayOfMonth, kinds, ratePerH, count: cs.length, last: cs.at(-1)?.firstSeenAt ?? null };
  });
}

export function fitModel(campaigns: Campaign[], feedback: TacticalFeedback[], now: string): RadarModel {
  const bonusByKind: RadarModel['bonusByKind'] = {};
  const durationsH: RadarModel['durationsH'] = {};
  for (const c of campaigns) {
    if (c.bonusPct !== null) (bonusByKind[c.kind] ??= []).push(c.bonusPct);
    if (c.validTo) (durationsH[c.kind] ??= []).push((Date.parse(c.validTo) - Date.parse(c.firstSeenAt)) / H);
  }
  const cadence = fitCadence(campaigns, now);
  const base = { cadence, bonusByKind };

  // 1. pesos: só os pares que o editor rotulou
  const byId = new Map(campaigns.map((c) => [c.id, c]));
  const latest = new Map<string, TacticalFeedback>();
  for (const f of [...feedback].sort((a, b) => a.at.localeCompare(b.at))) latest.set(`${f.triggerId}>${f.responseId}`, f);
  const examples: Array<{ x: FeatureVector; y: number }> = [];
  for (const f of latest.values()) {
    const a = byId.get(f.triggerId), b = byId.get(f.responseId);
    if (a && b) examples.push({ x: features(a, b, base), y: f.tactical ? 1 : 0 });
  }
  const weights = fitWeights(examples);

  // 2. propensão por par: para cada gatilho agressivo, o rival respondeu (classificador ≥ 0,5) dentro da janela?
  const pairs: PairStats[] = [];
  const pairsList = candidatePairs(campaigns);
  for (const trigger of AIRLINE_GROUPS) for (const responder of AIRLINE_GROUPS) {
    if (trigger === responder) continue;
    const st: PairStats = { trigger, responder, alpha: 1, beta: 2, lagsH: [] };
    const triggers = campaigns.filter((c) => c.beneficiary === trigger && aggressiveness(c, bonusByKind) >= 0.6 && Date.parse(now) - Date.parse(c.firstSeenAt) >= RESPONSE_WINDOW_H * H);
    for (const a of triggers) {
      const resp = pairsList
        .filter(([x, y]) => x.id === a.id && y.beneficiary === responder)
        .map(([x, y]) => ({ y, p: labelOr(latest, x, y) ?? sigmoid(dot(weights, features(x, y, base))) }))
        .filter((r) => r.p >= 0.5)
        .sort((r1, r2) => r1.y.firstSeenAt.localeCompare(r2.y.firstSeenAt))[0];
      if (resp) { st.alpha += 1; st.lagsH.push(Number(lagOf(a, resp.y).toFixed(2))); } else st.beta += 1;
    }
    pairs.push(st);
  }
  return { version: 1, fittedAt: now, weights, feedbackUsed: examples.length, pairs, cadence, durationsH, bonusByKind };
}

function labelOr(latest: Map<string, TacticalFeedback>, a: Campaign, b: Campaign): number | null {
  const f = latest.get(`${a.id}>${b.id}`);
  return f ? (f.tactical ? 1 : 0) : null;
}

/** Contra-ataques prováveis no histórico (para a lista do radar e para o editor rotular). */
export function detectCounterMoves(campaigns: Campaign[], model: RadarModel, feedback: TacticalFeedback[] = [], minProbability = 0.35): CounterMove[] {
  const latest = new Map(feedback.map((f) => [`${f.triggerId}>${f.responseId}`, f.tactical]));
  const out: CounterMove[] = [];
  for (const [a, b] of candidatePairs(campaigns)) {
    const x = features(a, b, model);
    const p = sigmoid(dot(model.weights, x));
    const label = latest.get(`${a.id}>${b.id}`) ?? null;
    if (p < minProbability && label !== true) continue;
    const why = FEATURES.filter((f) => f !== 'bias').map((f) => ({ feature: f, contribution: Number((model.weights[f] * x[f]).toFixed(3)) }))
      .filter((w) => w.contribution !== 0).sort((u, v) => Math.abs(v.contribution) - Math.abs(u.contribution));
    out.push({ trigger: a, response: b, lagH: Number(lagOf(a, b).toFixed(2)), probability: Number(p.toFixed(3)), features: x, why, label });
  }
  // uma resposta fica com o gatilho mais provável
  const best = new Map<string, CounterMove>();
  for (const cm of out) {
    const cur = best.get(cm.response.id);
    if (!cur || cm.probability > cur.probability) best.set(cm.response.id, cm);
  }
  return [...best.values()].sort((u, v) => v.response.firstSeenAt.localeCompare(u.response.firstSeenAt));
}

/** Rótulo de confiança pelo tamanho da amostra (o radar mostra junto com a probabilidade). */
export const confidenceLabel = (n: number): 'baixa' | 'média' | 'alta' => (n >= 15 ? 'alta' : n >= 5 ? 'média' : 'baixa');

const DEFAULT_LAGS_H = [2, 4, 6, 10, 24];
const ecdf = (sample: number[], v: number): number => (sample.length ? sample.filter((x) => x <= v).length / sample.length : 0);
const quantile = (sample: number[], q: number): number => {
  const s = [...sample].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))] ?? 0;
};

export interface ResponseForecast {
  kind: 'response';
  trigger: Campaign;
  responder: AirlineGroup;
  /** Chance de o rival responder no que resta da janela, dado que ainda não respondeu. */
  probability: number;
  /** Faixa provável (ISO) da resposta, a partir dos atrasos observados. */
  likelyFrom: string;
  likelyTo: string;
  sampleSize: number;
  confidence: 'baixa' | 'média' | 'alta';
}

export interface NextMoveForecast {
  kind: 'next_move';
  group: AirlineGroup;
  /** Chance de o grupo lançar alguma campanha nos próximos `horizonDays`. */
  probability: number;
  horizonDays: number;
  likelyKind: CampaignKind | null;
  /** Dias do mês em que o grupo mais costuma lançar. */
  preferredDays: number[];
  sampleSize: number;
  confidence: 'baixa' | 'média' | 'alta';
}

export function forecast(campaigns: Campaign[], model: RadarModel, now: string, horizonDays = 7): Array<ResponseForecast | NextMoveForecast> {
  const t = Date.parse(now);
  const out: Array<ResponseForecast | NextMoveForecast> = [];
  // 1. gatilhos agressivos ainda dentro da janela, sem resposta do rival
  const pairs = candidatePairs(campaigns);
  for (const a of campaigns) {
    if (!a.beneficiary) continue;
    const elapsed = (t - Date.parse(a.firstSeenAt)) / H;
    if (elapsed < 0 || elapsed > RESPONSE_WINDOW_H || aggressiveness(a, model.bonusByKind) < 0.6) continue;
    for (const st of model.pairs.filter((p) => p.trigger === a.beneficiary)) {
      const answered = pairs.some(([x, y]) => x.id === a.id && y.beneficiary === st.responder && Date.parse(y.firstSeenAt) <= t
        && sigmoid(dot(model.weights, features(x, y, model))) >= 0.5);
      if (answered) continue;
      const p = st.alpha / (st.alpha + st.beta);
      const lags = st.lagsH.length >= 3 ? st.lagsH : [...st.lagsH, ...DEFAULT_LAGS_H];
      const F = ecdf(lags, elapsed);
      const pRemaining = (p * (1 - F)) / (1 - p * F);
      const future = lags.filter((l) => l > elapsed);
      const from = future.length ? quantile(future, 0.25) : elapsed;
      const to = future.length ? quantile(future, 0.75) : RESPONSE_WINDOW_H;
      const n = st.alpha + st.beta - 3;
      out.push({
        kind: 'response', trigger: a, responder: st.responder, probability: Number(pRemaining.toFixed(3)),
        likelyFrom: new Date(Date.parse(a.firstSeenAt) + from * H).toISOString(), likelyTo: new Date(Date.parse(a.firstSeenAt) + to * H).toISOString(),
        sampleSize: n, confidence: confidenceLabel(n),
      });
    }
  }
  // 2. próximo movimento de cada grupo (hazard empírico dos intervalos entre campanhas, com a taxa média como prior)
  for (const cad of model.cadence) {
    const since = cad.last ? (t - Date.parse(cad.last)) / H : 0;
    const horizon = horizonDays * 24;
    const poisson = 1 - Math.exp(-cad.ratePerH * horizon);
    let p = poisson;
    const survivors = cad.gapsH.filter((g) => g > since);
    if (cad.gapsH.length >= 3 && survivors.length) {
      const empirical = survivors.filter((g) => g <= since + horizon).length / survivors.length;
      const wEmp = cad.gapsH.length / (cad.gapsH.length + 5);
      p = wEmp * empirical + (1 - wEmp) * poisson;
    }
    const kinds = Object.entries(cad.kinds).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0));
    const preferredDays = cad.dayOfMonth.map((n, i) => ({ d: i + 1, n })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n || x.d - y.d).slice(0, 3).map((x) => x.d);
    out.push({
      kind: 'next_move', group: cad.group, probability: Number(p.toFixed(3)), horizonDays,
      likelyKind: (kinds[0]?.[0] as CampaignKind | undefined) ?? null, preferredDays, sampleSize: cad.count, confidence: confidenceLabel(cad.count),
    });
  }
  return out;
}
