// Persistência do CMS editorial (porta EditorialStore do @ln/editorial; contrato em
// packages/editorial/docs/editorial-store-contract.md). O registro inteiro vive em `record json` (não jsonb: preserva o texto e a ordem das chaves) (a porta troca o
// registro por inteiro); as colunas escalares existem só para índice/filtro. Dono: Frente 02 — LN Backend Engineer
// (proposta; o Chief Architect pode regenerar a migração no merge). `editorial_correction.record` contém DADO PESSOAL
// (contato e nome do requerente): classe `personal`, acesso restrito, o contato nunca sai em API.
import { bigserial, boolean, check, index, integer, json, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const editorialArticle = pgTable(
  'editorial_article',
  {
    articleId: text('article_id').primaryKey(),
    status: text('status').notNull(),
    editoria: text('editoria').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    record: json('record').notNull(),
  },
  (t) => [index('editorial_article_status_idx').on(t.status, t.editoria, t.updatedAt)],
);

export const editorialCorrection = pgTable(
  'editorial_correction',
  {
    id: text('id').primaryKey(),
    articleId: text('article_id').notNull(),
    state: text('state').notNull(),
    kind: text('kind').notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull(),
    record: json('record').notNull(),
  },
  (t) => [index('editorial_correction_state_idx').on(t.state, t.receivedAt), index('editorial_correction_article_idx').on(t.articleId)],
);

export const editorialSourceState = pgTable('editorial_source_state', {
  sourceId: text('source_id').primaryKey(),
  enabled: boolean('enabled').notNull(),
  termsStatus: text('terms_status').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  record: json('record').notNull(),
});

/** Somente-acréscimo (trigger na migração); listAudit = ORDER BY id. */
export const editorialAudit = pgTable('editorial_audit', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  at: text('at').notNull(),
  record: json('record').notNull(),
});

/**
 * Reavaliação das matérias barradas (pedido do proprietário, 17/12/2026: reprocessamento editorial NÃO destrutivo). Somente-acréscimo
 * (trigger na migração): o registro original em `editorial_article` nunca muda; cada versão do classificador grava UMA linha por matéria
 * (`versao`), com a nota 0–100, a faixa, a proposta de fila e, em `record`, a decisão original (status, bloqueios, achados), título, link,
 * fonte, datas e a justificativa por critério.
 */
export const editorialReavaliacao = pgTable(
  'editorial_reavaliacao',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    articleId: text('article_id').notNull(),
    versao: text('versao').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    nota: integer('nota').notNull(),
    faixa: text('faixa').notNull(),
    proposta: text('proposta').notNull(),
    editoria: text('editoria').notNull(),
    sourceId: text('source_id').notNull(),
    motivoOriginal: text('motivo_original').notNull(),
    record: json('record').notNull(),
  },
  (t) => [
    uniqueIndex('editorial_reavaliacao_artigo_versao_uq').on(t.articleId, t.versao),
    index('editorial_reavaliacao_fila_idx').on(t.versao, t.proposta, t.nota),
    check('editorial_reavaliacao_nota', sql`${t.nota} BETWEEN 0 AND 100`),
    check('editorial_reavaliacao_faixa', sql`${t.faixa} IN ('alta', 'relevante', 'monitoramento', 'descarte')`),
    check('editorial_reavaliacao_proposta', sql`${t.proposta} IN ('reentrada', 'revisao', 'monitorar', 'descartar')`),
  ],
);

/** Decisões humanas (e do sistema) sobre a fila de reavaliação. Somente-acréscimo: vale a mais recente por matéria. */
export const editorialReavaliacaoDecisao = pgTable(
  'editorial_reavaliacao_decisao',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    articleId: text('article_id').notNull(),
    decisao: text('decisao').notNull(),
    usuario: text('usuario').notNull(),
    motivo: text('motivo'),
    at: timestamp('at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('editorial_reavaliacao_decisao_artigo_idx').on(t.articleId, t.id),
    check('editorial_reavaliacao_decisao_valor', sql`${t.decisao} IN ('aprovar', 'recusar', 'monitorar', 'reentrou', 'reentrada_falhou')`),
  ],
);
