-- Carga retroativa do radar (Motor do Intelligence, M1-1): progresso da leitura do arquivo público de cada blog (fonte + busca,
-- próxima página, situação). Só progresso, nenhum dado pessoal.
CREATE TABLE "radar_backfill" (
	"source_id" text NOT NULL,
	"query" text NOT NULL,
	"next_page" integer NOT NULL,
	"status" text NOT NULL,
	"pages" integer NOT NULL,
	"signals" integer NOT NULL,
	"oldest_seen" timestamp with time zone,
	"last_error" text,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "radar_backfill_source_id_query_pk" PRIMARY KEY("source_id","query"),
	CONSTRAINT "radar_backfill_status" CHECK ("radar_backfill"."status" in ('andando', 'concluida', 'bloqueada')),
	CONSTRAINT "radar_backfill_error_len" CHECK ("radar_backfill"."last_error" IS NULL OR char_length("radar_backfill"."last_error") <= 200)
);
