// Produtos da Fase 1 do Intelligence calculados sobre as campanhas consolidadas (loyalty_campaigns). Puro, sem modelo e sem rede:
//  - histórico por par (produto 1): cada bônus do par, média e maior em 12 meses, bônus atual diante da média;
//  - próximo bônus provável (produto 10): chance de novo bônus no par nos próximos 30 dias, pela frequência observada (Poisson), com
//    a amostra e a faixa pública (baixa, média, alta);
//  - índice de agressividade (produto 2): soma das notas das ofertas de cada programa na semana, em 0 a 100 diante da maior semana
//    das últimas 12 (todas as semanas e programas), com os componentes;
//  - mapa de parcerias (produto 3): quem transfere para quem, quantas campanhas em 12 meses, último bônus e o que mudou no mês.
// Cada saída traz a versão da metodologia; mudar a regra = mudar a versão.
import { programById } from './programs';
import type { CampaignKind } from './types';
import { pairKey } from './score';
import { previsao, type CampanhaParaPrevisao, type Previsao } from './previsao';

export const PRODUCTS_VERSION = 'produtos-v1';
const DAY = 86_400_000;
const YEAR = 365 * DAY;
const BRT = -3 * 3_600_000;

/** Campanha como está gravada (só o que os produtos usam). */
export interface StoredCampaign {
  id: string;
  pairKey: string;
  kind: CampaignKind;
  origin: string | null;
  destination: string | null;
  bonusPct: number | null;
  allPartners: boolean;
  flash: boolean;
  firstSeenAt: string;
  /** Início declarado pela fonte, quando houver (a previsão conta deste, igual em /campanhas e /indicadores). */
  startsAt?: string | null;
  validTo: string | null;
  status: 'vigente' | 'vigente_estimada' | 'encerrada';
  score: number | null;
  scoreBadge: string | null;
  retroactive: boolean;
  officialConfirmed: boolean;
  label: string;
  firstUrl: string;
}

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const round1 = (n: number) => Math.round(n * 10) / 10;
export const programName = (id: string | null): string => (id === null ? 'todos os parceiros' : programById(id)?.name ?? id);

// ── histórico por par ──────────────────────────────────────────────────────────────

export interface PairSummary {
  pairKey: string;
  kind: CampaignKind;
  origin: string | null;
  destination: string | null;
  label: string;
  count12m: number;
  mean12m: number | null;
  max12m: number | null;
  /** Menor bônus em 12 meses (ausente em fotos gravadas antes de 08/12/2026). */
  min12m?: number | null;
  /** Mediana dos dias entre o início de campanhas seguidas do par em 12 meses (null com menos de 3 campanhas). */
  typicalGapDays?: number | null;
  /** Dias desde o início da última campanha. */
  daysSinceLast?: number | null;
  last: { bonusPct: number | null; firstSeenAt: string; status: StoredCampaign['status'] } | null;
  /** Campanha vigente agora (se houver), com a posição diante da média. */
  current: { id: string; bonusPct: number | null; vsMean: 'acima' | 'na_media' | 'abaixo' | null; score: number | null; until?: string | null; allPartners?: boolean } | null;
  next30d: NextBonus;
  /** Cálculo único do próximo bônus (previsao-v2, LN 2027). Ausente em fotos antigas. */
  previsao?: Previsao;
  retroactiveShare: number;
  /** Todo o histórico do par (desde jan/2022 com o histórico curado): campanhas, bônus médio e maior, e o início da primeira. */
  countAll?: number;
  meanAll?: number | null;
  maxAll?: number | null;
  since?: string | null;
}

export interface NextBonus { probability: number | null; band: 'baixa' | 'media' | 'alta' | null; typicalBonus: number | null; sample: number; spanDays: number }

/** Chave "todos os parceiros" do mesmo destino, para um par de transferência com origem conhecida; null nos demais. */
export function chaveTodosOsParceiros(key: string): string | null {
  const [kind, origem, destino] = key.split('|');
  return kind === 'transfer_bonus' && origem && origem !== '*' && origem !== '?' && destino && destino !== '?' ? `transfer_bonus|*|${destino}` : null;
}

/**
 * Campanhas de uma origem somadas às de "todos os parceiros" do mesmo destino. Uma "todos" que começa a até 4 dias de uma campanha
 * própria do par é a mesma campanha contada duas vezes (uma fonte citou a origem, outra disse todos) e fica de fora.
 */
