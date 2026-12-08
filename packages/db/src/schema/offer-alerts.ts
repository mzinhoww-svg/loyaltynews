// Alertas de oferta forte (Motor do Intelligence, Fase 2, M2-5): campanha ao vivo com Nota da oferta 80+ vista nas últimas 48 h. Uma
// linha por campanha (o alerta sai uma vez só); a redação marca como vista no Studio. Só fatos curtos da campanha.
import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const offerAlerts = pgTable('offer_alerts', {
  campaignId: text('campaign_id').primaryKey(),
  pairKey: text('pair_key').notNull(),
  label: text('label').notNull(),
  score: integer('score').notNull(),
  bonusPct: integer('bonus_pct'),
  firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull(),
  alertedAt: timestamp('alerted_at', { withTimezone: true }).notNull(),
  seenAt: timestamp('seen_at', { withTimezone: true }),
}, (t) => [index('offer_alerts_alerted_idx').on(t.alertedAt)]);
