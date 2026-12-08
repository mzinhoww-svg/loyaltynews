// Radar de campanhas (Intelligence, packages/intelligence/src/campaigns): histórico das campanhas extraídas dos itens coletados e rótulo do
// editor sobre contra-ataques. Guarda só fatos curtos (programa, %, datas, link, título da fonte), nunca o texto da página: o histórico
// sobrevive ao prazo de 7 dias do texto bruto da caixa de pautas. Pedido de retirada de fonte/endereço apaga as leituras correspondentes.
import { bigserial, boolean, check, index, integer, pgTable, real, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const campaignSignals = pgTable(
  'campaign_signals',
  {
    id: text('id').primaryKey(),
    sourceId: text('source_id').notNull(),
    official: boolean('official').notNull(),
    url: text('url').notNull(),
    title: text('title').notNull(),
    observedAt: timestamp('observed_at', { withTimezone: true }).notNull(),
    precision: text('precision').notNull(),
    kind: text('kind').notNull(),
    origin: text('origin'),
    destination: text('destination'),
    beneficiary: text('beneficiary'),
    bonusPct: integer('bonus_pct'),
    allPartners: boolean('all_partners').notNull(),
    flash: boolean('flash').notNull(),
    validFrom: timestamp('valid_from', { withTimezone: true }),
    validTo: timestamp('valid_to', { withTimezone: true }),
    confidence: real('confidence').notNull(),
    extractedAt: timestamp('extracted_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('campaign_signals_observed_idx').on(t.observedAt),
    index('campaign_signals_url_idx').on(t.url),
    check('campaign_signals_title_len', sql`char_length(${t.title}) <= 200`),
    check('campaign_signals_precision', sql`${t.precision} in ('exact', 'day', 'fetched')`),
    check('campaign_signals_beneficiary', sql`${t.beneficiary} IS NULL OR ${t.beneficiary} in ('latam', 'gol', 'azul')`),
  ],
);

/** Rótulo do editor (somente-acréscimo na prática: o motor usa o mais recente de cada par). */
export const campaignFeedback = pgTable(
  'campaign_feedback',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    triggerId: text('trigger_id').notNull(),
    responseId: text('response_id').notNull(),
    tactical: boolean('tactical').notNull(),
    actorId: text('actor_id').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
  },
  (t) => [index('campaign_feedback_pair_idx').on(t.triggerId, t.responseId, t.at)],
);
