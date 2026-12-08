// Links de acesso do assinante do Intelligence: cada cliente B2B (intel_clients) lê o próprio briefing e painel no portal por um link
// com token. Só a impressão (SHA-256) do token fica no banco; o token aparece uma única vez, no Studio, para quem o gerou. Um link vale
// até a data de expiração ou até ser revogado. Nenhum dado pessoal: o link é da empresa cliente, não de uma pessoa.
import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { intelClients } from './intel-clients';

export const clientAccessLinks = pgTable('client_access_links', {
  id: text('id').primaryKey(),
  clientId: text('client_id').notNull().references(() => intelClients.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
}, (t) => [index('client_access_links_client_idx').on(t.clientId)]);
