// Produtos da Fase 1 do Intelligence no Studio (interno): histórico por par com próximo bônus provável, índice de agressividade e mapa
// de parcerias, lidos das fotos que o motor do worker grava (intel_snapshots). Sem foto ainda (motor recém-ligado), calcula na hora a
// partir das campanhas consolidadas, sem gravar. GET /api/studio/radar/produtos?par=<chave do par> (entidades:read).
// POST /api/studio/radar/paridades (entidades:update, auditado): grava ou remove a paridade padrão de um par, sempre com o link da fonte,
// e recalcula as fotos para o mapa já mostrar a mudança.
import { historicoParaProdutos } from '@/lib/ln/campanhas-pro';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { schema } from '@ln/db';
import { audit, type Db } from '@ln/auth';
import { intelProductsTask, latestSnapshot, loadParities, loadStoredCampaigns, pairCampaigns } from '@ln/workers/intel-products';
import { ruleWatchStatus } from '@ln/workers/rule-watch';
import { recentRegulatory } from '@ln/workers/regulatory-monitor';
import {
  AIRLINE_PROGRAMS, CARD_PROGRAMS, TRANSFER_ORIGINS, cardBenchmark, type CardBenchmark, aggressivenessIndex, type ProEdition, type Thermometer, type Yearbook, pairSummaries, partnershipMap, qualityGates,
  type AggressivenessIndex, type NewsletterBlock, type PairSummary, type PartnershipEdge, type StoredCampaign,
} from '@ln/intelligence';
import { HttpError, json, readBody, type RouteFn } from './http';

export interface ProdutosDados {
  pares: PairSummary[];
  indice: AggressivenessIndex & { publicavel: boolean; notas: string[] };
  mapa: { month: string; version: string; edges: PartnershipEdge[] };
  calculadoEm: string;
  pelaFoto: boolean;
  par: { chave: string; campanhas: StoredCampaign[] } | null;
  /** Alertas de oferta forte (M2-5): nota 80+, mais recentes primeiro. */
  alertas: Array<{ campaignId: string; pairKey: string; label: string; score: number; bonusPct: number | null; firstSeenAt: string; alertedAt: string; vista: boolean }>;
  /** Monitor regulatório (M3-2): publicações oficiais sobre fidelidade, mais recentes primeiro. */
  regulatorio: Array<{ id: string; sourceId: string; url: string; title: string; publishedAt: string | null; kind: string; bill: string | null; topics: string[] }>;
  /** Termômetro do milheiro (Fase 4) e a edição Pro da semana (prévia; envio desligado). */
  termometro: Thermometer | null;
  edicaoPro: ProEdition | null;
  /** Benchmark de cartões (Fase 4): tabela curada no Studio, com fonte e data da conferência. */
  cartoes: CardBenchmark;
  /** Bloco da newsletter da semana (M2-2), pronto para copiar; null antes da primeira foto. */
  newsletter: NewsletterBlock | null;
  /** Detector de mudança de regra (M1-6): páginas vigiadas e mudanças recentes. */
  regras: {
    paginas: Array<{ url: string; sourceId: string; checkedAt: string; changedAt: string | null; lastError: string | null; baseline: boolean }>;
    mudancas: Array<{ id: string; url: string; sourceId: string; detectedAt: string; added: number; removed: number; excerpts: string[]; topics: string[] }>;
  };
}

