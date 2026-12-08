// Carga retroativa do radar (Motor do Intelligence, Fase 1, M1-1): onde parou a leitura do arquivo público de cada blog de milhas
// (uma linha por fonte e busca), para a tarefa do motor continuar de onde estava depois de reinícios e parar quando chegar a 24
// meses ou ao fim do arquivo. Só progresso; as leituras vão para campaign_signals com fonte "retro:<fonte>".
import { check, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const radarBackfill = pgTable(
  'radar_backfill',
  {
    sourceId: text('source_id').notNull(),
    query: text('query').notNull(),
    nextPage: integer('next_page').notNull(),
    status: text('status').notNull(),
    pages: integer('pages').notNull(),
    signals: integer('signals').notNull(),
    oldestSeen: timestamp('oldest_seen', { withTimezone: true }),
    lastError: text('last_error'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.sourceId, t.query] }),
    check('radar_backfill_status', sql`${t.status} in ('andando', 'concluida', 'bloqueada')`),
    check('radar_backfill_error_len', sql`${t.lastError} IS NULL OR char_length(${t.lastError}) <= 200`),
  ],
);
