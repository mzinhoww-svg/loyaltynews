// Preço do milheiro citado nas fontes (Motor do Intelligence, M0-5): base do Termômetro do milheiro, que só vale com histórico.
// Só o fato publicado pela fonte (programa, valor por mil, tipo, fonte, link, data); nunca estimativa, nunca texto da página.
import { check, index, pgTable, real, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const milePriceQuotes = pgTable(
  'mile_price_quotes',
  {
    id: text('id').primaryKey(),
    program: text('program').notNull(),
    priceBrl: real('price_brl').notNull(),
    kind: text('kind').notNull(),
    sourceId: text('source_id').notNull(),
    url: text('url').notNull(),
    title: text('title').notNull(),
    observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
    extractedAt: timestamp('extracted_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('mile_price_quotes_program_idx').on(t.program, t.observedAt),
    index('mile_price_quotes_url_idx').on(t.url),
    check('mile_price_quotes_kind', sql`${t.kind} in ('custo_campanha', 'citado')`),
    check('mile_price_quotes_price', sql`${t.priceBrl} >= 5 AND ${t.priceBrl} <= 80`),
    check('mile_price_quotes_title_len', sql`char_length(${t.title}) <= 200`),
  ],
);
