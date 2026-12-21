// Radar de campanhas no worker (Motor do Intelligence, Fase 0, M0-2). Leva os itens da caixa de pautas para o histórico do radar
// (`campaign_signals`, só fatos curtos + título e link) e calcula a foto do radar com as métricas do motor. Antes isto só rodava quando
// alguém abria /studio/radar; agora o motor do worker roda a cada 15 minutos e a tela só lê. A rota do Studio reaproveita estas funções.
import { and, desc, gte, inArray, ne, notInArray, sql } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import {
  buildRadarFromSignals, campaignStatus, extractMilePrices, clusterSignals, extractSignals, isRetroactive, leituraDoBonus, itemsFromArticles, offerScore, pairKey,
  type AirlineGroup, type Campaign, type CampaignSignal, type CollectedItem, type RadarReport, type TacticalFeedback,
} from '@ln/intelligence';
import { PgEditorialStore } from './editorial-store';

/** Histórico usado pelo motor: 400 dias (cadência anual e sazonalidade). */
export const RADAR_HISTORY_DAYS = 400;

const toRow = (s: CampaignSignal, now: Date): typeof schema.campaignSignals.$inferInsert => ({
  id: s.id, sourceId: s.sourceId, official: s.official, url: s.url, title: s.title.slice(0, 200), observedAt: new Date(s.observedAt), precision: s.precision,
  kind: s.kind, origin: s.origin, destination: s.destination, beneficiary: s.beneficiary, bonusPct: s.bonusPct, allPartners: s.allPartners, flash: s.flash,
  validFrom: s.validFrom ? new Date(s.validFrom) : null, validTo: s.validTo ? new Date(s.validTo) : null, confidence: s.confidence, extractedAt: now,
});

const fromRow = (r: typeof schema.campaignSignals.$inferSelect): CampaignSignal => ({
  id: r.id, sourceId: r.sourceId, official: r.official, url: r.url, title: r.title, observedAt: r.observedAt.toISOString(),
  precision: r.precision as CampaignSignal['precision'], kind: r.kind as CampaignSignal['kind'], origin: r.origin, destination: r.destination,
  beneficiary: r.beneficiary as AirlineGroup | null, bonusPct: r.bonusPct, allPartners: r.allPartners, flash: r.flash,
  validFrom: r.validFrom?.toISOString() ?? null, validTo: r.validTo?.toISOString() ?? null, confidence: r.confidence,
});

/** Grava os preços de milheiro citados nos itens (M0-5). Devolve quantos são novos. */
export async function saveMilePrices(db: Db, items: CollectedItem[], now: Date): Promise<number> {
  const quotes = items.flatMap((i) => extractMilePrices(i));
  if (!quotes.length) return 0;
  let novos = 0;
  for (let i = 0; i < quotes.length; i += 500) {
    const ins = await db.insert(schema.milePriceQuotes).values(quotes.slice(i, i + 500).map((q) => ({
      id: q.id, program: q.program, priceBrl: q.priceBrl, kind: q.kind, sourceId: q.sourceId, url: q.url, title: q.title, observedAt: new Date(q.observedAt), extractedAt: now,
    }))).onConflictDoNothing().returning({ id: schema.milePriceQuotes.id });
    novos += ins.length;
  }
  return novos;
}

/** Caixa de pautas → leituras de campanha e preços de milheiro; retirada apaga os dois. */
async function syncInbox(db: Db, now: Date): Promise<{ novas: number; apagadas: number; milheiros: number }> {
  const records = await new PgEditorialStore(db).listEvidenceDigest();
  // retirada: o coletor apaga o título do item; a leitura do radar com o mesmo endereço sai também
  const retirados = new Set<string>();
  for (const r of records) for (const e of r.evidences) if (!e.title) for (const u of [e.url, e.canonicalUrl]) if (u) retirados.add(u);
  let apagadas = 0;
  if (retirados.size) {
    const del = await db.delete(schema.campaignSignals).where(inArray(schema.campaignSignals.url, [...retirados])).returning({ id: schema.campaignSignals.id });
    apagadas = del.length;
    await db.delete(schema.milePriceQuotes).where(inArray(schema.milePriceQuotes.url, [...retirados]));
  }
  const items = itemsFromArticles(records);
  const milheiros = await saveMilePrices(db, items, now);
  const signals = extractSignals(items);
  if (!signals.length) return { novas: 0, apagadas, milheiros };
  let novas = 0;
  for (let i = 0; i < signals.length; i += 500) {
    const ins = await db.insert(schema.campaignSignals).values(signals.slice(i, i + 500).map((s) => toRow(s, now))).onConflictDoNothing().returning({ id: schema.campaignSignals.id });
    novas += ins.length;
  }
  return { novas, apagadas, milheiros };
}

