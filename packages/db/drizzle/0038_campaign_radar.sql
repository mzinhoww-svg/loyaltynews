-- Radar de campanhas (packages/intelligence/src/campaigns): leituras de campanha extraídas dos itens coletados (só fatos curtos + título
-- e link da fonte, nunca o texto) e o rótulo do editor sobre contra-ataques. O índice crm_leads_descartado_idx que o drizzle-kit
-- propôs aqui já existe desde a 0031 (faltava só no snapshot) e foi tirado deste arquivo.
CREATE TABLE "campaign_feedback" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"trigger_id" text NOT NULL,
	"response_id" text NOT NULL,
	"tactical" boolean NOT NULL,
	"actor_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campaign_signals" (
	"id" text PRIMARY KEY NOT NULL,
	"source_id" text NOT NULL,
	"official" boolean NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"observed_at" timestamp with time zone NOT NULL,
	"precision" text NOT NULL,
	"kind" text NOT NULL,
	"origin" text,
	"destination" text,
	"beneficiary" text,
	"bonus_pct" integer,
	"all_partners" boolean NOT NULL,
	"flash" boolean NOT NULL,
	"valid_from" timestamp with time zone,
	"valid_to" timestamp with time zone,
	"confidence" real NOT NULL,
	"extracted_at" timestamp with time zone NOT NULL,
	CONSTRAINT "campaign_signals_title_len" CHECK (char_length("campaign_signals"."title") <= 200),
	CONSTRAINT "campaign_signals_precision" CHECK ("campaign_signals"."precision" in ('exact', 'day', 'fetched')),
	CONSTRAINT "campaign_signals_beneficiary" CHECK ("campaign_signals"."beneficiary" IS NULL OR "campaign_signals"."beneficiary" in ('latam', 'gol', 'azul'))
);
--> statement-breakpoint
CREATE INDEX "campaign_feedback_pair_idx" ON "campaign_feedback" USING btree ("trigger_id","response_id","at");--> statement-breakpoint
CREATE INDEX "campaign_signals_observed_idx" ON "campaign_signals" USING btree ("observed_at");--> statement-breakpoint
CREATE INDEX "campaign_signals_url_idx" ON "campaign_signals" USING btree ("url");