// Montagem do radar: agenda do mês (campanhas plotadas por dia e por grupo aéreo), principais notícias, contra-ataques e previsões.
// Funções puras: a tela do Studio e a newsletter só formatam o que sai daqui.
import { brtDay, brtTime, extractSignals, type CampaignExtractor } from './extract';
import { clusterSignals } from './cluster';
import { detectCounterMoves, fitModel, forecast, type CounterMove, type NextMoveForecast, type RadarModel, type ResponseForecast } from './model';
import { aggressiveness } from './model';
import { radarMetrics, type RadarMetrics } from './metrics';
import { AIRLINE_PROGRAMS, LANE_LABEL, LANES, TRANSFER_ORIGINS, laneOf, type AirlineGroup, type Lane } from './programs';
import type { Campaign, CampaignSignal, CollectedItem, TacticalFeedback } from './types';

const DAY = 86_400_000;
/** Sem data de fim declarada, a barra vai até a duração típica do tipo (mediana do histórico) ou 3 dias, marcada como estimada. */
const DEFAULT_DURATION_H = 72;

export interface CalendarBar {
  campaignId: string;
  label: string;
  lane: Lane;
  startDay: string;
  endDay: string;
  endEstimated: boolean;
  firstSeen: string;
  firstSeenTime: string | null;
  bonusPct: number | null;
  tactical: { probability: number; triggerId: string } | null;
  officialConfirmed: boolean;
  sources: number;
}

