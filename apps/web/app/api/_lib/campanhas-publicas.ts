// API pública das campanhas do Intelligence (Motor, Fase 2). Só lê as fotos do motor (intel_snapshots) e as campanhas consolidadas;
// devolve fatos curtos com o link da primeira fonte, nunca identificador interno de fonte nem texto da página. Desligada (404) enquanto
// o Market Data do portal estiver desligado (campanhasPublicasAtivas). O índice de agressividade só sai com o portão de qualidade
// (4 semanas observadas) E 28 dias de motor no ar (a carga retroativa enche as semanas logo de cara; o índice ao vivo precisa de um mês).
//   GET /api/publico/campanhas          pares (12 meses, próximo bônus em faixa), mapa de parcerias, índice (se liberado)
//   GET /api/publico/campanhas/:par     campanhas de um par (chave tipo|origem|destino)
import { and, asc, eq, gte } from 'drizzle-orm';
import { schema } from '@ln/db';
import type { Db } from '@ln/auth';
import { latestSnapshot, pairCampaigns } from '@ln/workers/intel-products';
import type { AggressivenessIndex, PairSummary, PartnershipEdge } from '@ln/intelligence';
import { campanhasPublicasAtivas } from '@/lib/campanhas-publicas';
import { HttpError, json, type RouteFn } from './http';

const DAY = 86_400_000;
export const INDICE_DIAS_DE_MOTOR = 28;
const PAR = /^[a-z_]+\|[a-z0-9*?]+\|[a-z0-9?]+$/;

export interface ParPublico {
  chave: string; rotulo: string; tipo: string; campanhas12m: number; mediaBonus12m: number | null; maiorBonus12m: number | null;
  ultima: { bonus: number | null; vistaEm: string } | null;
  vigente: { bonus: number | null; posicao: 'acima' | 'na_media' | 'abaixo' | null; nota: number | null } | null;
  /** Só faixa, e só com 3+ campanhas em 12 meses. */
  proximoBonus30d: 'baixa' | 'media' | 'alta' | null;
}
export interface CampanhasPublicas {
  atualizadoEm: string;
  pares: ParPublico[];
  mapa: { mes: string; ligacoes: Array<{ origem: string; destino: string; bonus12m: number; ultimoBonus: number | null; ultimaVez: string | null; paridade: { pontos: number; milhas: number; fonte: string; conferidaEm: string } | null }> };
  indice: { semana: string; linhas: Array<{ posicao: number; programa: string; indice: number; campanhas: number }> } | null;
}

function indisponivel(): never {
  throw new HttpError(404, 'NOT_FOUND', 'Indisponível.');
}

/** Dias desde a primeira execução ok do cálculo dos produtos que ainda está no registro do motor (o registro guarda 30 dias). */
async function diasDeMotor(db: Db, now: Date): Promise<number> {
  const [r] = await db.select({ at: schema.engineRuns.startedAt }).from(schema.engineRuns)
    .where(and(eq(schema.engineRuns.task, 'produtos.calcular'), eq(schema.engineRuns.status, 'ok'), gte(schema.engineRuns.startedAt, new Date(now.getTime() - 60 * DAY))))
    .orderBy(asc(schema.engineRuns.startedAt)).limit(1);
  return r ? (now.getTime() - r.at.getTime()) / DAY : 0;
}

export async function loadCampanhasPublicas(db: Db, now: Date): Promise<CampanhasPublicas | null> {
  const [h, i, m] = await Promise.all([latestSnapshot(db, 'historico_pares'), latestSnapshot(db, 'indice_agressividade'), latestSnapshot(db, 'mapa_parcerias')]);
  if (!h || !m) return null;
  const pares = (h.payload as { pairs: PairSummary[] }).pairs.map((p): ParPublico => ({
    chave: p.pairKey, rotulo: p.label, tipo: p.kind, campanhas12m: p.count12m, mediaBonus12m: p.mean12m, maiorBonus12m: p.max12m,
    ultima: p.last ? { bonus: p.last.bonusPct, vistaEm: p.last.firstSeenAt } : null,
    vigente: p.current ? { bonus: p.current.bonusPct, posicao: p.current.vsMean, nota: p.current.score } : null,
    proximoBonus30d: p.next30d.sample >= 3 ? p.next30d.band : null,
  }));
  const mapa = m.payload as { month: string; edges: PartnershipEdge[] };
  const indicePronto = i && i.gatesOk && (await diasDeMotor(db, now)) >= INDICE_DIAS_DE_MOTOR;
  const idx = indicePronto ? (i!.payload as AggressivenessIndex) : null;
  return {
    atualizadoEm: [h.computedAt, m.computedAt].sort((a, b) => a.getTime() - b.getTime())[0]!.toISOString(),
    pares,
    mapa: {
      mes: mapa.month,
      ligacoes: mapa.edges.map((e) => ({
        origem: e.originName, destino: e.destinationName, bonus12m: e.count12m, ultimoBonus: e.lastBonus, ultimaVez: e.lastAt,
        paridade: e.parity ? { pontos: e.parity.pointsFrom, milhas: e.parity.milesTo, fonte: e.parity.sourceUrl, conferidaEm: e.parity.verifiedAt } : null,
      })),
    },
    indice: idx ? { semana: idx.week, linhas: idx.rows.map((r) => ({ posicao: r.rank, programa: r.name, indice: r.index, campanhas: r.campaigns })) } : null,
  };
}

export const publicCampanhas: RouteFn = async (_req, c) => {
  if (!campanhasPublicasAtivas()) indisponivel();
  const d = await loadCampanhasPublicas(c.deps.db, c.deps.now());
  if (!d) indisponivel();
  return json({ data: d });
};

export const publicCampanhaPar: RouteFn = async (_req, c) => {
  if (!campanhasPublicasAtivas()) indisponivel();
  const chave = decodeURIComponent(c.params.par ?? '');
  if (!PAR.test(chave) || chave.length > 80) indisponivel();
  const cs = await pairCampaigns(c.deps.db, chave, c.deps.now());
  if (!cs.length) indisponivel();
  const h = await latestSnapshot(c.deps.db, 'historico_pares');
  const resumo = h ? (h.payload as { pairs: PairSummary[] }).pairs.find((p) => p.pairKey === chave) : undefined;
  return json({
    data: {
      chave, rotulo: resumo?.label ?? cs[0]!.label,
      campanhas: cs.map((x) => ({
        vistaEm: x.firstSeenAt, bonus: x.bonusPct, ate: x.validTo, situacao: x.status, nota: x.score, todosOsParceiros: x.allPartners,
        relampago: x.flash, confirmadaPeloPrograma: x.officialConfirmed, link: x.firstUrl,
      })),
    },
  });
};