export function somarTodosOsParceiros(proprias: readonly StoredCampaign[], todos: readonly StoredCampaign[]): StoredCampaign[] {
  const ts = proprias.map((c) => Date.parse(c.firstSeenAt));
  return [...proprias, ...todos.filter((c) => { const t = Date.parse(c.firstSeenAt); return !ts.some((x) => Math.abs(x - t) <= 4 * DAY); })];
}

export const pairLabel = (c: Pick<StoredCampaign, 'kind' | 'origin' | 'destination' | 'allPartners'>): string => {
  const kind = { transfer_bonus: 'Transferência', points_purchase: 'Compra de pontos', club: 'Clube', award_sale: 'Resgate', accrual: 'Acúmulo', other: 'Campanha' }[c.kind];
  const origem = c.origin ? programName(c.origin) : c.allPartners ? 'todos os parceiros' : 'origem não informada';
  const destino = c.destination ? programName(c.destination) : 'destino não informado';
  return c.kind === 'transfer_bonus' ? `${kind}: ${origem} → ${destino}` : `${kind}: ${programName(c.destination ?? c.origin)}`;
};

/**
 * Par que pode ir a público (página, newsletter, Pro): transferência com origem e destino conhecidos (ou "todos os parceiros") e ao menos
 * uma campanha em 12 meses. Par de origem/destino não identificados e os demais tipos (sem percentual comparável) ficam só no Studio.
 */
export const isPublicPair = (p: Pick<PairSummary, 'kind' | 'pairKey' | 'count12m'>): boolean =>
  p.kind === 'transfer_bonus' && p.count12m > 0 && !p.pairKey.split('|').slice(1).includes('?');

/**
 * Próximo bônus provável: taxa = campanhas do par nos últimos 12 meses ÷ dias observados (do primeiro registro do par até hoje, no
 * mínimo 90 e no máximo 365); chance de pelo menos uma em 30 dias = 1 − e^(−taxa × 30). Amostra < 3 = sem número.
 */
export function nextBonus(pair: readonly StoredCampaign[], now: string, horizonDays = 30): NextBonus {
  const t = Date.parse(now);
  const inYear = pair.filter((c) => t - Date.parse(c.firstSeenAt) <= YEAR && Date.parse(c.firstSeenAt) <= t);
  const first = Math.min(...pair.map((c) => Date.parse(c.firstSeenAt)));
  const spanDays = Math.round(Math.min(365, Math.max(90, (t - first) / DAY)));
  const sample = inYear.length;
  const typicalBonus = median(inYear.map((c) => c.bonusPct).filter((b): b is number => b !== null));
  if (sample < 3) return { probability: null, band: null, typicalBonus, sample, spanDays };
  const rate = sample / spanDays;
  const probability = Math.round((1 - Math.exp(-rate * horizonDays)) * 100) / 100;
  return { probability, band: probability < 0.34 ? 'baixa' : probability < 0.67 ? 'media' : 'alta', typicalBonus, sample, spanDays };
}

/** Mediana (em dias) entre inícios de campanhas seguidas; precisa de 3+ campanhas (2+ intervalos). */
export function typicalGap(year: readonly StoredCampaign[]): number | null {
  if (year.length < 3) return null;
  const ts = year.map((c) => Date.parse(c.firstSeenAt)).sort((a, b) => a - b);
  const gaps = ts.slice(1).map((x, i) => (x - ts[i]!) / DAY);
  return Math.max(1, Math.round(median(gaps)!));
}

/** Campanha do motor no formato do cálculo único; descartadas pela redação não contam. */
export const paraPrevisao = (descartadas?: ReadonlySet<string>) => (c: StoredCampaign): CampanhaParaPrevisao => ({
  id: c.id, inicio: c.startsAt ?? c.firstSeenAt, fim: c.validTo, encerrada: c.status === 'encerrada', conta: !descartadas?.has(c.id),
});

