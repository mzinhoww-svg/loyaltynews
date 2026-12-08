-- Clientes do piloto B2B do Intelligence (Motor, Fase 3) e seus relatórios (briefing semanal, painel trimestral). Só dados da
-- empresa e dados públicos do radar; nenhum contato pessoal (envio desligado).
CREATE TABLE "client_reports" (
	"client_id" text NOT NULL,
	"kind" text NOT NULL,
	"period" text NOT NULL,
	"payload" jsonb NOT NULL,
	"computed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "client_reports_client_id_kind_period_pk" PRIMARY KEY("client_id","kind","period"),
	CONSTRAINT "client_reports_kind" CHECK ("client_reports"."kind" in ('briefing', 'painel'))
);
--> statement-breakpoint
CREATE TABLE "intel_clients" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"own_programs" jsonb NOT NULL,
	"competitors" jsonb NOT NULL,
	"active" boolean NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "intel_clients_name_len" CHECK (char_length("intel_clients"."name") BETWEEN 2 AND 80)
);
--> statement-breakpoint
ALTER TABLE "client_reports" ADD CONSTRAINT "client_reports_client_id_intel_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."intel_clients"("id") ON DELETE cascade ON UPDATE no action;