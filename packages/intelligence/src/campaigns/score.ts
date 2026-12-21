// Nota da oferta (produto 9 do roadmap do Intelligence) e situação da campanha. Puro, sem modelo: compara o bônus com o histórico do
// MESMO par (tipo + origem + destino) nos 12 meses anteriores ao início da campanha e soma pesos pequenos por "todos os cartões",
// relâmpago e duração. Toda nota sai com o tamanho da amostra; com menos de 3 campanhas anteriores no par, a nota usa a escala
// absoluta do tipo e o selo fica "sem histórico". Versão da metodologia em SCORE_VERSION: mudar a regra = mudar a versão.
import { diaSP } from './previsao';
import type { Campaign, CampaignKind } from './types';

export const SCORE_VERSION = 'nota-v0';
const DAY = 86_400_000;
const YEAR = 365 * DAY;
export const MIN_SAMPLE = 3;

/** Escala absoluta por tipo, para par sem histórico: bônus que vale nota 60 (o teto da parte do bônus). */
const ABS_TOP: Partial<Record<CampaignKind, number>> = { transfer_bonus: 100, points_purchase: 100, accrual: 200, club: 100, award_sale: 50 };

export type ScoreBadge = 'recorde_12m' | 'acima_da_media' | 'na_media' | 'abaixo_da_media' | 'sem_historico';

export interface OfferScore {
  score: number;
  badge: ScoreBadge;
  /** Campanhas anteriores do mesmo par nos 12 meses (o que a nota compara). */
  sample: number;
  /** Média e maior bônus do par nos 12 meses anteriores (null sem amostra). */
  pairMean: number | null;
  pairMax: number | null;
  version: string;
}

export type CampaignStatus = 'vigente' | 'vigente_estimada' | 'encerrada';

/**
 * Chave do par usada no histórico. Transferência: tipo + origem ("*" = todos os parceiros, "?" = não informada) + destino.
 * Demais tipos (compra de pontos, clube, resgate, acúmulo): tipo + "*" + o programa (destino, ou a origem quando não há destino). O banco
 * ou a fonte que anunciou não entra na chave desses tipos, porque o rótulo mostra só o programa: chaves diferentes com o mesmo rótulo
 * duplicavam o par na página pública.
 */
export const pairKey = (c: Pick<Campaign, 'kind' | 'origin' | 'destination' | 'allPartners'>): string =>
  c.kind === 'transfer_bonus'
    ? [c.kind, c.origin ?? (c.allPartners ? '*' : '?'), c.destination ?? '?'].join('|')
    : [c.kind, '*', c.destination ?? c.origin ?? '?'].join('|');

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * Nota de 0 a 100 de uma campanha com % de bônus. Campanha sem % não tem nota (null).
 * Partes: bônus diante do par (até 60), recorde em 12 meses (+15), todos os cartões (+10), duração (até +10), relâmpago (+5).
 */
export function offerScore(c: Campaign, all: readonly Campaign[]): OfferScore | null {
  if (c.bonusPct === null) return null;
  const key = pairKey(c);
  const start = Date.parse(c.firstSeenAt);
  const prev = all.filter((o) => o.id !== c.id && o.bonusPct !== null && pairKey(o) === key)
    .filter((o) => { const t = Date.parse(o.firstSeenAt); return t < start && start - t <= YEAR; })
    .map((o) => o.bonusPct!);
  const sample = prev.length;
  const pairMean = sample ? prev.reduce((a, b) => a + b, 0) / sample : null;
  const pairMax = sample ? Math.max(...prev) : null;

  let bonusPart: number;
  let badge: ScoreBadge;
  if (sample >= MIN_SAMPLE) {
    // posição no histórico do par: fração das campanhas anteriores com bônus menor (empate conta meio)
    const below = prev.filter((p) => p < c.bonusPct!).length + prev.filter((p) => p === c.bonusPct).length / 2;
    bonusPart = 60 * (below / sample);
    badge = c.bonusPct > pairMax! ? 'recorde_12m'
      : c.bonusPct > pairMean! * 1.05 ? 'acima_da_media'
        : c.bonusPct < pairMean! * 0.95 ? 'abaixo_da_media' : 'na_media';
  } else {
    bonusPart = 60 * clamp(c.bonusPct / (ABS_TOP[c.kind] ?? 100), 0, 1);
    badge = 'sem_historico';
  }
  const record = sample >= 2 && c.bonusPct > pairMax! ? 15 : 0;
  const days = c.validTo ? Math.max(0, (Date.parse(c.validTo) - start) / DAY) : null;
  const duration = days === null ? 3 : clamp(Math.round(days), 0, 10);
  const score = Math.round(clamp(bonusPart + record + (c.allPartners ? 10 : 0) + duration + (c.flash ? 5 : 0), 0, 100));
  return { score, badge, sample, pairMean: pairMean === null ? null : Math.round(pairMean * 10) / 10, pairMax, version: SCORE_VERSION };
}

/** Duração típica sem data de fim declarada (mesma regra do cronograma: 3 dias). */
export const DEFAULT_DURATION_MS = 3 * DAY;

export function campaignStatus(c: Pick<Campaign, 'firstSeenAt' | 'validTo' | 'flash'>, now: string): CampaignStatus {
  const t = Date.parse(now);
  // vale até o fim do dia declarado em São Paulo, a mesma regra de statusCampanha (nunca um dia a mais)
  if (c.validTo) return diaSP(c.validTo) >= diaSP(now) ? 'vigente' : 'encerrada';
  const end = Date.parse(c.firstSeenAt) + (c.flash ? DAY : DEFAULT_DURATION_MS);
  return end > t ? 'vigente_estimada' : 'encerrada';
}

/**
 * Situação de uma campanha GRAVADA, na hora da leitura: o prazo vence entre uma consolidação e outra (e continua gravado como vigente se o
 * worker parar). Toda leitura passa por aqui, para nenhuma página mostrar oferta vencida.
 */
export function situacaoAgora(c: { status: CampaignStatus; validTo: string | null }, now: string | Date): CampaignStatus {
  return c.status !== 'encerrada' && c.validTo && diaSP(c.validTo) < diaSP(now) ? 'encerrada' : c.status;
}

/** Leituras retroativas (carga de arquivos públicos) usam fonte com este prefixo. */
export const RETRO_SOURCE_PREFIX = 'retro:';
export const isRetroactive = (c: Pick<Campaign, 'signals'>): boolean => c.signals.length > 0 && c.signals.every((s) => s.sourceId.startsWith(RETRO_SOURCE_PREFIX));
