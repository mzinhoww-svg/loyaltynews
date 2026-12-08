// Campanhas de fidelidade consolidadas (Motor do Intelligence, Fase 0, M0-4; `campaigns` é a tabela de anúncios do comercial).
// O motor do worker agrupa as leituras de `campaign_signals` do mesmo movimento numa campanha, com id estável, situação e Nota da oferta (versão da metodologia em score_version). É a tabela que o
// histórico de transferências, o índice e o anuário consultam. Só fatos curtos e o link da primeira fonte; nada de texto da página.
import { boolean, check, index, integer, pgTable, real, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const loyaltyCampaigns = pgTable(
  'loyalty_campaigns',
  {
    id: text('id').primaryKey(),
    pairKey: text('pair_key').notNull(),
    kind: text('kind').notNull(),
    origin: text('origin'),
    destination: text('destination'),
    beneficiary: text('beneficiary'),
    bonusPct: integer('bonus_pct'),
    allPartners: boolean('all_partners').notNull(),
    flash: boolean('flash').notNull(),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
    firstSeenPrecision: text('first_seen_precision').notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
    validFrom: timestamp('valid_from', { withTimezone: true }),
    validTo: timestamp('valid_to', { withTimezone: true }),
    officialConfirmed: boolean('official_confirmed').notNull(),
    retroactive: boolean('retroactive').notNull(),
    label: text('label').notNull(),
    signalCount: integer('signal_count').notNull(),
    firstSourceId: text('first_source_id').notNull(),
    firstUrl: text('first_url').notNull(),
    status: text('status').notNull(),
    score: integer('score'),
    scoreBadge: text('score_badge'),
    scoreSample: integer('score_sample'),
    pairMean: real('pair_mean'),
    pairMax: integer('pair_max'),
    scoreVersion: text('score_version'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('loyalty_campaigns_pair_idx').on(t.pairKey, t.firstSeenAt),
    index('loyalty_campaigns_first_seen_idx').on(t.firstSeenAt),
    check('loyalty_campaigns_status', sql`${t.status} in ('vigente', 'vigente_estimada', 'encerrada')`),
    check('loyalty_campaigns_score', sql`${t.score} IS NULL OR (${t.score} >= 0 AND ${t.score} <= 100)`),
    check('loyalty_campaigns_beneficiary', sql`${t.beneficiary} IS NULL OR ${t.beneficiary} in ('latam', 'gol', 'azul')`),
  ],
);
