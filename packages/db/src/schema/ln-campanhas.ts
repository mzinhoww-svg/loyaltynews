// LN 2027, Fase 2 (DP-139): curadoria das campanhas de fidelidade para /campanhas e o módulo "Promoções dos programas" do Studio.
// As campanhas em si continuam em loyalty_campaigns (motor do Intelligence, a mesma base de /indicadores). Esta tabela guarda só o que
// a redação acrescenta: endereço, conferência (quem e quando), descarte de leitura errada, condições, link de participação, segmentos e
// patrocínio (o comercial marca, a chefia aprova). Campanha descartada não aparece no site nem conta para a previsão.
import { boolean, check, index, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { loyaltyCampaigns } from './loyalty-campaigns';
import { lnBrands } from './ln-programas';

export const lnCampaignCuration = pgTable(
  'ln_campaign_curation',
  {
    campaignId: text('campaign_id').primaryKey().references(() => loyaltyCampaigns.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    /** para_verificar (padrão), verificada, descartada. */
    state: text('state').notNull().default('para_verificar'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    verifiedBy: text('verified_by'),
    conditions: text('conditions'),
    howToUrl: text('how_to_url'),
    segments: jsonb('segments').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    sponsored: boolean('sponsored').notNull().default(false),
    sponsorBrandId: text('sponsor_brand_id').references(() => lnBrands.id, { onDelete: 'restrict' }),
    /** nao (sem patrocínio), pendente (comercial marcou), aprovado (chefia aprovou). Só aprovado mostra o selo. */
    sponsorStatus: text('sponsor_status').notNull().default('nao'),
    note: text('note'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    updatedBy: text('updated_by').notNull(),
  },
  (t) => [
    uniqueIndex('ln_campaign_curation_slug_uq').on(t.slug),
    index('ln_campaign_curation_state_idx').on(t.state),
    check('ln_campaign_curation_slug', sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(${t.slug}) <= 120`),
    check('ln_campaign_curation_state', sql`${t.state} IN ('para_verificar', 'verificada', 'descartada')`),
    check('ln_campaign_curation_verificada', sql`${t.state} <> 'verificada' OR (${t.verifiedAt} IS NOT NULL AND ${t.verifiedBy} IS NOT NULL)`),
    check('ln_campaign_curation_patrocinio', sql`${t.sponsorStatus} IN ('nao', 'pendente', 'aprovado') AND (${t.sponsored} = (${t.sponsorStatus} <> 'nao')) AND (NOT ${t.sponsored} OR ${t.sponsorBrandId} IS NOT NULL)`),
    check('ln_campaign_curation_textos', sql`(${t.conditions} IS NULL OR char_length(${t.conditions}) <= 2000) AND (${t.note} IS NULL OR char_length(${t.note}) <= 1000)
      AND (${t.howToUrl} IS NULL OR (${t.howToUrl} LIKE 'https://%' AND char_length(${t.howToUrl}) <= 500))`),
  ],
);
