// Benchmark de cartões (Motor do Intelligence, Fase 4): tabela curada pela redação no Studio, um cartão por linha, sempre com o link da
// fonte (página do emissor ou regulamento) e a data da conferência. Nada é inferido de matéria ou blog. O ranking ordena por pontos por
// dólar gasto e desempata pela anuidade menor. Linha conferida há mais de 90 dias fica "vencida": sai da visão pública até nova conferência.
import { PRODUCTS_VERSION, programName } from './products';
import { AIRLINE_PROGRAMS, TRANSFER_ORIGINS } from './programs';

const DAY = 86_400_000;
export const CARD_STALE_DAYS = 90;
/** Programas aceitos como destino dos pontos do cartão: origens de transferência e programas aéreos (cartões co-branded). */
export const CARD_PROGRAMS: readonly string[] = [...TRANSFER_ORIGINS, ...AIRLINE_PROGRAMS];

export interface CardRow {
  id: string; issuer: string; name: string; program: string;
  /** Pontos acumulados por US$ 1 gasto. */
  pointsPerUsd: number;
  annualFeeBrl: number | null; minIncomeBrl: number | null; perks: string | null;
  sourceUrl: string; verifiedAt: string;
}

export interface CardBenchmark {
  version: string; computedAt: string;
  rows: Array<CardRow & { programName: string; rank: number; stale: boolean; daysSinceCheck: number }>;
  byProgram: Array<{ program: string; name: string; cards: number; bestPointsPerUsd: number; bestCard: string }>;
}

export function cardBenchmark(cards: readonly CardRow[], now: string): CardBenchmark {
  const t = Date.parse(now);
  const sorted = [...cards].sort((a, b) => b.pointsPerUsd - a.pointsPerUsd || (a.annualFeeBrl ?? Infinity) - (b.annualFeeBrl ?? Infinity) || a.name.localeCompare(b.name));
  const rows = sorted.map((c, i) => {
    const daysSinceCheck = Math.max(0, Math.floor((t - Date.parse(c.verifiedAt)) / DAY));
    return { ...c, programName: programName(c.program), rank: i + 1, stale: daysSinceCheck > CARD_STALE_DAYS, daysSinceCheck };
  });
  const progs = [...new Set(rows.map((r) => r.program))];
  const byProgram = progs.map((program) => {
    const rs = rows.filter((r) => r.program === program);
    return { program, name: programName(program), cards: rs.length, bestPointsPerUsd: rs[0]!.pointsPerUsd, bestCard: `${rs[0]!.issuer} ${rs[0]!.name}` };
  }).sort((a, b) => b.bestPointsPerUsd - a.bestPointsPerUsd);
  return { version: PRODUCTS_VERSION, computedAt: now, rows, byProgram };
}
