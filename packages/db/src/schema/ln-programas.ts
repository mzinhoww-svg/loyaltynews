// LN 2027, Fase 1 (DP-139): base de programas de fidelidade e marcas/logos, alimentada pelo Studio.
// Regras do pacote (docs/ln-2027/pacote/04-dados/modelos.ts.txt):
//  - todo dado factual tem fonte por bloco (ln_sources + ln_source_links) e data de verificação;
//  - só o que está publicado e não é exemplo aparece no site: a leitura pública usa `published` (foto da versão no ar) e `example = false`;
//  - editar um programa publicado mexe só nas colunas de trabalho; a foto `published` segue no ar até a nova publicação;
//  - marca `aprovado` exige arquivo, URL de origem e data do download (CHECK no banco);
//  - toda transição grava ln_revisions (quem, quando, de/para, comentário, diff).
// Sem dado pessoal: autores e responsáveis são ids de usuário do Studio.
import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

const SLUG = `'^[a-z0-9]+(-[a-z0-9]+)*$'`;
const STATUS_EDITORIAL = `('rascunho', 'em_revisao', 'publicado', 'despublicado')`;

export const lnBrands = pgTable(
  'ln_brands',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    officialName: text('official_name').notNull(),
    website: text('website'),
    logoPath: text('logo_path'),
    logoDarkPath: text('logo_dark_path'),
    logoMonoPath: text('logo_mono_path'),
    logoOriginUrl: text('logo_origin_url'),
    downloadedAt: text('downloaded_at'),
    downloadedBy: text('downloaded_by'),
    manualRules: text('manual_rules'),
    minSizePx: integer('min_size_px'),
    /** Onde a equipe deve procurar o kit oficial (sala de imprensa); entra na lista de pendências. */
    whereToLook: text('where_to_look'),
    status: text('status').notNull().default('pendente'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('ln_brands_slug_uq').on(t.slug),
    index('ln_brands_status_idx').on(t.status),
    check('ln_brands_slug', sql.raw(`"slug" ~ ${SLUG} AND char_length("slug") <= 60`)),
    check('ln_brands_status', sql`${t.status} IN ('pendente', 'aprovado', 'retirado')`),
    check('ln_brands_aprovado', sql`${t.status} <> 'aprovado' OR (${t.logoPath} IS NOT NULL AND ${t.logoOriginUrl} IS NOT NULL AND ${t.downloadedAt} IS NOT NULL)`),
    check('ln_brands_urls', sql`(${t.website} IS NULL OR ${t.website} LIKE 'https://%') AND (${t.logoOriginUrl} IS NULL OR ${t.logoOriginUrl} LIKE 'https://%') AND (${t.whereToLook} IS NULL OR ${t.whereToLook} LIKE 'https://%')`),
    check('ln_brands_logo_path', sql`(${t.logoPath} IS NULL OR ${t.logoPath} ~ '^/brands/[a-z0-9-]+/logo(-negativo|-mono)?\\.(svg|png)$') AND (${t.logoDarkPath} IS NULL OR ${t.logoDarkPath} ~ '^/brands/[a-z0-9-]+/logo-negativo\\.(svg|png)$') AND (${t.logoMonoPath} IS NULL OR ${t.logoMonoPath} ~ '^/brands/[a-z0-9-]+/logo-mono\\.(svg|png)$')`),
    check('ln_brands_data', sql`${t.downloadedAt} IS NULL OR ${t.downloadedAt} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`),
    check('ln_brands_textos', sql`char_length(${t.officialName}) BETWEEN 2 AND 80 AND (${t.manualRules} IS NULL OR char_length(${t.manualRules}) <= 1000)`),
  ],
);

