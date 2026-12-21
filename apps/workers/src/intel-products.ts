// Produtos da Fase 1 do Intelligence no motor do worker: lê as campanhas consolidadas (loyalty_campaigns), calcula histórico por par
// com próximo bônus provável, índice de agressividade e mapa de parcerias (packages/intelligence/src/campaigns/products.ts) e grava a
// foto de cada um em intel_snapshots (período corrente regravado a cada execução). Sem modelo, sem rede.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gt, and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import {
  HISTORICO_ARQUIVO, PRODUCTS_VERSION, chaveTodosOsParceiros, somarTodosOsParceiros, SOURCE_PROGRAMS, historicoParaStored, mesclarHistorico, type ArquivoHistorico, aggressivenessIndex, mileThermometer, newsletterBlock, programName, proEdition, yearbook, yearbookYears, pairSummaries, partnershipMap, qualityGates, situacaoAgora, type Parity, type StoredCampaign,
} from '@ln/intelligence';

const DAY = 86_400_000;
export const PRODUCT_HISTORY_DAYS = 760;

export const toStored = (r: typeof schema.loyaltyCampaigns.$inferSelect, now: Date): StoredCampaign => ({
  id: r.id, pairKey: r.pairKey, kind: r.kind as StoredCampaign['kind'], origin: r.origin, destination: r.destination, bonusPct: r.bonusPct,
  allPartners: r.allPartners, flash: r.flash, firstSeenAt: r.firstSeenAt.toISOString(), startsAt: r.validFrom?.toISOString() ?? null, validTo: r.validTo?.toISOString() ?? null,
  status: situacaoAgora({ status: r.status as StoredCampaign['status'], validTo: r.validTo?.toISOString() ?? null }, now), score: r.score, scoreBadge: r.scoreBadge, retroactive: r.retroactive, officialConfirmed: r.officialConfirmed,
  label: r.label, firstUrl: r.firstUrl,
});

let arquivoHistorico: ArquivoHistorico | null | undefined;
/** Histórico curado desde jan/2022 (Campanhas Pro), lido do pacote uma vez. Sem o arquivo, segue só com o motor. */
export function historicoCurado(now: Date, cwd = process.cwd()): StoredCampaign[] {
  if (process.env.LN_HISTORICO_CURADO === 'off') return [];
  if (arquivoHistorico === undefined) {
    const path = resolve(cwd, HISTORICO_ARQUIVO);
    try { arquivoHistorico = existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as ArquivoHistorico) : null; } catch { arquivoHistorico = null; }
  }
  return arquivoHistorico ? historicoParaStored(arquivoHistorico, now.toISOString()) : [];
}

/** Campanhas do motor (janela de PRODUCT_HISTORY_DAYS) somadas ao histórico curado sem duplicar. */
export async function loadStoredCampaigns(db: Db, now: Date, historico: readonly StoredCampaign[] = []): Promise<StoredCampaign[]> {
  const rows = await db.select().from(schema.loyaltyCampaigns).where(gte(schema.loyaltyCampaigns.firstSeenAt, new Date(now.getTime() - PRODUCT_HISTORY_DAYS * DAY)));
  return mesclarHistorico(rows.map((r) => toStored(r, now)), historico);
}

/** Paridades curadas no Studio (M1-4). */
export async function loadParities(db: Db): Promise<Parity[]> {
  const rows = await db.select().from(schema.transferParities);
  return rows.map((r) => ({ origin: r.origin, destination: r.destination, pointsFrom: r.pointsFrom, milesTo: r.milesTo, sourceUrl: r.sourceUrl, verifiedAt: r.verifiedAt.toISOString() }));
}

