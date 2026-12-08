// Radar de campanhas no worker (Motor do Intelligence, Fase 0, M0-2). Leva os itens da caixa de pautas para o histórico do radar
// (`campaign_signals`, só fatos curtos + título e link) e calcula a foto do radar com as métricas do motor. Antes isto só rodava quando
// alguém abria /studio/radar; agora o motor do worker roda a cada 15 minutos e a tela só lê. A rota do Studio reaproveita estas funções.
import { desc, gte, inArray } from 'drizzle-orm';
import type { Db } from '@ln/auth';
import { schema } from '@ln/db';
import {
  buildRadarFromSignals, extractSignals, itemsFromArticles,
  type AirlineGroup, type CampaignSignal, type RadarReport, type TacticalFeedback,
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

/** Leva os itens da caixa de pautas para o histórico do radar. Devolve quantas leituras novas e quantas apagadas por retirada. */
export async function syncCampaignSignals(db: Db, now: Date): Promise<{ novas: number; apagadas: number }> {
  const records = await new PgEditorialStore(db).listArticles();
  // retirada: o coletor apaga o título do item; a leitura do radar com o mesmo endereço sai também
  const retirados = new Set<string>();
  for (const r of records) for (const e of r.evidences) if (!e.title) for (const u of [e.url, e.canonicalUrl]) if (u) retirados.add(u);
  let apagadas = 0;
  if (retirados.size) {
    const del = await db.delete(schema.campaignSignals).where(inArray(schema.campaignSignals.url, [...retirados])).returning({ id: schema.campaignSignals.id });
    apagadas = del.length;
  }
  const signals = extractSignals(itemsFromArticles(records));
  if (!signals.length) return { novas: 0, apagadas };
  let novas = 0;
  for (let i = 0; i < signals.length; i += 500) {
    const ins = await db.insert(schema.campaignSignals).values(signals.slice(i, i + 500).map((s) => toRow(s, now))).onConflictDoNothing().returning({ id: schema.campaignSignals.id });
    novas += ins.length;
  }
  return { novas, apagadas };
}

/** Radar a partir do histórico gravado (não lê a caixa de pautas). */
export async function buildRadarFromDb(db: Db, now: Date, opts: { month?: string; perspective?: AirlineGroup | null } = {}): Promise<RadarReport> {
  const since = new Date(now.getTime() - RADAR_HISTORY_DAYS * 86_400_000);
  const rows = await db.select().from(schema.campaignSignals).where(gte(schema.campaignSignals.observedAt, since));
  const fb = await db.select().from(schema.campaignFeedback).orderBy(desc(schema.campaignFeedback.at)).limit(5000);
  const feedback: TacticalFeedback[] = fb.map((f) => ({ triggerId: f.triggerId, responseId: f.responseId, tactical: f.tactical, by: f.actorId, at: f.at.toISOString() }));
  return buildRadarFromSignals({
    signals: rows.map(fromRow), feedback, now: now.toISOString(), ...(opts.month ? { month: opts.month } : {}), perspective: opts.perspective ?? null,
  });
}

/** Tarefa do motor: sincroniza e recalcula o radar (visão neutra); as contagens e métricas vão para `engine_runs`. */
export async function radarSyncTask(db: Db, now: Date): Promise<Record<string, number>> {
  const sync = await syncCampaignSignals(db, now);
  const r = await buildRadarFromDb(db, now);
  const m = r.metrics;
  const out: Record<string, number> = {
    novas: sync.novas, apagadas: sync.apagadas, leituras: m.coleta.leituras, campanhas: m.coleta.campanhas, fontes: m.coleta.fontes,
    horaExata: m.coleta.horaExata, confirmadasOficial: m.coleta.confirmadasOficial, rotulados: m.contraAtaque.rotulados, previsoesAvaliadas: m.previsao.avaliadas,
  };
  if (m.contraAtaque.precisao !== null) out.precisao = m.contraAtaque.precisao;
  if (m.contraAtaque.revocacao !== null) out.revocacao = m.contraAtaque.revocacao;
  if (m.previsao.brier !== null) out.brier = m.previsao.brier;
  return out;
}
