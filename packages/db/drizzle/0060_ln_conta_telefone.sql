CREATE TABLE "ln_leitor_codigos" (
	"id" text PRIMARY KEY NOT NULL,
	"telefone" text NOT NULL,
	"codigo_hash" text NOT NULL,
	"destino" text,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"usado_em" timestamp with time zone,
	CONSTRAINT "ln_leitor_codigos_tentativas" CHECK ("ln_leitor_codigos"."tentativas" BETWEEN 0 AND 5)
);
--> statement-breakpoint
CREATE TABLE "ln_whatsapp_saida" (
	"id" text PRIMARY KEY NOT NULL,
	"leitor_id" text,
	"modelo" text NOT NULL,
	"estado" text DEFAULT 'retido' NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_whatsapp_saida_modelo" CHECK ("ln_whatsapp_saida"."modelo" IN ('codigo_entrada', 'alerta_campanhas')),
	CONSTRAINT "ln_whatsapp_saida_estado" CHECK ("ln_whatsapp_saida"."estado" IN ('retido', 'enviado'))
);
--> statement-breakpoint
ALTER TABLE "ln_leitores" DROP CONSTRAINT "ln_leitores_ativo_com_email";--> statement-breakpoint
ALTER TABLE "ln_leitores" DROP CONSTRAINT "ln_leitores_excluido";--> statement-breakpoint
ALTER TABLE "ln_leitores" ADD COLUMN "telefone" text;--> statement-breakpoint
ALTER TABLE "ln_whatsapp_saida" ADD CONSTRAINT "ln_whatsapp_saida_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ln_leitor_codigos_telefone_idx" ON "ln_leitor_codigos" USING btree ("telefone","criado_em");--> statement-breakpoint
CREATE INDEX "ln_whatsapp_saida_criado_idx" ON "ln_whatsapp_saida" USING btree ("criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "ln_leitores_telefone_uq" ON "ln_leitores" USING btree ("telefone");--> statement-breakpoint
ALTER TABLE "ln_leitores" ADD CONSTRAINT "ln_leitores_telefone" CHECK ("ln_leitores"."telefone" IS NULL OR "ln_leitores"."telefone" ~ '^\+55[1-9][0-9]9[0-9]{8}$');--> statement-breakpoint
ALTER TABLE "ln_leitores" ADD CONSTRAINT "ln_leitores_ativo_com_contato" CHECK ("ln_leitores"."excluido_em" IS NOT NULL OR "ln_leitores"."email" IS NOT NULL OR "ln_leitores"."telefone" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "ln_leitores" ADD CONSTRAINT "ln_leitores_excluido" CHECK ("ln_leitores"."excluido_em" IS NULL OR ("ln_leitores"."email" IS NULL AND "ln_leitores"."telefone" IS NULL AND "ln_leitores"."nome" IS NULL AND "ln_leitores"."cargo" IS NULL AND "ln_leitores"."empresa" IS NULL AND "ln_leitores"."senha_hash" IS NULL));