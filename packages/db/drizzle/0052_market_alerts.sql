-- Alertas do Market Data (UX, fase A): pedido de aviso por par; nada é enviado enquanto o envio de e-mail estiver desligado.
-- Dado pessoal (restrito): sem IP nem navegador.
CREATE TABLE "market_alerts" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"pair_key" text NOT NULL,
	"min_bonus" integer,
	"status" text DEFAULT 'aguardando_confirmacao' NOT NULL,
	"consentimento_em" timestamp with time zone NOT NULL,
	"consentimento_versao" text NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "market_alerts_email_par" UNIQUE("email","pair_key"),
	CONSTRAINT "market_alerts_status" CHECK ("market_alerts"."status" IN ('aguardando_confirmacao', 'confirmada')),
	CONSTRAINT "market_alerts_len" CHECK (char_length("market_alerts"."email") <= 320 AND char_length("market_alerts"."pair_key") <= 80 AND ("market_alerts"."min_bonus" IS NULL OR "market_alerts"."min_bonus" BETWEEN 1 AND 500))
);
--> statement-breakpoint
CREATE INDEX "market_alerts_pair" ON "market_alerts" USING btree ("pair_key");