/** Leva os itens da caixa de pautas para o histórico do radar. Devolve quantas leituras novas e quantas apagadas por retirada. */
export async function syncCampaignSignals(db: Db, now: Date): Promise<{ novas: number; apagadas: number }> {
  const { novas, apagadas } = await syncInbox(db, now);
  return { novas, apagadas };
}

async function loadSignals(db: Db, since: Date): Promise<CampaignSignal[]> {
  const rows = await db.select().from(schema.campaignSignals).where(gte(schema.campaignSignals.observedAt, since));
  return rows.map(fromRow);
}

/** Radar a partir do histórico gravado (não lê a caixa de pautas). */
export async function buildRadarFromDb(db: Db, now: Date, opts: { month?: string; perspective?: AirlineGroup | null } = {}): Promise<RadarReport> {
  const since = new Date(now.getTime() - RADAR_HISTORY_DAYS * 86_400_000);
  const signals = await loadSignals(db, since);
  const fb = await db.select().from(schema.campaignFeedback).orderBy(desc(schema.campaignFeedback.at)).limit(5000);
  const feedback: TacticalFeedback[] = fb.map((f) => ({ triggerId: f.triggerId, responseId: f.responseId, tactical: f.tactical, by: f.actorId, at: f.at.toISOString() }));
  return buildRadarFromSignals({
    signals, feedback, now: now.toISOString(), ...(opts.month ? { month: opts.month } : {}), perspective: opts.perspective ?? null,
  });
}

/** Tarefa do motor: sincroniza e recalcula o radar (visão neutra); as contagens e métricas vão para `engine_runs`. */
export async function radarSyncTask(db: Db, now: Date): Promise<Record<string, number>> {
  const sync = await syncInbox(db, now);
  const r = await buildRadarFromDb(db, now);
  const m = r.metrics;
  const out: Record<string, number> = {
    novas: sync.novas, apagadas: sync.apagadas, milheiros: sync.milheiros, leituras: m.coleta.leituras, campanhas: m.coleta.campanhas, fontes: m.coleta.fontes,
    horaExata: m.coleta.horaExata, confirmadasOficial: m.coleta.confirmadasOficial, rotulados: m.contraAtaque.rotulados, previsoesAvaliadas: m.previsao.avaliadas,
  };
  if (m.contraAtaque.precisao !== null) out.precisao = m.contraAtaque.precisao;
  if (m.contraAtaque.revocacao !== null) out.revocacao = m.contraAtaque.revocacao;
  if (m.previsao.brier !== null) out.brier = m.previsao.brier;
  return out;
}

/** Histórico consolidado: 25 meses, para caber a carga retroativa de 24 meses e a comparação de 12 meses do par. */
export const CAMPAIGN_HISTORY_DAYS = 760;

const toCampaignRow = (c: Campaign, all: Campaign[], now: Date): typeof schema.loyaltyCampaigns.$inferInsert => {
  const sc = offerScore(c, all);
  const first = [...c.signals].sort((a, b) => a.observedAt.localeCompare(b.observedAt))[0]!;
  return {
    id: c.id, pairKey: pairKey(c), kind: c.kind, origin: c.origin, destination: c.destination, beneficiary: c.beneficiary, bonusPct: c.bonusPct,
    allPartners: c.allPartners, flash: c.flash, firstSeenAt: new Date(c.firstSeenAt), firstSeenPrecision: c.firstSeenPrecision, lastSeenAt: new Date(c.lastSeenAt),
    validFrom: c.validFrom ? new Date(c.validFrom) : null, validTo: c.validTo ? new Date(c.validTo) : null, officialConfirmed: c.officialConfirmed,
    retroactive: isRetroactive(c), label: c.label.slice(0, 200), signalCount: c.signals.length, firstSourceId: first.sourceId, firstUrl: leituraDoBonus(c).url,
    status: campaignStatus(c, now.toISOString()), score: sc?.score ?? null, scoreBadge: sc?.badge ?? null, scoreSample: sc?.sample ?? null,
    pairMean: sc?.pairMean ?? null, pairMax: sc?.pairMax ?? null, scoreVersion: sc?.version ?? null, updatedAt: now,
  };
};

