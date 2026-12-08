-- Fotos dos produtos do Intelligence (Motor, Fase 1): resultado calculado por produto e período, com versão da metodologia e portões
-- de qualidade. Só agregados de campanhas públicas; nenhum dado pessoal.
CREATE TABLE "intel_snapshots" (
	"product" text NOT NULL,
	"period" text NOT NULL,
	"payload" jsonb NOT NULL,
	"methodology" text NOT NULL,
	"gates_ok" boolean NOT NULL,
	"gate_notes" jsonb NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "intel_snapshots_product_period_pk" PRIMARY KEY("product","period")
);