async function putSnapshot(db: Db, s: { product: string; period: string; payload: unknown; gatesOk: boolean; gateNotes: string[]; at: Date }): Promise<void> {
  const t = schema.intelSnapshots;
  await db.insert(t).values({ product: s.product, period: s.period, payload: s.payload, methodology: PRODUCTS_VERSION, gatesOk: s.gatesOk, gateNotes: s.gateNotes, computedAt: s.at })
    .onConflictDoUpdate({ target: [t.product, t.period], set: { payload: sql`excluded.payload`, methodology: sql`excluded.methodology`, gatesOk: sql`excluded.gates_ok`, gateNotes: sql`excluded.gate_notes`, computedAt: sql`excluded.computed_at` } });
}

/** Dias mínimos de motor no ar para o índice ir a público (a carga retroativa enche as semanas observadas logo de cara). */
export const INDEX_PUBLIC_MOTOR_DAYS = 28;

/** Dias desde a primeira execução ok do cálculo dos produtos ainda no registro do motor (que guarda 30 dias). */
export async function motorDays(db: Db, now: Date): Promise<number> {
  const t = schema.engineRuns;
  const [r] = await db.select({ at: t.startedAt }).from(t)
    .where(and(eq(t.task, 'produtos.calcular'), eq(t.status, 'ok'), gte(t.startedAt, new Date(now.getTime() - 60 * DAY)))).orderBy(asc(t.startedAt)).limit(1);
  return r ? (now.getTime() - r.at.getTime()) / DAY : 0;
}

/**
 * Campanhas que a redação descartou em "Promoções dos programas" (LN 2027, Fase 2): não contam para o cálculo único da previsão.
 * Sem a tabela (migração 0058 ainda não aplicada) ou com erro de leitura, segue sem descarte: a tarefa nunca para por isso.
 */
async function descartadasPelaRedacao(db: Db): Promise<Set<string>> {
  try {
    const t = schema.lnCampaignCuration;
    const rows = await db.select({ id: t.campaignId }).from(t).where(eq(t.state, 'descartada'));
    return new Set(rows.map((r) => r.id));
  } catch {
    return new Set();
  }
}

