CREATE TABLE "editorial_reavaliacao" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"article_id" text NOT NULL,
	"versao" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"nota" integer NOT NULL,
	"faixa" text NOT NULL,
	"proposta" text NOT NULL,
	"editoria" text NOT NULL,
	"source_id" text NOT NULL,
	"motivo_original" text NOT NULL,
	"record" json NOT NULL,
	CONSTRAINT "editorial_reavaliacao_nota" CHECK ("editorial_reavaliacao"."nota" BETWEEN 0 AND 100),
	CONSTRAINT "editorial_reavaliacao_faixa" CHECK ("editorial_reavaliacao"."faixa" IN ('alta', 'relevante', 'monitoramento', 'descarte')),
	CONSTRAINT "editorial_reavaliacao_proposta" CHECK ("editorial_reavaliacao"."proposta" IN ('reentrada', 'revisao', 'monitorar', 'descartar'))
);
--> statement-breakpoint
CREATE TABLE "editorial_reavaliacao_decisao" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"article_id" text NOT NULL,
	"decisao" text NOT NULL,
	"usuario" text NOT NULL,
	"motivo" text,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "editorial_reavaliacao_decisao_valor" CHECK ("editorial_reavaliacao_decisao"."decisao" IN ('aprovar', 'recusar', 'monitorar', 'reentrou', 'reentrada_falhou'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "editorial_reavaliacao_artigo_versao_uq" ON "editorial_reavaliacao" USING btree ("article_id","versao");--> statement-breakpoint
CREATE INDEX "editorial_reavaliacao_fila_idx" ON "editorial_reavaliacao" USING btree ("versao","proposta","nota");--> statement-breakpoint
CREATE INDEX "editorial_reavaliacao_decisao_artigo_idx" ON "editorial_reavaliacao_decisao" USING btree ("article_id","id");--> statement-breakpoint
-- Reavaliação é somente-acréscimo (reprocessamento não destrutivo, 17/12/2026): UPDATE e DELETE são recusados.
CREATE TRIGGER editorial_reavaliacao_append_only BEFORE UPDATE OR DELETE ON editorial_reavaliacao FOR EACH ROW EXECUTE FUNCTION ln_reject_mutation();--> statement-breakpoint
CREATE TRIGGER editorial_reavaliacao_decisao_append_only BEFORE UPDATE OR DELETE ON editorial_reavaliacao_decisao FOR EACH ROW EXECUTE FUNCTION ln_reject_mutation();
