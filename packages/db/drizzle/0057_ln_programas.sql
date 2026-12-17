-- LN 2027, Fase 1 (DP-139): base de programas de fidelidade, marcas/logos, fontes por bloco, mudanças de programa, revisões e
-- notícias ligadas. Só o publicado e não exemplo aparece no site; marca aprovada exige arquivo, origem e data do download.
CREATE TABLE "ln_brands" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"official_name" text NOT NULL,
	"website" text,
	"logo_path" text,
	"logo_dark_path" text,
	"logo_mono_path" text,
	"logo_origin_url" text,
	"downloaded_at" text,
	"downloaded_by" text,
	"manual_rules" text,
	"min_size_px" integer,
	"where_to_look" text,
	"status" text DEFAULT 'pendente' NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_brands_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") <= 60),
	CONSTRAINT "ln_brands_status" CHECK ("ln_brands"."status" IN ('pendente', 'aprovado', 'retirado')),
	CONSTRAINT "ln_brands_aprovado" CHECK ("ln_brands"."status" <> 'aprovado' OR ("ln_brands"."logo_path" IS NOT NULL AND "ln_brands"."logo_origin_url" IS NOT NULL AND "ln_brands"."downloaded_at" IS NOT NULL)),
	CONSTRAINT "ln_brands_urls" CHECK (("ln_brands"."website" IS NULL OR "ln_brands"."website" LIKE 'https://%') AND ("ln_brands"."logo_origin_url" IS NULL OR "ln_brands"."logo_origin_url" LIKE 'https://%') AND ("ln_brands"."where_to_look" IS NULL OR "ln_brands"."where_to_look" LIKE 'https://%')),
	CONSTRAINT "ln_brands_logo_path" CHECK (("ln_brands"."logo_path" IS NULL OR "ln_brands"."logo_path" ~ '^/brands/[a-z0-9-]+/logo(-negativo|-mono)?\.(svg|png)$') AND ("ln_brands"."logo_dark_path" IS NULL OR "ln_brands"."logo_dark_path" ~ '^/brands/[a-z0-9-]+/logo-negativo\.(svg|png)$') AND ("ln_brands"."logo_mono_path" IS NULL OR "ln_brands"."logo_mono_path" ~ '^/brands/[a-z0-9-]+/logo-mono\.(svg|png)$')),
	CONSTRAINT "ln_brands_data" CHECK ("ln_brands"."downloaded_at" IS NULL OR "ln_brands"."downloaded_at" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "ln_brands_textos" CHECK (char_length("ln_brands"."official_name") BETWEEN 2 AND 80 AND ("ln_brands"."manual_rules" IS NULL OR char_length("ln_brands"."manual_rules") <= 1000))
);
--> statement-breakpoint
CREATE TABLE "ln_program_changes" (
	"id" text PRIMARY KEY NOT NULL,
	"program_id" text NOT NULL,
	"date" text NOT NULL,
	"category" text NOT NULL,
	"summary" text NOT NULL,
	"source_id" text NOT NULL,
	"news_id" text,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"example" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_program_changes_data" CHECK ("ln_program_changes"."date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "ln_program_changes_categoria" CHECK ("ln_program_changes"."category" IN ('regras', 'parceiros', 'clube', 'validade', 'nome_marca', 'outro')),
	CONSTRAINT "ln_program_changes_status" CHECK ("status" IN ('rascunho', 'em_revisao', 'publicado', 'despublicado')),
	CONSTRAINT "ln_program_changes_resumo" CHECK (char_length("ln_program_changes"."summary") BETWEEN 10 AND 300)
);
--> statement-breakpoint
CREATE TABLE "ln_program_news" (
	"program_id" text NOT NULL,
	"news_id" text NOT NULL,
	"confirmed_by" text NOT NULL,
	"confirmed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_program_news_pk" PRIMARY KEY("program_id","news_id")
);
--> statement-breakpoint
CREATE TABLE "ln_programs" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"brand_id" text,
	"company" text,
	"kind" text NOT NULL,
	"website" text,
	"summary" text,
	"has_club" boolean,
	"club_name" text,
	"tiers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"transfer_partners" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"earn_rules" text,
	"redeem_rules" text,
	"points_validity" text,
	"notes" text,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"owner_id" text,
	"published_at" timestamp with time zone,
	"updated_at" timestamp with time zone NOT NULL,
	"verified_at" timestamp with time zone,
	"example" boolean DEFAULT false NOT NULL,
	"published" jsonb,
	CONSTRAINT "ln_programs_slug" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("slug") <= 60),
	CONSTRAINT "ln_programs_kind" CHECK ("ln_programs"."kind" IN ('aerea', 'banco', 'coalizao', 'varejo', 'cashback', 'hotelaria', 'cartao', 'outro')),
	CONSTRAINT "ln_programs_status" CHECK ("status" IN ('rascunho', 'em_revisao', 'publicado', 'despublicado')),
	CONSTRAINT "ln_programs_summary" CHECK ("ln_programs"."summary" IS NULL OR char_length("ln_programs"."summary") <= 280),
	CONSTRAINT "ln_programs_website" CHECK ("ln_programs"."website" IS NULL OR "ln_programs"."website" LIKE 'https://%'),
	CONSTRAINT "ln_programs_textos" CHECK (char_length("ln_programs"."name") BETWEEN 2 AND 80 AND ("ln_programs"."company" IS NULL OR char_length("ln_programs"."company") <= 120) AND ("ln_programs"."club_name" IS NULL OR char_length("ln_programs"."club_name") <= 80)
      AND ("ln_programs"."earn_rules" IS NULL OR char_length("ln_programs"."earn_rules") <= 4000) AND ("ln_programs"."redeem_rules" IS NULL OR char_length("ln_programs"."redeem_rules") <= 4000)
      AND ("ln_programs"."points_validity" IS NULL OR char_length("ln_programs"."points_validity") <= 1000) AND ("ln_programs"."notes" IS NULL OR char_length("ln_programs"."notes") <= 2000)),
	CONSTRAINT "ln_programs_exemplo" CHECK (NOT ("ln_programs"."example" AND "ln_programs"."published" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "ln_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"author_id" text NOT NULL,
	"from_status" text NOT NULL,
	"to_status" text NOT NULL,
	"comment" text,
	"diff" jsonb,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_revisions_entity" CHECK ("ln_revisions"."entity" IN ('program', 'campaign', 'brand', 'program_change')),
	CONSTRAINT "ln_revisions_comment" CHECK ("ln_revisions"."comment" IS NULL OR char_length("ln_revisions"."comment") <= 1000)
);
--> statement-breakpoint
CREATE TABLE "ln_source_links" (
	"source_id" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"block" text NOT NULL,
	CONSTRAINT "ln_source_links_pk" PRIMARY KEY("source_id","entity","entity_id","block"),
	CONSTRAINT "ln_source_links_entity" CHECK ("ln_source_links"."entity" IN ('program', 'campaign', 'program_change')),
	CONSTRAINT "ln_source_links_block" CHECK ("ln_source_links"."block" ~ '^[a-z_]{2,30}$')
);
--> statement-breakpoint
CREATE TABLE "ln_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"verified_at" timestamp with time zone NOT NULL,
	"verified_by" text NOT NULL,
	"note" text,
	CONSTRAINT "ln_sources_url" CHECK ("ln_sources"."url" LIKE 'https://%' AND char_length("ln_sources"."url") <= 500),
	CONSTRAINT "ln_sources_textos" CHECK (char_length("ln_sources"."title") BETWEEN 2 AND 200 AND ("ln_sources"."note" IS NULL OR char_length("ln_sources"."note") <= 500))
);
--> statement-breakpoint
ALTER TABLE "ln_program_changes" ADD CONSTRAINT "ln_program_changes_program_id_ln_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."ln_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_program_changes" ADD CONSTRAINT "ln_program_changes_source_id_ln_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."ln_sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_program_news" ADD CONSTRAINT "ln_program_news_program_id_ln_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."ln_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_programs" ADD CONSTRAINT "ln_programs_brand_id_ln_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."ln_brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_source_links" ADD CONSTRAINT "ln_source_links_source_id_ln_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."ln_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ln_brands_slug_uq" ON "ln_brands" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "ln_brands_status_idx" ON "ln_brands" USING btree ("status");--> statement-breakpoint
CREATE INDEX "ln_program_changes_programa_idx" ON "ln_program_changes" USING btree ("program_id","date");--> statement-breakpoint
CREATE INDEX "ln_program_news_noticia_idx" ON "ln_program_news" USING btree ("news_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ln_programs_slug_uq" ON "ln_programs" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "ln_programs_status_idx" ON "ln_programs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "ln_programs_kind_idx" ON "ln_programs" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "ln_revisions_entidade_idx" ON "ln_revisions" USING btree ("entity","entity_id","created_at");--> statement-breakpoint
CREATE INDEX "ln_source_links_entidade_idx" ON "ln_source_links" USING btree ("entity","entity_id");