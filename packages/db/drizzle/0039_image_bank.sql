-- Banco de imagens próprio (packages/editorial/src/images/bank.ts): endereço, crédito, link e base de direito das fotos já usadas nas matérias,
-- com etiquetas para reaproveitar quando a página da fonte não declara imagem. Só endereço de imagem; nenhum dado pessoal.
CREATE TABLE "image_bank" (
	"id" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"credit" text NOT NULL,
	"credit_link" text NOT NULL,
	"basis" jsonb NOT NULL,
	"alt" text,
	"tags" text[] NOT NULL,
	"editoria" text,
	"source_id" text,
	"origin" text NOT NULL,
	"first_article_id" text,
	"use_count" integer DEFAULT 0 NOT NULL,
	"last_used_at" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "image_bank_url_https" CHECK ("image_bank"."url" ~ '^https://'),
	CONSTRAINT "image_bank_origin" CHECK ("image_bank"."origin" in ('materia', 'curadoria')),
	CONSTRAINT "image_bank_credit_len" CHECK (char_length("image_bank"."credit") between 1 and 300)
);
--> statement-breakpoint
CREATE INDEX "image_bank_tags_idx" ON "image_bank" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "image_bank_editoria_idx" ON "image_bank" USING btree ("editoria");