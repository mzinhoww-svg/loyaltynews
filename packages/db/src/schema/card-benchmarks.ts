// Benchmark de cartões (Motor do Intelligence, Fase 4): tabela curada pela redação no Studio, um cartão por linha, sempre com o link da
// fonte e a data da conferência. Nada é inferido. Sem dado pessoal (quem gravou fica na auditoria).
import { check, integer, pgTable, real, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const cardBenchmarks = pgTable(
  'card_benchmarks',
  {
    id: text('id').primaryKey(),
    issuer: text('issuer').notNull(),
    name: text('name').notNull(),
    program: text('program').notNull(),
    pointsPerUsd: real('points_per_usd').notNull(),
    annualFeeBrl: integer('annual_fee_brl'),
    minIncomeBrl: integer('min_income_brl'),
    perks: text('perks'),
    sourceUrl: text('source_url').notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    check('card_benchmarks_points', sql`${t.pointsPerUsd} > 0 AND ${t.pointsPerUsd} <= 20`),
    check('card_benchmarks_fee', sql`(${t.annualFeeBrl} IS NULL OR ${t.annualFeeBrl} >= 0) AND (${t.minIncomeBrl} IS NULL OR ${t.minIncomeBrl} >= 0)`),
    check('card_benchmarks_url', sql`${t.sourceUrl} LIKE 'https://%' AND char_length(${t.sourceUrl}) <= 500`),
    check('card_benchmarks_text_len', sql`char_length(${t.issuer}) <= 60 AND char_length(${t.name}) <= 80 AND (${t.perks} IS NULL OR char_length(${t.perks}) <= 200)`),
  ],
);
