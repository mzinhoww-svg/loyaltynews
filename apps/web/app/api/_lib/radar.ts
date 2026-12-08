// Radar de campanhas no Studio (Intelligence; motor em packages/intelligence/src/campaigns, desenho em RADAR_CAMPANHAS.md).
//   GET  /api/studio/radar?mes=YYYY-MM&visao=neutra|latam|gol|azul  → radar completo (agenda, contra-ataques, previsões, cobertura, métricas)
//   POST /api/studio/radar/rotulos  { triggerId, responseId, tactical } → rótulo do editor (ensina o motor; auditado)
// O motor do worker (apps/workers/src/motor.ts) leva os itens novos da caixa de pautas para `campaign_signals` a cada 15 min; a tela só lê.
// Se o motor estiver atrasado, a leitura sincroniza ela mesma, como reserva. Item retirado (título apagado por pedido de retirada) apaga a leitura.
// Nada é publicado: o radar existe só no Studio. Sem modelo pago.
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { schema } from '@ln/db';
import { audit, type Db } from '@ln/auth';
import { buildRadarFromDb, syncCampaignSignals } from '@ln/workers/campaign-sync';
import { MOTOR_SCHEDULE, PgMotorStore, motorStatus, type MotorTaskStatus } from '@ln/workers/motor';
import type { AirlineGroup, RadarReport } from '@ln/intelligence';
import { HttpError, json, readBody, type RouteFn } from './http';

const VISOES = ['neutra', 'latam', 'gol', 'azul'] as const;
/** Com o motor do worker em dia (radar.sync bom há menos disto), a tela só lê; senão sincroniza ela mesma, como reserva. */
const MOTOR_FRESH_MS = 30 * 60_000;

export { syncCampaignSignals };

export type RadarComMotor = RadarReport & { sync: { novas: number; apagadas: number; peloMotor: boolean }; motor: MotorTaskStatus[] };

export async function loadRadar(db: Db, now: Date, opts: { month?: string; perspective?: AirlineGroup | null } = {}): Promise<RadarComMotor> {
  // a situação do motor nunca impede o radar de abrir (tabela ainda não migrada, por exemplo)
  const motor = await motorStatus(new PgMotorStore(db), MOTOR_SCHEDULE, now).catch(() => [] as MotorTaskStatus[]);
  const radar = motor.find((m) => m.task === 'radar.sync');
  const emDia = !!radar?.ultimaOk && now.getTime() - Date.parse(radar.ultimaOk) < MOTOR_FRESH_MS;
  const sync = emDia ? { novas: 0, apagadas: 0, peloMotor: true } : { ...(await syncCampaignSignals(db, now)), peloMotor: false };
  const report = await buildRadarFromDb(db, now, opts);
  return { ...report, sync, motor };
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

