// Blog do portal (/blog). Os artigos entram pelo webhook no contrato do Sorank (versão 2); a produção própria usa a mesma porta.
//  - blog_artigos: `sorank_article_id` é a única chave de busca; `published_at` e `slug` nunca mudam depois de criados;
//  - blog_correcoes: uma linha por correção de auditoria, com o que havia antes, para desfazer;
//  - blog_entregas: Idempotency-Key já aplicada, com a resposta dada, ou em processamento;
//  - blog_estado: última chave do IndexNow.
import { bigserial, check, index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const blogArtigos = pgTable(
  'blog_artigos',
  {
    sorankArticleId: text('sorank_article_id').primaryKey(),
    slug: text('slug').notNull().unique('blog_artigos_slug'),
    title: text('title').notNull(),
    metaDescription: text('meta_description').notNull(),
    contentHtml: text('content_html').notNull(),
    featuredImageUrl: text('featured_image_url'),
    featuredImageAlt: text('featured_image_alt'),
    language: text('language').notNull(),
    /** `business.name` do pedido: autor e publisher dos dados estruturados. */
    businessName: text('business_name').notNull(),
    revision: integer('revision').notNull().default(0),
    /** Correções de auditoria em vigor (title, h1, meta_description, content, images, json_ld): vencem os valores acima, que ficam intactos. */
    correcoes: jsonb('correcoes').notNull().default({}),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('blog_artigos_publicacao').on(t.publishedAt),
    check('blog_artigos_slug_formato', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check('blog_artigos_datas', sql`${t.updatedAt} >= ${t.publishedAt}`),
  ],
);

export const blogCorrecoes = pgTable(
  'blog_correcoes',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    sorankArticleId: text('sorank_article_id').notNull().references(() => blogArtigos.sorankArticleId, { onDelete: 'cascade' }),
    /** `changes` recebido, já limpo. */
    mudancas: jsonb('mudancas').notNull(),
    /** `blog_artigos.correcoes` antes desta. */
    anterior: jsonb('anterior').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull(),
    desfeitoEm: timestamp('desfeito_em', { withTimezone: true }),
  },
  (t) => [index('blog_correcoes_artigo').on(t.sorankArticleId, t.id)],
);

export const blogEntregas = pgTable(
  'blog_entregas',
  {
    chaveIdem: text('chave_idem').primaryKey(),
    evento: text('evento').notNull(),
    /** Artigo tocado; a entrega some junto com ele. */
    alvo: text('alvo'),
    iniciadaEm: timestamp('iniciada_em', { withTimezone: true }).notNull(),
    /** Vazios enquanto a entrega está em processamento. Só resposta 2xx é guardada. */
    status: integer('status'),
    resposta: jsonb('resposta'),
  },
  (t) => [check('blog_entregas_so_sucesso', sql`${t.status} IS NULL OR ${t.status} BETWEEN 200 AND 299`)],
);

export const blogEstado = pgTable('blog_estado', {
  chave: text('chave').primaryKey(),
  valor: text('valor').notNull(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull(),
});
