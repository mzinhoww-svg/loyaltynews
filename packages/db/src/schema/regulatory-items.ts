// Monitor regulatório (Motor do Intelligence, Fase 3, M3-2): publicações de reguladores, Congresso, defesa do consumidor e tribunais
// sobre fidelidade, tiradas dos itens que a coleta já trouxe. Só título, link, data e classificação; nunca o texto.
import { check, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const regulatoryItems = pgTable('regulatory_items', {
  id: text('id').primaryKey(),
  sourceId: text('source_id').notNull(),
  url: text('url').notNull(),
  title: text('title').notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  kind: text('kind').notNull(),
  bill: text('bill'),
  topics: jsonb('topics').$type<string[]>().notNull(),
  detectedAt: timestamp('detected_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('regulatory_items_detected_idx').on(t.detectedAt),
  check('regulatory_items_kind', sql`${t.kind} in ('projeto_de_lei', 'decisao', 'norma', 'noticia')`),
  check('regulatory_items_title_len', sql`char_length(${t.title}) <= 200`),
]);