export async function loadProdutos(db: Db, now: Date, par?: string): Promise<ProdutosDados> {
  const [h, i, m] = await Promise.all([latestSnapshot(db, 'historico_pares'), latestSnapshot(db, 'indice_agressividade'), latestSnapshot(db, 'mapa_parcerias')]);
  let out: Omit<ProdutosDados, 'par' | 'regras' | 'newsletter' | 'alertas' | 'regulatorio' | 'termometro' | 'edicaoPro' | 'cartoes'>;
  if (h && i && m) {
    out = {
      pares: (h.payload as { pairs: PairSummary[] }).pairs,
      indice: { ...(i.payload as AggressivenessIndex), publicavel: i.gatesOk, notas: i.gateNotes },
      mapa: m.payload as ProdutosDados['mapa'],
      calculadoEm: [h.computedAt, i.computedAt, m.computedAt].sort((a, b) => a.getTime() - b.getTime())[0]!.toISOString(),
      pelaFoto: true,
    };
  } else {
    const all = await loadStoredCampaigns(db, now, await historicoParaProdutos(now));
    const iso = now.toISOString();
    const pares = pairSummaries(all, iso);
    const indice = aggressivenessIndex(all, iso);
    const g = qualityGates({ index: indice, pairs: pares });
    out = { pares, indice: { ...indice, publicavel: g.indexPublic, notas: g.notes }, mapa: partnershipMap(all, iso, await loadParities(db)), calculadoEm: iso, pelaFoto: false };
  }
  const rw = await ruleWatchStatus(db);
  const regras: ProdutosDados['regras'] = {
    paginas: rw.paginas.map((p) => ({ url: p.url, sourceId: p.sourceId, checkedAt: p.checkedAt.toISOString(), changedAt: p.changedAt?.toISOString() ?? null, lastError: p.lastError, baseline: p.contentHash !== null })),
    mudancas: rw.mudancas.map((m) => ({ id: m.id, url: m.url, sourceId: m.sourceId, detectedAt: m.detectedAt.toISOString(), added: m.added, removed: m.removed, excerpts: m.excerpts, topics: m.topics })),
  };
  const nl = await latestSnapshot(db, 'bloco_newsletter');
  const alertas = (await db.select().from(schema.offerAlerts).orderBy(desc(schema.offerAlerts.alertedAt)).limit(20)).map((a) => ({
    campaignId: a.campaignId, pairKey: a.pairKey, label: a.label, score: a.score, bonusPct: a.bonusPct, firstSeenAt: a.firstSeenAt.toISOString(), alertedAt: a.alertedAt.toISOString(), vista: a.seenAt !== null,
  }));
  const regulatorio = (await recentRegulatory(db)).map((r) => ({ id: r.id, sourceId: r.sourceId, url: r.url, title: r.title, publishedAt: r.publishedAt?.toISOString() ?? null, kind: r.kind, bill: r.bill, topics: r.topics }));
  const [th, pro] = await Promise.all([latestSnapshot(db, 'termometro_milheiro'), latestSnapshot(db, 'edicao_pro')]);
  const cartoes = await loadCardBenchmark(db, now);
  return { ...out, regras, alertas, regulatorio, cartoes, termometro: th ? (th.payload as Thermometer) : null, edicaoPro: pro ? (pro.payload as ProEdition) : null, newsletter: nl ? (nl.payload as NewsletterBlock) : null, par: par ? { chave: par, campanhas: await pairCampaigns(db, par, now, await historicoParaProdutos(now)) } : null };
}

const Query = z.object({ par: z.string().regex(/^[a-z_]+\|[a-z0-9*?]+\|[a-z0-9?]+$/).max(80).optional() });

