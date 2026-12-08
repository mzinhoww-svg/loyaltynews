-- Detector de mudança de regra (Motor do Intelligence, M1-6): impressão das frases das páginas de regulamento dos programas
-- (hash curto, nunca o texto) e o registro das mudanças com até 5 trechos curtos. Sem dado pessoal.
CREATE TABLE "rule_changes" (
	"id" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"source_id" text NOT NULL,
	"detected_at" timestamp with time zone NOT NULL,
	"added" integer NOT NULL,
	"removed" integer NOT NULL,
	"excerpts" jsonb NOT NULL,
	"topics" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rule_pages" (
	"url" text PRIMARY KEY NOT NULL,
	"source_id" text NOT NULL,
	"content_hash" text,
	"sentence_hashes" jsonb NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"changed_at" timestamp with time zone,
	"last_error" text,
	CONSTRAINT "rule_pages_error_len" CHECK ("rule_pages"."last_error" IS NULL OR char_length("rule_pages"."last_error") <= 200)
);
--> statement-breakpoint
CREATE INDEX "rule_changes_detected_idx" ON "rule_changes" USING btree ("detected_at");