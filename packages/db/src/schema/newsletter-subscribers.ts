// Inscrições na The Loyal (DP-132): o leitor assina no portal com consentimento específico; NADA é enviado ainda (theLoyal, a entrega,
// segue desligada). Dado pessoal mínimo: e-mail (obrigatório) e nome (opcional). Sem IP, sem navegador. Quando a entrega ligar, cada
// inscrição recebe primeiro um e-mail de confirmação (dupla confirmação) antes de qualquer edição.
import { check, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const newsletterSubscribers = pgTable(
  'newsletter_subscribers',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull().unique(),
    nome: text('nome'),
    status: text('status').notNull().default('aguardando_confirmacao'),
    consentimentoEm: timestamp('consentimento_em', { withTimezone: true }).notNull(),
    consentimentoVersao: text('consentimento_versao').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
  },
  (t) => [
    check('newsletter_subscribers_status', sql`${t.status} IN ('aguardando_confirmacao', 'confirmada')`),
    check('newsletter_subscribers_len', sql`char_length(${t.email}) <= 320 AND (${t.nome} IS NULL OR char_length(${t.nome}) <= 120)`),
  ],
);
