-- Paridades padrão de transferência (Motor do Intelligence, M1-4): curadas no Studio, sempre com link da fonte e data da
-- conferência. Sem dado pessoal (quem gravou fica na auditoria).
CREATE TABLE "transfer_parities" (
	"origin" text NOT NULL,
	"destination" text NOT NULL,
	"points_from" integer NOT NULL,
	"miles_to" integer NOT NULL,
	"source_url" text NOT NULL,
	"note" text,
	"verified_at" timestamp with time zone NOT NULL,
	CONSTRAINT "transfer_parities_origin_destination_pk" PRIMARY KEY("origin","destination"),
	CONSTRAINT "transfer_parities_ratio" CHECK ("transfer_parities"."points_from" > 0 AND "transfer_parities"."miles_to" > 0),
	CONSTRAINT "transfer_parities_url" CHECK ("transfer_parities"."source_url" LIKE 'https://%' AND char_length("transfer_parities"."source_url") <= 500),
	CONSTRAINT "transfer_parities_note_len" CHECK ("transfer_parities"."note" IS NULL OR char_length("transfer_parities"."note") <= 200)
);
