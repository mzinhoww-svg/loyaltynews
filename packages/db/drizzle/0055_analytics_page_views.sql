-- Medição própria do portal (flag analytics): contagem agregada de visualizações por dia, caminho, categoria de origem e classe de
-- dispositivo. Sem cookie, sem identificador, sem IP e sem horário além do dia. Nada de dado pessoal.
CREATE TABLE "analytics_page_views" (
	"day" text NOT NULL,
	"path" text NOT NULL,
	"ref" text NOT NULL,
	"device" text NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "analytics_page_views_pk" PRIMARY KEY("day","path","ref","device"),
	CONSTRAINT "analytics_page_views_day" CHECK ("analytics_page_views"."day" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "analytics_page_views_ref" CHECK ("analytics_page_views"."ref" IN ('direto', 'busca', 'social', 'interno', 'outro')),
	CONSTRAINT "analytics_page_views_device" CHECK ("analytics_page_views"."device" IN ('mobile', 'tablet', 'desktop', 'desconhecido')),
	CONSTRAINT "analytics_page_views_path_len" CHECK (char_length("analytics_page_views"."path") <= 120),
	CONSTRAINT "analytics_page_views_views" CHECK ("analytics_page_views"."views" >= 0)
);
