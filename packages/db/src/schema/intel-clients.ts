// Clientes do piloto B2B do Intelligence (Motor, Fase 3): empresa, programas próprios e concorrentes acompanhados. Só dados da empresa
// (nenhum contato pessoal; envio desligado). Os relatórios (briefing semanal, painel trimestral) ficam por cliente em client_reports:
// cada um é calculado só com dados públicos do radar e lido só pelo Studio.
import { boolean, check, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const intelClients = pgTable('intel_clients', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ownPrograms: jsonb('own_programs').$type<string[]>().notNull(),
  competitors: jsonb('competitors').$type<string[]>().notNull(),
  active: boolean('active').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
}, (t) => [check('intel_clients_name_len', sql`char_length(${t.name}) BETWEEN 2 AND 80`)]);

export const clientReports = pgTable('client_reports', {
  clientId: text('client_id').notNull().references(() => intelClients.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  period: text('period').notNull(),
  payload: jsonb('payload').notNull(),
  computedAt: timestamp('computed_at', { withTimezone: true }).notNull(),
}, (t) => [primaryKey({ columns: [t.clientId, t.kind, t.period] }), check('client_reports_kind', sql`${t.kind} in ('briefing', 'painel')`)]);
