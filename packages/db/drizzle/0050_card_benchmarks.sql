-- Benchmark de cartões (Motor do Intelligence, Fase 4): curado no Studio, sempre com link da fonte e data da conferência.
-- Sem dado pessoal (quem gravou fica na auditoria).
CREATE TABLE "card_benchmarks" (
	"id" text PRIMARY KEY NOT NULL,
	"issuer" text NOT NULL,
	"name" text NOT NULL,
	"program" text NOT NULL,
	"points_per_usd" real NOT NULL,
	"annual_fee_brl" integer,
	"min_income_brl" integer,
	"perks" text,
	"source_url" text NOT NULL,
	"verified_at" timestamp with time zone NOT NULL,
	CONSTRAINT "card_benchmarks_points" CHECK ("card_benchmarks"."points_per_usd" > 0 AND "card_benchmarks"."points_per_usd" <= 20),
	CONSTRAINT "card_benchmarks_fee" CHECK (("card_benchmarks"."annual_fee_brl" IS NULL OR "card_benchmarks"."annual_fee_brl" >= 0) AND ("card_benchmarks"."min_income_brl" IS NULL OR "card_benchmarks"."min_income_brl" >= 0)),
	CONSTRAINT "card_benchmarks_url" CHECK ("card_benchmarks"."source_url" LIKE 'https://%' AND char_length("card_benchmarks"."source_url") <= 500),
	CONSTRAINT "card_benchmarks_text_len" CHECK (char_length("card_benchmarks"."issuer") <= 60 AND char_length("card_benchmarks"."name") <= 80 AND ("card_benchmarks"."perks" IS NULL OR char_length("card_benchmarks"."perks") <= 200))
);
