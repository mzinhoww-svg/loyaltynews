CREATE TABLE "blog_artigos" (
	"sorank_article_id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"meta_description" text NOT NULL,
	"content_html" text NOT NULL,
	"featured_image_url" text,
	"featured_image_alt" text,
	"language" text NOT NULL,
	"business_name" text NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"correcoes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "blog_artigos_slug" UNIQUE("slug"),
	CONSTRAINT "blog_artigos_slug_formato" CHECK ("blog_artigos"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "blog_artigos_datas" CHECK ("blog_artigos"."updated_at" >= "blog_artigos"."published_at")
);
--> statement-breakpoint
CREATE TABLE "blog_correcoes" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"sorank_article_id" text NOT NULL,
	"mudancas" jsonb NOT NULL,
	"anterior" jsonb NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	"desfeito_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "blog_entregas" (
	"chave_idem" text PRIMARY KEY NOT NULL,
	"evento" text NOT NULL,
	"alvo" text,
	"iniciada_em" timestamp with time zone NOT NULL,
	"status" integer,
	"resposta" jsonb,
	CONSTRAINT "blog_entregas_so_sucesso" CHECK ("blog_entregas"."status" IS NULL OR "blog_entregas"."status" BETWEEN 200 AND 299)
);
--> statement-breakpoint
CREATE TABLE "blog_estado" (
	"chave" text PRIMARY KEY NOT NULL,
	"valor" text NOT NULL,
	"atualizado_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blog_correcoes" ADD CONSTRAINT "blog_correcoes_sorank_article_id_blog_artigos_sorank_article_id_fk" FOREIGN KEY ("sorank_article_id") REFERENCES "public"."blog_artigos"("sorank_article_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blog_artigos_publicacao" ON "blog_artigos" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "blog_correcoes_artigo" ON "blog_correcoes" USING btree ("sorank_article_id","id");