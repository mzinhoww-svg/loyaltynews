// Radar de campanhas no Studio (Intelligence; motor em packages/intelligence/src/campaigns, desenho em RADAR_CAMPANHAS.md).
//   GET  /api/studio/radar?mes=YYYY-MM&visao=neutra|latam|gol|azul  → radar completo (agenda, contra-ataques, previsões, cobertura, métricas)
//   POST /api/studio/radar/rotulos  { triggerId, responseId, tactical } → rótulo do editor (ensina o motor; auditado)
// A cada leitura, os itens novos da caixa de pautas viram leituras de campanha guardadas em `campaign_signals` (só fatos curtos + título e
// link), para o histórico sobreviver ao prazo de 7 dias do texto bruto. Item retirado (título apagado por pedido de retirada) apaga a leitura.
// Nada é publicado: o radar existe só no Studio. Sem modelo pago.
import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { schema } from '@ln/db';
import { audit, type Db } from '@ln/auth';
import { PgEditorialStore } from '@ln/workers/editorial-store';
import {
  buildRadarFromSignals, extractSignals, itemsFromArticles,
  type AirlineGroup, type CampaignSignal, type RadarReport, type TacticalFeedback,
} from '@ln/intelligence';
import { HttpError, json, readBody, type RouteFn } from './http';

/** Histórico usado pelo motor: 400 dias (cadência anual e sazonalidade). */
const HISTORY_DAYS = 400;
const VISOES = ['neutra', 'latam', 'gol', 'azul'] as const;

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

export async function loadRadar(db: Db, now: Date, opts: { month?: string; perspective?: AirlineGroup | null } = {}): Promise<RadarReport & { sync: { novas: number; apagadas: number } }> {
  const sync = await syncCampaignSignals(db, now);
  const since = new Date(now.getTime() - HISTORY_DAYS * 86_400_000);
  const rows = await db.select().from(schema.campaignSignals).where(gte(schema.campaignSignals.observedAt, since));
  const fb = await db.select().from(schema.campaignFeedback).orderBy(desc(schema.campaignFeedback.at)).limit(5000);
  const feedback: TacticalFeedback[] = fb.map((f) => ({ triggerId: f.triggerId, responseId: f.responseId, tactical: f.tactical, by: f.actorId, at: f.at.toISOString() }));
  const report = buildRadarFromSignals({
    signals: rows.map(fromRow), feedback, now: now.toISOString(), ...(opts.month ? { month: opts.month } : {}), perspective: opts.perspective ?? null,
  });
  return { ...report, sync };
}

const Query = z.object({
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  visao: z.enum(VISOES).default('neutra'),
});

export const getRadar: RouteFn = async (_req, c) => {
  const q = Query.safeParse(Object.fromEntries(c.url.searchParams));
  if (!q.success) throw new HttpError(400, 'VALIDATION_ERROR', 'Parâmetros inválidos: mes (AAAA-MM) e visao (neutra, latam, gol, azul).');
  const r = await loadRadar(c.deps.db, c.deps.now(), { ...(q.data.mes ? { month: q.data.mes } : {}), perspective: q.data.visao === 'neutra' ? null : q.data.visao });
  return json({ data: r });
};

const Rotulo = z.object({ triggerId: z.string().regex(/^[0-9a-f]{16}$/), responseId: z.string().regex(/^[0-9a-f]{16}$/), tactical: z.boolean() });

export const postRotulo: RouteFn = async (req, c) => {
  const b = await readBody(req, Rotulo);
  const session = c.session!;
  const now = c.deps.now();
  await c.deps.db.insert(schema.campaignFeedback).values({ triggerId: b.triggerId, responseId: b.responseId, tactical: b.tactical, actorId: session.userId, at: now });
  await audit(c.deps.db, {
    actorId: session.userId, actorRole: session.role, action: b.tactical ? 'radar.contra_ataque_confirmado' : 'radar.contra_ataque_descartado', resource: 'entidades',
    resourceId: `${b.triggerId}>${b.responseId}`, ip: c.ip, at: now,
  });
  const ultimo = await c.deps.db.select().from(schema.campaignFeedback)
    .where(and(eq(schema.campaignFeedback.triggerId, b.triggerId), eq(schema.campaignFeedback.responseId, b.responseId))).orderBy(desc(schema.campaignFeedback.at)).limit(1);
  return json({ data: { triggerId: b.triggerId, responseId: b.responseId, tactical: ultimo[0]?.tactical ?? b.tactical } }, 201);
};