export const getProdutos: RouteFn = async (_req, c) => {
  const q = Query.safeParse(Object.fromEntries(c.url.searchParams));
  if (!q.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Parâmetro inválido: par (tipo|origem|destino).');
  return json({ data: await loadProdutos(c.deps.db, c.deps.now(), q.data.par) });
};

const Paridade = z.object({
  origin: z.string().refine((v) => TRANSFER_ORIGINS.includes(v), 'origem desconhecida'),
  destination: z.string().refine((v) => AIRLINE_PROGRAMS.includes(v), 'destino desconhecido'),
  remover: z.boolean().optional(),
  pointsFrom: z.number().int().min(1).max(100_000).optional(),
  milesTo: z.number().int().min(1).max(100_000).optional(),
  sourceUrl: z.string().url().max(500).refine((v) => v.startsWith('https://'), 'a fonte precisa ser https').optional(),
  note: z.string().trim().max(200).optional(),
}).refine((b) => b.remover || (b.pointsFrom && b.milesTo && b.sourceUrl), 'informe pontos, milhas e o link da fonte');

export const postParidade: RouteFn = async (req, c) => {
  const b = await readBody(req, Paridade);
  const session = c.session!;
  const now = c.deps.now();
  const t = schema.transferParities;
  if (b.remover) {
    await c.deps.db.delete(t).where(and(eq(t.origin, b.origin), eq(t.destination, b.destination)));
  } else {
    const v = { origin: b.origin, destination: b.destination, pointsFrom: b.pointsFrom!, milesTo: b.milesTo!, sourceUrl: b.sourceUrl!, note: b.note || null, verifiedAt: now };
    await c.deps.db.insert(t).values(v).onConflictDoUpdate({ target: [t.origin, t.destination], set: { pointsFrom: v.pointsFrom, milesTo: v.milesTo, sourceUrl: v.sourceUrl, note: v.note, verifiedAt: now } });
  }
  await audit(c.deps.db, {
    actorId: session.userId, actorRole: session.role, action: b.remover ? 'radar.paridade_removida' : 'radar.paridade_gravada', resource: 'entidades',
    resourceId: `${b.origin}>${b.destination}`, ip: c.ip, at: now,
  });
  await intelProductsTask(c.deps.db, now, await historicoParaProdutos(now));
  return json({ data: { origin: b.origin, destination: b.destination, removida: Boolean(b.remover) } }, b.remover ? 200 : 201);
};

const AlertaVisto = z.object({ campaignId: z.string().min(1).max(80) });

/** POST /api/studio/radar/alertas (entidades:update, auditado): marca o alerta de oferta forte como visto. */
export const postAlertaVisto: RouteFn = async (req, c) => {
  const b = await readBody(req, AlertaVisto);
  const session = c.session!;
  const now = c.deps.now();
  const t = schema.offerAlerts;
  const up = await c.deps.db.update(t).set({ seenAt: now }).where(and(eq(t.campaignId, b.campaignId), isNull(t.seenAt))).returning({ id: t.campaignId });
  if (!up.length) throw new HttpError(404, 'NOT_FOUND', 'Alerta não encontrado ou já visto.');
  await audit(c.deps.db, { actorId: session.userId, actorRole: session.role, action: 'radar.alerta_visto', resource: 'entidades', resourceId: b.campaignId, ip: c.ip, at: now });
  return json({ data: { campaignId: b.campaignId, vista: true } });
};

const AnoQuery = z.object({ ano: z.string().regex(/^20\d{2}$/).optional() });

/** GET /api/studio/radar/anuario?ano=AAAA (entidades:read): foto do anuário do ano (padrão: o mais recente) e os anos disponíveis. */
export const getAnuario: RouteFn = async (_req, c) => {
  const q = AnoQuery.safeParse(Object.fromEntries(c.url.searchParams));
  if (!q.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Parâmetro inválido: ano (AAAA).');
  const t = schema.intelSnapshots;
  const rows = await c.deps.db.select({ period: t.period, payload: t.payload, computedAt: t.computedAt }).from(t).where(eq(t.product, 'anuario')).orderBy(desc(t.period));
  const anos = rows.map((r) => Number(r.period));
  const r = q.data.ano ? rows.find((x) => x.period === q.data.ano) : rows[0];
  return json({ data: { anos, anuario: r ? (r.payload as Yearbook) : null, calculadoEm: r?.computedAt.toISOString() ?? null } });
};

/** Benchmark de cartões a partir da tabela curada (card_benchmarks). */
export async function loadCardBenchmark(db: Db, now: Date): Promise<CardBenchmark> {
  const rows = await db.select().from(schema.cardBenchmarks);
  return cardBenchmark(rows.map((r) => ({ ...r, verifiedAt: r.verifiedAt.toISOString() })), now.toISOString());
}

const Cartao = z.object({
  id: z.string().regex(/^[a-z0-9-]{3,60}$/, 'identificador: letras minúsculas, números e hífen'),
  remover: z.boolean().optional(),
  issuer: z.string().trim().min(2).max(60).optional(),
  name: z.string().trim().min(2).max(80).optional(),
  program: z.string().refine((v) => CARD_PROGRAMS.includes(v), 'programa desconhecido').optional(),
  pointsPerUsd: z.number().positive().max(20).optional(),
  annualFeeBrl: z.number().int().min(0).max(100_000).nullable().optional(),
  minIncomeBrl: z.number().int().min(0).max(1_000_000).nullable().optional(),
  perks: z.string().trim().max(200).optional(),
  sourceUrl: z.string().url().max(500).refine((v) => v.startsWith('https://'), 'a fonte precisa ser https').optional(),
}).refine((b) => b.remover || (b.issuer && b.name && b.program && b.pointsPerUsd && b.sourceUrl), 'informe emissor, cartão, programa, pontos por dólar e o link da fonte');

/** POST /api/studio/radar/cartoes (entidades:update, auditado): grava, atualiza ou remove um cartão do benchmark. */
export const postCartao: RouteFn = async (req, c) => {
  const b = await readBody(req, Cartao);
  const session = c.session!;
  const now = c.deps.now();
  const t = schema.cardBenchmarks;
  if (b.remover) {
    const del = await c.deps.db.delete(t).where(eq(t.id, b.id)).returning({ id: t.id });
    if (!del.length) throw new HttpError(404, 'NOT_FOUND', 'Cartão não encontrado.');
  } else {
    const set = {
      issuer: b.issuer!, name: b.name!, program: b.program!, pointsPerUsd: b.pointsPerUsd!, annualFeeBrl: b.annualFeeBrl ?? null,
      minIncomeBrl: b.minIncomeBrl ?? null, perks: b.perks || null, sourceUrl: b.sourceUrl!, verifiedAt: now,
    };
    await c.deps.db.insert(t).values({ id: b.id, ...set }).onConflictDoUpdate({ target: t.id, set });
  }
  await audit(c.deps.db, {
    actorId: session.userId, actorRole: session.role, action: b.remover ? 'radar.cartao_removido' : 'radar.cartao_gravado', resource: 'entidades', resourceId: b.id, ip: c.ip, at: now,
  });
  return json({ data: { id: b.id, removido: Boolean(b.remover) } }, b.remover ? 200 : 201);
};
