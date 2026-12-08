// Alertas do Market Data (UX, fase A): o leitor pede aviso quando um par de transferência voltar (ou passar de um bônus mínimo).
// Só registra o pedido; NADA é enviado enquanto o envio de e-mail estiver desligado (a primeira mensagem será a confirmação).
// Dado pessoal mínimo: e-mail, par e limiar; sem IP nem navegador.
import { check, index, integer, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const marketAlerts = pgTable(
  'market_alerts',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    /** Chave do par (`transfer_bonus|livelo|smiles`) ou `*` para qualquer par. */
    pairKey: text('pair_key').notNull(),
    /** Só avisa se o bônus for igual ou maior que este valor (null = qualquer bônus). */
    minBonus: integer('min_bonus'),
    status: text('status').notNull().default('aguardando_confirmacao'),
    consentimentoEm: timestamp('consentimento_em', { withTimezone: true }).notNull(),
    consentimentoVersao: text('consentimento_versao').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    unique('market_alerts_email_par').on(t.email, t.pairKey),
    index('market_alerts_pair').on(t.pairKey),
    check('market_alerts_status', sql`${t.status} IN ('aguardando_confirmacao', 'confirmada')`),
    check('market_alerts_len', sql`char_length(${t.email}) <= 320 AND char_length(${t.pairKey}) <= 80 AND (${t.minBonus} IS NULL OR ${t.minBonus} BETWEEN 1 AND 500)`),
  ],
);