/** Tarefa do motor: recalcula e grava as fotos dos produtos. `historico` = histórico curado (o motor passa historicoCurado). */
export async function intelProductsTask(db: Db, now: Date, historico: readonly StoredCampaign[] = []): Promise<Record<string, number>> {
  const iso = now.toISOString();
  const all = await loadStoredCampaigns(db, now, historico);
  const pairs = pairSummaries(all, iso, await descartadasPelaRedacao(db));
  const index = aggressivenessIndex(all, iso);
  const map = partnershipMap(all, iso, await loadParities(db));
  const gates = qualityGates({ index, pairs });
  const day = new Date(now.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
  await putSnapshot(db, { product: 'historico_pares', period: day, payload: { pairs }, gatesOk: true, gateNotes: gates.notes.filter((n) => n.includes('par(es)')), at: now });
  // o índice é da última semana completa: foto de semana mais nova (gravada quando ele usava a semana corrente) sai, senão ela seria a "última"
  await db.delete(schema.intelSnapshots).where(and(eq(schema.intelSnapshots.product, 'indice_agressividade'), gt(schema.intelSnapshots.period, index.week)));
  await putSnapshot(db, { product: 'indice_agressividade', period: index.week, payload: index, gatesOk: gates.indexPublic, gateNotes: gates.notes.filter((n) => n.startsWith('índice')), at: now });
  await putSnapshot(db, { product: 'mapa_parcerias', period: map.month, payload: map, gatesOk: true, gateNotes: [], at: now });
  // bloco da newsletter: o índice só entra quando já pode ir a público (portão + 28 dias de motor no ar)
  const indexPublic = gates.indexPublic && (await motorDays(db, now)) >= INDEX_PUBLIC_MOTOR_DAYS;
  const block = newsletterBlock({ campaigns: all, pairs, index: indexPublic ? index : null, now: iso });
  await putSnapshot(db, { product: 'bloco_newsletter', period: block.week, payload: block, gatesOk: indexPublic, gateNotes: indexPublic ? [] : ['índice fora do bloco até o portão de qualidade e 28 dias de motor no ar'], at: now });
  // termômetro do milheiro (preço citado) e a edição Pro da semana (prévia no Studio; envio desligado)
  const quotes = (await db.select().from(schema.milePriceQuotes).where(gte(schema.milePriceQuotes.observedAt, new Date(now.getTime() - 35 * DAY))))
    .map((q) => ({ program: q.program, priceBrl: q.priceBrl, kind: q.kind, observedAt: q.observedAt.toISOString() }));
  const thermo = mileThermometer(quotes, iso);
  await putSnapshot(db, { product: 'termometro_milheiro', period: thermo.week, payload: thermo, gatesOk: thermo.rows.some((r) => r.publicable), gateNotes: thermo.rows.filter((r) => !r.publicable).map((r) => `${r.name}: ${r.quotes30d} citação(ões) em 30 dias (mínimo 5)`), at: now });
  const since7 = new Date(now.getTime() - 7 * DAY);
  const rules = (await db.select().from(schema.ruleChanges).where(gte(schema.ruleChanges.detectedAt, since7))).map((r) => ({ sourceId: r.sourceId, topics: r.topics, added: r.added, removed: r.removed }));
  const regulatory = (await db.select().from(schema.regulatoryItems).where(gte(schema.regulatoryItems.detectedAt, since7))).map((r) => ({ title: r.title, kind: r.kind, bill: r.bill }));
  const pro = proEdition({ block, index: indexPublic ? index : null, pairs, thermometer: thermo, rules, regulatory, programOfSource: SOURCE_PROGRAMS, programName });
  await putSnapshot(db, { product: 'edicao_pro', period: pro.week, payload: pro, gatesOk: false, gateNotes: ['envio desligado: preço, assinatura e prévia dependem de decisão do dono'], at: now });
  // anuário: ano corrente (parcial) e, em janeiro e fevereiro, o anterior (rascunho até 15/01, depois final para a redação)
  for (const y of yearbookYears(iso)) {
    const yb = yearbook(all, y, iso);
    await putSnapshot(db, { product: 'anuario', period: String(y), payload: yb, gatesOk: yb.stage === 'final', gateNotes: yb.stage === 'final' ? [] : [`anuário ${y} ${yb.stage}`], at: now });
  }
  return { historico: all.filter((c) => c.id.startsWith('hist-')).length, campanhas: all.length, pares: pairs.length, programasNoIndice: index.rows.length, semanasObservadas: index.weeksObserved, arestas: map.edges.length, paridades: map.edges.filter((e) => e.parity).length };
}

/** Última foto de um produto (para o Studio, o portal e a newsletter). */
export async function latestSnapshot(db: Db, product: string): Promise<typeof schema.intelSnapshots.$inferSelect | null> {
  const t = schema.intelSnapshots;
  const [r] = await db.select().from(t).where(eq(t.product, product)).orderBy(desc(t.period)).limit(1);
  return r ?? null;
}

/** Campanhas de um par, da mais recente (para a tabela do histórico). */
export async function pairCampaigns(db: Db, pairKey: string, now: Date, historico: readonly StoredCampaign[] = []): Promise<StoredCampaign[]> {
  const t = schema.loyaltyCampaigns;
  const todos = chaveTodosOsParceiros(pairKey);
  const chaves = todos ? [pairKey, todos] : [pairKey];
  const rows = await db.select().from(t).where(and(inArray(t.pairKey, chaves), gte(t.firstSeenAt, new Date(now.getTime() - PRODUCT_HISTORY_DAYS * DAY))));
  const todas = mesclarHistorico(rows.map((r) => toStored(r, now)), historico.filter((h) => chaves.includes(h.pairKey)));
  // o par e, para uma origem, as campanhas "todos os parceiros" do destino (mesma regra do histórico por par)
  const cs = todos ? somarTodosOsParceiros(todas.filter((c) => c.pairKey === pairKey), todas.filter((c) => c.pairKey === todos)) : todas;
  return cs.sort((a, b) => b.firstSeenAt.localeCompare(a.firstSeenAt));
}