export function pairSummaries(all: readonly StoredCampaign[], now: string, descartadas?: ReadonlySet<string>): PairSummary[] {
  const t = Date.parse(now);
  const byPair = new Map<string, StoredCampaign[]>();
  // Agrupa pela chave recalculada (não pela gravada): uma campanha consolidada antes de a regra da chave mudar não abre par duplicado.
  for (const c of all) if (c.kind !== 'other') { const k = pairKey(c); const xs = byPair.get(k); if (xs) xs.push(c); else byPair.set(k, [c]); }
  const out: PairSummary[] = [];
  for (const [pairKey, proprias] of byPair) {
    // transferência de uma origem: campanha "todos os parceiros" do destino também vale para ela
    const todos = chaveTodosOsParceiros(pairKey);
    const cs = todos ? somarTodosOsParceiros(proprias, byPair.get(todos) ?? []) : proprias;
    const sorted = [...cs].sort((a, b) => b.firstSeenAt.localeCompare(a.firstSeenAt));
    const year = sorted.filter((c) => t - Date.parse(c.firstSeenAt) <= YEAR);
    const bonuses = year.map((c) => c.bonusPct).filter((b): b is number => b !== null);
    const mean = bonuses.length ? round1(bonuses.reduce((a, b) => a + b, 0) / bonuses.length) : null;
    const cur = sorted.find((c) => c.status !== 'encerrada') ?? null;
    const head = sorted[0]!;
    const bonusTodos = sorted.map((c) => c.bonusPct).filter((b): b is number => b !== null);
    // a identidade do par vem das campanhas dele, nunca de uma "todos os parceiros" somada (apagava a origem do par)
    const par = proprias.reduce((a, b) => (b.firstSeenAt > a.firstSeenAt ? b : a));
    out.push({
      pairKey, kind: par.kind, origin: par.origin, destination: par.destination, label: pairLabel(par),
      count12m: year.length, mean12m: mean, max12m: bonuses.length ? Math.max(...bonuses) : null, min12m: bonuses.length ? Math.min(...bonuses) : null,
      typicalGapDays: typicalGap(year), daysSinceLast: Math.max(0, Math.floor((t - Date.parse(head.firstSeenAt)) / DAY)),
      last: { bonusPct: head.bonusPct, firstSeenAt: head.firstSeenAt, status: head.status },
      current: cur ? {
        id: cur.id, bonusPct: cur.bonusPct, score: cur.score, until: cur.validTo, allPartners: cur.allPartners,
        vsMean: cur.bonusPct === null || mean === null ? null : cur.bonusPct > mean * 1.05 ? 'acima' : cur.bonusPct < mean * 0.95 ? 'abaixo' : 'na_media',
      } : null,
      next30d: nextBonus(cs, now),
      previsao: previsao(cs.map(paraPrevisao(descartadas)), now),
      retroactiveShare: round1(cs.filter((c) => c.retroactive).length / cs.length),
      countAll: sorted.length, meanAll: bonusTodos.length ? round1(bonusTodos.reduce((a, b) => a + b, 0) / bonusTodos.length) : null,
      maxAll: bonusTodos.length ? Math.max(...bonusTodos) : null, since: sorted.at(-1)!.firstSeenAt,
    });
  }
  return out.sort((a, b) => b.count12m - a.count12m || a.label.localeCompare(b.label));
}

// ── índice de agressividade ────────────────────────────────────────────────────────

/** Semana de São Paulo (segunda-feira, AAAA-MM-DD) de um instante. */
export function brtWeek(iso: string): string {
  const d = new Date(Date.parse(iso) + BRT);
  const dow = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)).toISOString().slice(0, 10);
}

export interface IndexRow {
  program: string;
  name: string;
  index: number;
  sumScores: number;
  campaigns: number;
  meanBonus: number | null;
  allPartners: number;
  flash: number;
  rank: number;
}
export interface AggressivenessIndex { week: string; version: string; base: number; rows: IndexRow[]; weeksObserved: number }

/** Programa "dono" da campanha para o índice: quem recebe (transferência) ou quem faz a campanha. */
const ownerOf = (c: StoredCampaign): string | null => c.destination ?? c.origin;

/** A semana do índice é a última COMPLETA (segunda a domingo): com a semana corrente o ranking zerava toda segunda-feira (21/12/2026). */
export function aggressivenessIndex(all: readonly StoredCampaign[], now: string): AggressivenessIndex {
  const week = brtWeek(new Date(Date.parse(now) - 7 * DAY).toISOString());
  const sums = new Map<string, number>();
  const weeks = new Set<string>();
  const t = Date.parse(now);
  for (const c of all) {
    if (c.score === null || t - Date.parse(c.firstSeenAt) > 12 * 7 * DAY || Date.parse(c.firstSeenAt) > t) continue;
    const owner = ownerOf(c);
    if (!owner) continue;
    const w = brtWeek(c.firstSeenAt);
    weeks.add(w);
    sums.set(`${w}|${owner}`, (sums.get(`${w}|${owner}`) ?? 0) + c.score);
  }
  const base = Math.max(1, ...sums.values());
  const thisWeek = all.filter((c) => c.score !== null && brtWeek(c.firstSeenAt) === week && Date.parse(c.firstSeenAt) <= t && ownerOf(c));
  const byProgram = new Map<string, StoredCampaign[]>();
  for (const c of thisWeek) byProgram.set(ownerOf(c)!, [...(byProgram.get(ownerOf(c)!) ?? []), c]);
  const rows: IndexRow[] = [...byProgram].map(([program, cs]) => {
    const sum = cs.reduce((a, c) => a + c.score!, 0);
    const b = cs.map((c) => c.bonusPct).filter((x): x is number => x !== null);
    return {
      program, name: programName(program), index: Math.round((100 * sum) / base), sumScores: sum, campaigns: cs.length,
      meanBonus: b.length ? round1(b.reduce((x, y) => x + y, 0) / b.length) : null, allPartners: cs.filter((c) => c.allPartners).length, flash: cs.filter((c) => c.flash).length, rank: 0,
    };
  }).sort((a, b) => b.index - a.index || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { r.rank = i + 1; });
  return { week, version: PRODUCTS_VERSION, base, rows, weeksObserved: weeks.size };
}

