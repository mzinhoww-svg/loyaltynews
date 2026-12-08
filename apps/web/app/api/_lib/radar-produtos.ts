// Produtos da Fase 1 do Intelligence no Studio (interno): histórico por par com próximo bônus provável, índice de agressividade e mapa
// de parcerias, lidos das fotos que o motor do worker grava (intel_snapshots). Sem foto ainda (motor recém-ligado), calcula na hora a
// partir das campanhas consolidadas, sem gravar. GET /api/studio/radar/produtos?par=<chave do par> (entidades:read).
import { z } from 'zod';
import type { Db } from '@ln/auth';
import { latestSnapshot, loadStoredCampaigns, pairCampaigns } from '@ln/workers/intel-products';
import {
  aggressivenessIndex, pairSummaries, partnershipMap, qualityGates,
  type AggressivenessIndex, type PairSummary, type PartnershipEdge, type StoredCampaign,
} from '@ln/intelligence';
import { HttpError, json, type RouteFn } from './http';

export interface ProdutosDados {
  pares: PairSummary[];
  indice: AggressivenessIndex & { publicavel: boolean; notas: string[] };
  mapa: { month: string; version: string; edges: PartnershipEdge[] };
  calculadoEm: string;
  pelaFoto: boolean;
  par: { chave: string; campanhas: StoredCampaign[] } | null;
}

export async function loadProdutos(db: Db, now: Date, par?: string): Promise<ProdutosDados> {
  const [h, i, m] = await Promise.all([latestSnapshot(db, 'historico_pares'), latestSnapshot(db, 'indice_agressividade'), latestSnapshot(db, 'mapa_parcerias')]);
  let out: Omit<ProdutosDados, 'par'>;
  if (h && i && m) {
    out = {
      pares: (h.payload as { pairs: PairSummary[] }).pairs,
      indice: { ...(i.payload as AggressivenessIndex), publicavel: i.gatesOk, notas: i.gateNotes },
      mapa: m.payload as ProdutosDados['mapa'],
      calculadoEm: [h.computedAt, i.computedAt, m.computedAt].sort((a, b) => a.getTime() - b.getTime())[0]!.toISOString(),
      pelaFoto: true,
    };
  } else {
    const all = await loadStoredCampaigns(db, now);
    const iso = now.toISOString();
    const pares = pairSummaries(all, iso);
    const indice = aggressivenessIndex(all, iso);
    const g = qualityGates({ index: indice, pairs: pares });
    out = { pares, indice: { ...indice, publicavel: g.indexPublic, notas: g.notes }, mapa: partnershipMap(all, iso), calculadoEm: iso, pelaFoto: false };
  }
  return { ...out, par: par ? { chave: par, campanhas: await pairCampaigns(db, par, now) } : null };
}

const Query = z.object({ par: z.string().regex(/^[a-z_]+\|[a-z0-9*?]+\|[a-z0-9?]+$/).max(80).optional() });

export const getProdutos: RouteFn = async (_req, c) => {
  const q = Query.safeParse(Object.fromEntries(c.url.searchParams));
  if (!q.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Parâmetro inválido: par (tipo|origem|destino).');
  return json({ data: await loadProdutos(c.deps.db, c.deps.now(), q.data.par) });
};
