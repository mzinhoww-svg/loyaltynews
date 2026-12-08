-- Monitor regulatório (Motor do Intelligence, M3-2): publicações oficiais sobre fidelidade tiradas da coleta (título, link, data,
-- classificação). Sem texto da página e sem dado pessoal.
CREATE TABLE "regulatory_items" (
	"id" text PRIMARY KEY NOT NULL,
	"source_id" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"published_at" timestamp with time zone,
	"kind" text NOT NULL,
	"bill" text,
	"topics" jsonb NOT NULL,
	"detected_at" timestamp with time zone NOT NULL,
	CONSTRAINT "regulatory_items_kind" CHECK ("regulatory_items"."kind" in ('projeto_de_lei', 'decisao', 'norma', 'noticia')),
	CONSTRAINT "regulatory_items_title_len" CHECK (char_length("regulatory_items"."title") <= 200)
);
--> statement-breakpoint
CREATE INDEX "regulatory_items_detected_idx" ON "regulatory_items" USING btree ("detected_at");