// Medição própria do portal (@ln/analytics, flag `analytics`): contagem AGREGADA de visualizações de página, sem cookie, sem
// identificador e sem dado pessoal. Uma linha = (dia em America/Sao_Paulo, caminho normalizado, categoria de origem, classe de
// dispositivo) → quantas visualizações. Nenhum evento individual, IP, user agent ou horário além do dia é guardado.
import { sql } from 'drizzle-orm';
import { check, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

export const analyticsPageViews = pgTable(
  'analytics_page_views',
  {
    day: text('day').notNull(),
    path: text('path').notNull(),
    ref: text('ref').notNull(),
    device: text('device').notNull(),
    views: integer('views').notNull().default(0),
  },
  (t) => [
    primaryKey({ name: 'analytics_page_views_pk', columns: [t.day, t.path, t.ref, t.device] }),
    check('analytics_page_views_day', sql`${t.day} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'`),
    check('analytics_page_views_ref', sql`${t.ref} IN ('direto', 'busca', 'social', 'interno', 'outro')`),
    check('analytics_page_views_device', sql`${t.device} IN ('mobile', 'tablet', 'desktop', 'desconhecido')`),
    check('analytics_page_views_path_len', sql`char_length(${t.path}) <= 120`),
    check('analytics_page_views_views', sql`${t.views} >= 0`),
  ],
);
