// Motor do Intelligence (Fase 0, M0-1): uma linha por execução de cada tarefa recorrente do worker. Serve de agenda persistente (a próxima
// execução é calculada a partir da última registrada, então reinício e deploy não perdem nem repetem rodada), de saúde (frescor e falhas
// seguidas) e do painel Motor no Studio. Guarda só contagens e a mensagem curta do erro; retenção de 30 dias, feita pelo próprio motor.
import { bigserial, check, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const engineRuns = pgTable(
  'engine_runs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    task: text('task').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    status: text('status').notNull(),
    counts: jsonb('counts').$type<Record<string, number>>(),
    error: text('error'),
  },
  (t) => [
    index('engine_runs_task_started_idx').on(t.task, t.startedAt),
    check('engine_runs_status', sql`${t.status} in ('rodando', 'ok', 'erro')`),
    check('engine_runs_error_len', sql`${t.error} IS NULL OR char_length(${t.error}) <= 300`),
  ],
);