export const lnPrograms = pgTable(
  'ln_programs',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    brandId: text('brand_id').references(() => lnBrands.id, { onDelete: 'set null' }),
    company: text('company'),
    kind: text('kind').notNull(),
    website: text('website'),
    summary: text('summary'),
    /** null = não informado. */
    hasClub: boolean('has_club'),
    clubName: text('club_name'),
    tiers: jsonb('tiers').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    /** ids de outros programas (ln_programs.id) para onde se transfere pontos. */
    transferPartners: jsonb('transfer_partners').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    earnRules: text('earn_rules'),
    redeemRules: text('redeem_rules'),
    pointsValidity: text('points_validity'),
    notes: text('notes'),
    status: text('status').notNull().default('rascunho'),
    ownerId: text('owner_id'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    example: boolean('example').notNull().default(false),
    /** Foto da versão no ar (com as fontes de cada bloco). null = nada no ar. */
    published: jsonb('published'),
    /** LN 2027, Fase 2: id do programa no motor do Intelligence (livelo, smiles...), para ligar as campanhas (loyalty_campaigns). */
    motorProgramId: text('motor_program_id'),
  },
  (t) => [
    uniqueIndex('ln_programs_slug_uq').on(t.slug),
    uniqueIndex('ln_programs_motor_uq').on(t.motorProgramId),
    index('ln_programs_status_idx').on(t.status),
    index('ln_programs_kind_idx').on(t.kind),
    check('ln_programs_slug', sql.raw(`"slug" ~ ${SLUG} AND char_length("slug") <= 60`)),
    check('ln_programs_kind', sql`${t.kind} IN ('aerea', 'banco', 'coalizao', 'varejo', 'cashback', 'hotelaria', 'cartao', 'outro')`),
    check('ln_programs_status', sql.raw(`"status" IN ${STATUS_EDITORIAL}`)),
    check('ln_programs_summary', sql`${t.summary} IS NULL OR char_length(${t.summary}) <= 280`),
    check('ln_programs_website', sql`${t.website} IS NULL OR ${t.website} LIKE 'https://%'`),
    check('ln_programs_textos', sql`char_length(${t.name}) BETWEEN 2 AND 80 AND (${t.company} IS NULL OR char_length(${t.company}) <= 120) AND (${t.clubName} IS NULL OR char_length(${t.clubName}) <= 80)
      AND (${t.earnRules} IS NULL OR char_length(${t.earnRules}) <= 4000) AND (${t.redeemRules} IS NULL OR char_length(${t.redeemRules}) <= 4000)
      AND (${t.pointsValidity} IS NULL OR char_length(${t.pointsValidity}) <= 1000) AND (${t.notes} IS NULL OR char_length(${t.notes}) <= 2000)`),
    // Exemplo nunca vai ao ar: a foto publicada de um registro de exemplo é recusada pelo próprio banco.
    check('ln_programs_exemplo', sql`NOT (${t.example} AND ${t.published} IS NOT NULL)`),
  ],
);

export const lnSources = pgTable(
  'ln_sources',
  {
    id: text('id').primaryKey(),
    url: text('url').notNull(),
    title: text('title').notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull(),
    verifiedBy: text('verified_by').notNull(),
    note: text('note'),
  },
  (t) => [
    check('ln_sources_url', sql`${t.url} LIKE 'https://%' AND char_length(${t.url}) <= 500`),
    check('ln_sources_textos', sql`char_length(${t.title}) BETWEEN 2 AND 200 AND (${t.note} IS NULL OR char_length(${t.note}) <= 500)`),
  ],
);

export const lnSourceLinks = pgTable(
  'ln_source_links',
  {
    sourceId: text('source_id').notNull().references(() => lnSources.id, { onDelete: 'cascade' }),
    entity: text('entity').notNull(),
    entityId: text('entity_id').notNull(),
    block: text('block').notNull(),
  },
  (t) => [
    primaryKey({ name: 'ln_source_links_pk', columns: [t.sourceId, t.entity, t.entityId, t.block] }),
    index('ln_source_links_entidade_idx').on(t.entity, t.entityId),
    check('ln_source_links_entity', sql`${t.entity} IN ('program', 'campaign', 'program_change')`),
    check('ln_source_links_block', sql`${t.block} ~ '^[a-z_]{2,30}$'`),
  ],
);

export const lnProgramChanges = pgTable(
  'ln_program_changes',
  {
    id: text('id').primaryKey(),
    programId: text('program_id').notNull().references(() => lnPrograms.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    category: text('category').notNull(),
    summary: text('summary').notNull(),
    sourceId: text('source_id').notNull().references(() => lnSources.id, { onDelete: 'restrict' }),
    newsId: text('news_id'),
    status: text('status').notNull().default('rascunho'),
    example: boolean('example').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('ln_program_changes_programa_idx').on(t.programId, t.date),
    check('ln_program_changes_data', sql`${t.date} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`),
    check('ln_program_changes_categoria', sql`${t.category} IN ('regras', 'parceiros', 'clube', 'validade', 'nome_marca', 'outro')`),
    check('ln_program_changes_status', sql.raw(`"status" IN ${STATUS_EDITORIAL}`)),
    check('ln_program_changes_resumo', sql`char_length(${t.summary}) BETWEEN 10 AND 300`),
  ],
);

export const lnRevisions = pgTable(
  'ln_revisions',
  {
    id: text('id').primaryKey(),
    entity: text('entity').notNull(),
    entityId: text('entity_id').notNull(),
    authorId: text('author_id').notNull(),
    fromStatus: text('from_status').notNull(),
    toStatus: text('to_status').notNull(),
    comment: text('comment'),
    diff: jsonb('diff'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    index('ln_revisions_entidade_idx').on(t.entity, t.entityId, t.createdAt),
    check('ln_revisions_entity', sql`${t.entity} IN ('program', 'campaign', 'brand', 'program_change')`),
    check('ln_revisions_comment', sql`${t.comment} IS NULL OR char_length(${t.comment}) <= 1000`),
  ],
);

/** Notícias da LN ligadas a um programa (o redator confirma a sugestão automática). */
export const lnProgramNews = pgTable(
  'ln_program_news',
  {
    programId: text('program_id').notNull().references(() => lnPrograms.id, { onDelete: 'cascade' }),
    newsId: text('news_id').notNull(),
    confirmedBy: text('confirmed_by').notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ name: 'ln_program_news_pk', columns: [t.programId, t.newsId] }), index('ln_program_news_noticia_idx').on(t.newsId)],
);
