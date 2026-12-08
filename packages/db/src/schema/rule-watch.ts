// Detector de mudança de regra (Motor do Intelligence, Fase 1, M1-6): páginas de regulamento dos programas lidas uma vez por dia.
// Guarda só a impressão de cada frase (hash curto), nunca o texto da página; quando o conjunto muda, registra a mudança com até 5
// trechos curtos das frases novas para a redação conferir na fonte.
import { check, index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const rulePages = pgTable('rule_pages', {
  url: text('url').primaryKey(),
  sourceId: text('source_id').notNull(),
  contentHash: text('content_hash'),
  sentenceHashes: jsonb('sentence_hashes').$type<string[]>().notNull(),
  checkedAt: timestamp('checked_at', { withTimezone: true }).notNull(),
  changedAt: timestamp('changed_at', { withTimezone: true }),
  lastError: text('last_error'),
}, (t) => [check('rule_pages_error_len', sql`${t.lastError} IS NULL OR char_length(${t.lastError}) <= 200`)]);

export const ruleChanges = pgTable('rule_changes', {
  id: text('id').primaryKey(),
  url: text('url').notNull(),
  sourceId: text('source_id').notNull(),
  detectedAt: timestamp('detected_at', { withTimezone: true }).notNull(),
  added: integer('added').notNull(),
  removed: integer('removed').notNull(),
  excerpts: jsonb('excerpts').$type<string[]>().notNull(),
  topics: jsonb('topics').$type<string[]>().notNull(),
}, (t) => [index('rule_changes_detected_idx').on(t.detectedAt)]);
