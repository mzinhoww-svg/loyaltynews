// Fotos dos produtos do Intelligence (Motor do Intelligence, Fase 1): o resultado calculado de cada produto por período (histórico por
// par, índice de agressividade, mapa de parcerias...), com a versão da metodologia e o resultado dos portões de qualidade. Portal,
// newsletter e Studio só leem daqui; o motor recalcula e regrava a foto do período corrente.
import { boolean, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

export const intelSnapshots = pgTable(
  'intel_snapshots',
  {
    product: text('product').notNull(),
    period: text('period').notNull(),
    payload: jsonb('payload').notNull(),
    methodology: text('methodology').notNull(),
    gatesOk: boolean('gates_ok').notNull(),
    gateNotes: jsonb('gate_notes').$type<string[]>().notNull(),
    computedAt: timestamp('computed_at', { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.product, t.period] })],
);
