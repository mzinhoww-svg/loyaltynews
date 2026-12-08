-- Campanhas de fidelidade consolidadas (Motor do Intelligence, Fase 0, M0-4): leituras de campaign_signals agrupadas por movimento,
-- com situação e Nota da oferta (score_version). Só fatos curtos e o link da primeira fonte; nenhum dado pessoal.
CREATE TABLE "loyalty_campaigns" (
	"id" text PRIMARY KEY NOT NULL,
	"pair_key" text NOT NULL,
	"kind" text NOT NULL,
	"origin" text,
	"destination" text,
	"beneficiary" text,
	"bonus_pct" integer,
	"all_partners" boolean NOT NULL,
	"flash" boolean NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"first_seen_precision" text NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"valid_from" timestamp with time zone,
	"valid_to" timestamp with time zone,
	"official_confirmed" boolean NOT NULL,
	"retroactive" boolean NOT NULL,
	"label" text NOT NULL,
	"signal_count" integer NOT NULL,
	"first_source_id" text NOT NULL,
	"first_url" text NOT NULL,
	"status" text NOT NULL,
	"score" integer,
	"score_badge" text,
	"score_sample" integer,
	"pair_mean" real,
	"pair_max" integer,
	"score_version" text,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "loyalty_campaigns_status" CHECK ("loyalty_campaigns"."status" in ('vigente', 'vigente_estimada', 'encerrada')),
	CONSTRAINT "loyalty_campaigns_score" CHECK ("loyalty_campaigns"."score" IS NULL OR ("loyalty_campaigns"."score" >= 0 AND "loyalty_campaigns"."score" <= 100)),
	CONSTRAINT "loyalty_campaigns_beneficiary" CHECK ("loyalty_campaigns"."beneficiary" IS NULL OR "loyalty_campaigns"."beneficiary" in ('latam', 'gol', 'azul'))
);
--> statement-breakpoint
CREATE INDEX "loyalty_campaigns_pair_idx" ON "loyalty_campaigns" USING btree ("pair_key","first_seen_at");--> statement-breakpoint
CREATE INDEX "loyalty_campaigns_first_seen_idx" ON "loyalty_campaigns" USING btree ("first_seen_at");