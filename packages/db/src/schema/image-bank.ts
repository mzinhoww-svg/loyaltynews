// Banco de imagens próprio (pedido do proprietário, 07/12/2026): fotos reais já usadas nas matérias publicadas, com crédito, link e base de
// direito de origem, mais etiquetas (editoria, marca, tema, fonte) para reaproveitar quando a página da fonte não declara imagem. Ordem da
// Fábrica: og:image da página → banco por etiquetas → imagem padrão da editoria. Guarda só o ENDEREÇO da imagem (nada de arquivo) e nenhum dado pessoal.
import { check, index, integer, jsonb, pgTable, text, timestamp, boolean } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const imageBank = pgTable(
  'image_bank',
  {
    /** sha256 do endereço normalizado: a mesma imagem nunca entra duas vezes. */
    id: text('id').primaryKey(),
    url: text('url').notNull(),
    credit: text('credit').notNull(),
    creditLink: text('credit_link').notNull(),
    /** ImageRightsBasis de @ln/editorial (kind, reference, registeredAt, validatedBy) herdada da matéria de origem. */
    basis: jsonb('basis').notNull(),
    alt: text('alt'),
    /** Etiquetas `tipo:valor` (editoria:pontos, marca:livelo, tema:cartao, fonte:<id>). */
    tags: text('tags').array().notNull(),
    editoria: text('editoria'),
    sourceId: text('source_id'),
    /** 'materia' = reaproveitada de matéria publicada; 'curadoria' = cadastrada pela redação. */
    origin: text('origin').notNull(),
    firstArticleId: text('first_article_id'),
    useCount: integer('use_count').notNull().default(0),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('image_bank_tags_idx').using('gin', t.tags),
    index('image_bank_editoria_idx').on(t.editoria),
    check('image_bank_url_https', sql`${t.url} ~ '^https://'`),
    check('image_bank_origin', sql`${t.origin} in ('materia', 'curadoria')`),
    check('image_bank_credit_len', sql`char_length(${t.credit}) between 1 and 300`),
  ],
);
