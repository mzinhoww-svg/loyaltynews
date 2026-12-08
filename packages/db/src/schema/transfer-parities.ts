// Paridades padrão de transferência (Motor do Intelligence, Fase 1, M1-4): tabela curada pela redação no Studio, uma linha por par
// origem → destino, sempre com o link da fonte (regulamento ou página do programa) e a data da conferência. O mapa de parcerias só
// mostra paridade que estiver aqui: nada é inferido. Quem gravou fica na auditoria.
import { check, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const transferParities = pgTable(
  'transfer_parities',
  {
    origin: text('origin').notNull(),
    destination: text('destination').notNull(),
    pointsFrom: integer('points_from').notNull(),
    milesTo: integer('miles_to').notNull(),
    sourceUrl: text('source_url').notNull(),
    note: text('note'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.origin, t.destination] }),
    check('transfer_parities_ratio', sql`${t.pointsFrom} > 0 AND ${t.milesTo} > 0`),
    check('transfer_parities_url', sql`${t.sourceUrl} LIKE 'https://%' AND char_length(${t.sourceUrl}) <= 500`),
    check('transfer_parities_note_len', sql`${t.note} IS NULL OR char_length(${t.note}) <= 200`),
  ],
);