// ── mapa de parcerias ──────────────────────────────────────────────────────────────

export interface PartnershipEdge {
  origin: string;
  destination: string;
  originName: string;
  destinationName: string;
  count12m: number;
  lastBonus: number | null;
  /** null: par só da tabela de paridades, sem bônus no histórico. */
  lastAt: string | null;
  firstAt: string | null;
  /** Nenhum bônus deste par antes deste mês: par novo no histórico. */
  newThisMonth: boolean;
  /** Sem campanha há mais de 180 dias. */
  silent: boolean;
  /** Paridade padrão da tabela curada (com fonte); null enquanto ninguém conferiu. */
  parity: Parity | null;
}

/** Paridade padrão conferida pela redação: `pointsFrom` pontos viram `milesTo` milhas. */
export interface Parity { origin: string; destination: string; pointsFrom: number; milesTo: number; sourceUrl: string; verifiedAt: string }

export function partnershipMap(all: readonly StoredCampaign[], now: string, parities: readonly Parity[] = []): { month: string; version: string; edges: PartnershipEdge[] } {
  const t = Date.parse(now);
  const month = new Date(t + BRT).toISOString().slice(0, 7);
  const edges = new Map<string, PartnershipEdge>();
  for (const c of [...all].sort((a, b) => a.firstSeenAt.localeCompare(b.firstSeenAt))) {
    if (c.kind !== 'transfer_bonus' || !c.origin || !c.destination || Date.parse(c.firstSeenAt) > t) continue;
    const k = `${c.origin}>${c.destination}`;
    const e = edges.get(k) ?? {
      origin: c.origin, destination: c.destination, originName: programName(c.origin), destinationName: programName(c.destination),
      count12m: 0, lastBonus: null, lastAt: c.firstSeenAt, firstAt: c.firstSeenAt, newThisMonth: false, silent: false, parity: null,
    };
    if (t - Date.parse(c.firstSeenAt) <= YEAR) e.count12m++;
    e.lastAt = c.firstSeenAt;
    e.lastBonus = c.bonusPct;
    edges.set(k, e);
  }
  for (const p of parities) {
    const k = `${p.origin}>${p.destination}`;
    const e = edges.get(k);
    if (e) e.parity = p;
    else edges.set(k, {
      origin: p.origin, destination: p.destination, originName: programName(p.origin), destinationName: programName(p.destination),
      count12m: 0, lastBonus: null, lastAt: null, firstAt: null, newThisMonth: false, silent: false, parity: p,
    });
  }
  for (const e of edges.values()) {
    if (!e.firstAt || !e.lastAt) continue;
    e.newThisMonth = new Date(Date.parse(e.firstAt) + BRT).toISOString().slice(0, 7) === month;
    e.silent = t - Date.parse(e.lastAt) > 180 * DAY;
  }
  return { month, version: PRODUCTS_VERSION, edges: [...edges.values()].sort((a, b) => b.count12m - a.count12m || a.originName.localeCompare(b.originName)) };
}

// ── portões de qualidade ───────────────────────────────────────────────────────────

/** O que pode ir a público: índice só com 4+ semanas observadas; próximo bônus só em faixa e com amostra 3+. */
export function qualityGates(p: { index: AggressivenessIndex; pairs: PairSummary[] }): { indexPublic: boolean; notes: string[] } {
  const notes: string[] = [];
  const indexPublic = p.index.weeksObserved >= 4;
  if (!indexPublic) notes.push(`índice com ${p.index.weeksObserved} semana(s) observada(s); precisa de 4 para ir a público`);
  const semAmostra = p.pairs.filter((x) => x.next30d.sample < 3).length;
  if (semAmostra) notes.push(`${semAmostra} par(es) sem amostra para o próximo bônus (menos de 3 campanhas em 12 meses)`);
  return { indexPublic, notes };
}
