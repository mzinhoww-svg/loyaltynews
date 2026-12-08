-- Alertas de oferta forte (Motor do Intelligence, M2-5): campanha ao vivo com nota 80+, uma vez por campanha; vista no Studio.
-- Só fatos curtos da campanha, sem dado pessoal.
CREATE TABLE "offer_alerts" (
	"campaign_id" text PRIMARY KEY NOT NULL,
	"pair_key" text NOT NULL,
	"label" text NOT NULL,
	"score" integer NOT NULL,
	"bonus_pct" integer,
	"first_seen_at" timestamp with time zone NOT NULL,
	"alerted_at" timestamp with time zone NOT NULL,
	"seen_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "offer_alerts_alerted_idx" ON "offer_alerts" USING btree ("alerted_at");