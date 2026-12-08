-- Preço do milheiro citado nas fontes (Motor do Intelligence, M0-5): só o fato publicado (programa, valor por mil, tipo, fonte, link,
-- data). Base do Termômetro do milheiro. Nenhum dado pessoal.
CREATE TABLE "mile_price_quotes" (
	"id" text PRIMARY KEY NOT NULL,
	"program" text NOT NULL,
	"price_brl" real NOT NULL,
	"kind" text NOT NULL,
	"source_id" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"extracted_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mile_price_quotes_kind" CHECK ("mile_price_quotes"."kind" in ('custo_campanha', 'citado')),
	CONSTRAINT "mile_price_quotes_price" CHECK ("mile_price_quotes"."price_brl" >= 5 AND "mile_price_quotes"."price_brl" <= 80),
	CONSTRAINT "mile_price_quotes_title_len" CHECK (char_length("mile_price_quotes"."title") <= 200)
);
--> statement-breakpoint
CREATE INDEX "mile_price_quotes_program_idx" ON "mile_price_quotes" USING btree ("program","observed_at");--> statement-breakpoint
CREATE INDEX "mile_price_quotes_url_idx" ON "mile_price_quotes" USING btree ("url");