/**
 * Tarefa do motor (M0-4): reagrupa todo o histórico em campanhas, calcula situação e Nota da oferta e grava em `loyalty_campaigns`
 * (upsert por id estável). Campanha que deixou de existir no reagrupamento (leitura retirada, por exemplo) sai da tabela.
 */
/** Nota a partir da qual a campanha vira alerta de oferta forte (M2-5). */
export const STRONG_OFFER_SCORE = 80;
const STRONG_OFFER_WINDOW_MS = 48 * 3_600_000;

/** Alerta uma vez por campanha ao vivo (não retroativa) com nota 80+ vista nas últimas 48 h. Devolve quantos alertas novos. */
async function raiseOfferAlerts(db: Db, rows: Array<typeof schema.loyaltyCampaigns.$inferInsert>, now: Date, log: (l: string) => void = (l) => console.error(`[workers] ${l}`)): Promise<number> {
  const strong = rows.filter((r) => !r.retroactive && (r.score ?? 0) >= STRONG_OFFER_SCORE && now.getTime() - r.firstSeenAt.getTime() <= STRONG_OFFER_WINDOW_MS);
  if (!strong.length) return 0;
  const ins = await db.insert(schema.offerAlerts).values(strong.map((r) => ({
    campaignId: r.id, pairKey: r.pairKey, label: r.label.slice(0, 200), score: r.score!, bonusPct: r.bonusPct ?? null, firstSeenAt: r.firstSeenAt, alertedAt: now,
  }))).onConflictDoNothing().returning({ label: schema.offerAlerts.label, score: schema.offerAlerts.score });
  for (const a of ins) log(`ALERTA oferta forte: ${a.label} (nota ${a.score})`);
  return ins.length;
}

export async function consolidateCampaignsTask(db: Db, now: Date): Promise<Record<string, number>> {
  const since = new Date(now.getTime() - CAMPAIGN_HISTORY_DAYS * 86_400_000);
  const signals = (await loadSignals(db, since)).filter((s) => s.kind !== 'other');
  const all = clusterSignals(signals);
  const rows = all.map((c) => toCampaignRow(c, all, now));
  const t = schema.loyaltyCampaigns;
  for (let i = 0; i < rows.length; i += 300) {
    const chunk = rows.slice(i, i + 300);
    await db.insert(t).values(chunk).onConflictDoUpdate({
      target: t.id,
      set: Object.fromEntries(Object.keys(chunk[0]!).filter((k) => k !== 'id').map((k) => [k, sql.raw(`excluded."${(t as unknown as Record<string, { name: string }>)[k]!.name}"`)])),
    });
  }
  const ids = rows.map((r) => r.id);
  // Só apaga o que é do motor: campanha registrada pela redação (id red-…, firstSourceId 'redacao') não vem do reagrupamento
  // e sumia a cada rodada, com a curadoria junto (achado do fechamento LN 2027, 17/12/2026).
  const doMotor = ne(t.firstSourceId, 'redacao');
  const del = await db.delete(t).where(ids.length ? and(gte(t.firstSeenAt, since), doMotor, notInArray(t.id, ids)) : and(gte(t.firstSeenAt, since), doMotor)).returning({ id: t.id });
  const alertas = await raiseOfferAlerts(db, rows, now);
  return {
    alertas,
    campanhas: rows.length,
    vigentes: rows.filter((r) => r.status !== 'encerrada').length,
    comNota: rows.filter((r) => r.score !== null).length,
    retroativas: rows.filter((r) => r.retroactive).length,
    removidas: del.length,
  };
}