export interface MonthCalendar {
  month: string; // YYYY-MM
  days: string[];
  lanes: Array<{ lane: Lane; label: string; bars: CalendarBar[] }>;
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

export function monthCalendar(campaigns: Campaign[], month: string, model: RadarModel, counters: CounterMove[] = []): MonthCalendar {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const nDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days = Array.from({ length: nDays }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const first = days[0]!, last = days.at(-1)!;
  const tacticalBy = new Map(counters.map((c) => [c.response.id, c]));
  const bars: CalendarBar[] = [];
  for (const c of campaigns) {
    const start = brtDay(c.validFrom ?? c.firstSeenAt);
    let endIso = c.validTo, estimated = false;
    if (!endIso) {
      const dur = median(model.durationsH[c.kind] ?? []) ?? DEFAULT_DURATION_H;
      endIso = new Date(Date.parse(c.firstSeenAt) + (c.flash ? Math.min(dur, 24) : dur) * 3_600_000).toISOString();
      estimated = true;
    }
    const end = brtDay(endIso);
    if (end < first || start > last) continue;
    const cm = tacticalBy.get(c.id);
    bars.push({
      campaignId: c.id, label: c.label, lane: laneOf(c.beneficiary, c.origin, c.destination),
      startDay: start < first ? first : start, endDay: end > last ? last : end, endEstimated: estimated,
      firstSeen: c.firstSeenAt, firstSeenTime: c.firstSeenPrecision === 'exact' ? brtTime(c.firstSeenAt) : null,
      bonusPct: c.bonusPct, tactical: cm ? { probability: cm.probability, triggerId: cm.trigger.id } : null,
      officialConfirmed: c.officialConfirmed, sources: new Set(c.signals.map((s) => s.sourceId)).size,
    });
  }
  return {
    month, days,
    lanes: LANES.map((l) => ({ lane: l, label: LANE_LABEL[l], bars: bars.filter((b) => b.lane === l).sort((a, b) => a.firstSeen.localeCompare(b.firstSeen)) })),
  };
}

/** Relevância de uma campanha para a lista de "principais": bônus, confirmação oficial, repercussão e, sobretudo, ser contra-ataque. */
export function campaignScore(c: Campaign, counter?: CounterMove): number {
  const sources = new Set(c.signals.map((s) => s.sourceId)).size;
  return (c.bonusPct ?? 30) / 100 + (c.officialConfirmed ? 0.3 : 0) + Math.min(sources, 5) * 0.15 + (counter ? counter.probability : 0) + (c.allPartners ? 0.2 : 0);
}

/**
 * Vigência num dia (BRT): `ativa` = término declarado ≥ dia; `vencida`; `nc` = sem término declarado ("(n/c)" no radar da LATAM:
 * aparece, mas não serve de referência competitiva ativa). Fonte velha (publicada há mais de 45 dias) sem término também é `nc`.
 */
export type Vigencia = 'ativa' | 'vencida' | 'nc' | 'futura';
export function vigenciaOn(c: Campaign, day: string): Vigencia {
  const start = brtDay(c.validFrom ?? c.firstSeenAt);
  if (start > day) return 'futura';
  if (!c.validTo) return 'nc';
  return brtDay(c.validTo) >= day ? 'ativa' : 'vencida';
}

/** Nível de ameaça do ponto de vista de um programa (como no radar da LATAM). Sem ponto de vista, mede só a intensidade. */
export type Ameaca = 'propria' | 'baixa' | 'media' | 'alta' | 'critica';
export function threatOf(c: Campaign, model: RadarModel, perspective: AirlineGroup | null, counter?: CounterMove): Ameaca {
  if (perspective && c.beneficiary === perspective) return 'propria';
  let s = aggressiveness(c, model.bonusByKind) * 0.6 + (c.allPartners ? 0.15 : 0) + (c.officialConfirmed ? 0.05 : 0);
  // contra-ataque dirigido a quem olha pesa mais
  if (counter && (!perspective || counter.trigger.beneficiary === perspective)) s += counter.probability * 0.4;
  if (!c.beneficiary) s *= 0.6;
  return s >= 0.8 ? 'critica' : s >= 0.6 ? 'alta' : s >= 0.35 ? 'media' : 'baixa';
}

/**
 * Cobertura das transferências (12 origens × 3 programas). O radar não "varre" nada sozinho: ele lê o que a coleta trouxe. Por isso um
 * cruzamento sem campanha é `nao_vista` (lacuna explícita), nunca "sem oferta": afirmar zero exige checar a fonte oficial.
 */
export interface CoverageCell { program: string; origin: string; state: 'ativa' | 'nc' | 'nao_vista'; campaignIds: string[] }
export function transferCoverage(campaigns: Campaign[], day: string): CoverageCell[] {
  const out: CoverageCell[] = [];
  for (const program of AIRLINE_PROGRAMS) for (const origin of TRANSFER_ORIGINS) {
    const hits = campaigns.filter((c) => c.kind === 'transfer_bonus' && c.destination === program && (c.origin === origin || (c.allPartners && c.origin === null)))
      .map((c) => ({ c, v: vigenciaOn(c, day) })).filter((x) => x.v === 'ativa' || x.v === 'nc');
    const state = hits.some((h) => h.v === 'ativa') ? 'ativa' : hits.length ? 'nc' : 'nao_vista';
    out.push({ program, origin, state, campaignIds: hits.map((h) => h.c.id) });
  }
  return out;
}

export interface RadarReport {
  generatedAt: string;
  month: string;
  model: RadarModel;
  campaigns: Campaign[];
  top: Array<{ campaign: Campaign; score: number }>;
  calendar: MonthCalendar;
  counterMoves: CounterMove[];
  forecasts: Array<ResponseForecast | NextMoveForecast>;
  /** Campanhas vigentes hoje (ou sem término declarado), com o nível de ameaça. */
  today: Array<{ campaign: Campaign; vigencia: Vigencia; ameaca: Ameaca }>;
  coverage: CoverageCell[];
  metrics: RadarMetrics;
}

export interface RadarInput {
  items: CollectedItem[];
  feedback?: TacticalFeedback[];
  now: string;
  month?: string;
  extractor?: CampaignExtractor;
  topN?: number;
  /** Ponto de vista para o nível de ameaça (ex.: 'latam' para o radar da LATAM Pass). Ausente = visão neutra do portal. */
  perspective?: AirlineGroup | null;
}

export function buildRadar(input: RadarInput): RadarReport {
  return buildRadarFromSignals({ ...input, signals: extractSignals(input.items, input.extractor) });
}

/** Mesmo radar, a partir de leituras já extraídas (o histórico guardado no banco). */
export function buildRadarFromSignals(input: Omit<RadarInput, 'items' | 'extractor'> & { signals: CampaignSignal[] }): RadarReport {
  const feedback = input.feedback ?? [];
  const campaigns = clusterSignals(input.signals);
  const model = fitModel(campaigns, feedback, input.now);
  const counterMoves = detectCounterMoves(campaigns, model, feedback);
  const month = input.month ?? brtDay(input.now).slice(0, 7);
  const calendar = monthCalendar(campaigns, month, model, counterMoves);
  const counterBy = new Map(counterMoves.map((c) => [c.response.id, c]));
  const recent = campaigns.filter((c) => Date.parse(input.now) - Date.parse(c.firstSeenAt) <= 7 * DAY && Date.parse(c.firstSeenAt) <= Date.parse(input.now));
  const top = recent.map((c) => ({ campaign: c, score: Number(campaignScore(c, counterBy.get(c.id)).toFixed(3)) }))
    .sort((a, b) => b.score - a.score).slice(0, input.topN ?? 10);
  const day = brtDay(input.now);
  const today = campaigns.map((c) => ({ campaign: c, vigencia: vigenciaOn(c, day) }))
    .filter((x) => x.vigencia === 'ativa' || (x.vigencia === 'nc' && Date.parse(input.now) - Date.parse(x.campaign.lastSeenAt) <= 3 * DAY))
    .map((x) => ({ ...x, ameaca: threatOf(x.campaign, model, input.perspective ?? null, counterBy.get(x.campaign.id)) }));
  return { generatedAt: input.now, month, model, campaigns, top, calendar, counterMoves, forecasts: forecast(campaigns, model, input.now), today, coverage: transferCoverage(campaigns, day),
    metrics: radarMetrics(input.signals, campaigns, counterMoves, feedback, input.now) };
}
