CREATE TABLE "ln_alerta_envios" (
	"leitor_id" text NOT NULL,
	"campaign_id" text NOT NULL,
	"dia" text NOT NULL,
	"estado" text DEFAULT 'retido' NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_alerta_envios_leitor_id_campaign_id_pk" PRIMARY KEY("leitor_id","campaign_id"),
	CONSTRAINT "ln_alerta_envios_estado" CHECK ("ln_alerta_envios"."estado" IN ('retido', 'enviado', 'cancelado')),
	CONSTRAINT "ln_alerta_envios_dia" CHECK ("ln_alerta_envios"."dia" ~ '^\d{4}-\d{2}-\d{2}$')
);
--> statement-breakpoint
CREATE TABLE "ln_alertas" (
	"id" text PRIMARY KEY NOT NULL,
	"leitor_id" text NOT NULL,
	"program_id" text,
	"tipo" text,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_alertas_alvo" CHECK ("ln_alertas"."program_id" IS NOT NULL OR "ln_alertas"."tipo" IS NOT NULL),
	CONSTRAINT "ln_alertas_tipo" CHECK ("ln_alertas"."tipo" IS NULL OR "ln_alertas"."tipo" ~ '^[a-z_]{3,40}$')
);
--> statement-breakpoint
CREATE TABLE "ln_consentimentos" (
	"id" text PRIMARY KEY NOT NULL,
	"leitor_id" text NOT NULL,
	"finalidade" text NOT NULL,
	"contexto_id" text DEFAULT '' NOT NULL,
	"aceito" boolean NOT NULL,
	"texto_versao" text NOT NULL,
	"texto_exibido" text NOT NULL,
	"origem" text NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_consentimentos_finalidade" CHECK ("ln_consentimentos"."finalidade" IN ('newsletter_the_loyal', 'newsletter_the_loyal_pro', 'alertas_campanhas', 'compartilhar_com_patrocinador')),
	CONSTRAINT "ln_consentimentos_origem" CHECK ("ln_consentimentos"."origem" IN ('cadastro', 'conta', 'webinar', 'bloco_newsletter', 'descadastro', 'exclusao', 'migracao')),
	CONSTRAINT "ln_consentimentos_patrocinador" CHECK ("ln_consentimentos"."finalidade" <> 'compartilhar_com_patrocinador' OR "ln_consentimentos"."contexto_id" <> ''),
	CONSTRAINT "ln_consentimentos_texto" CHECK (char_length("ln_consentimentos"."texto_exibido") BETWEEN 1 AND 4000 AND char_length("ln_consentimentos"."texto_versao") BETWEEN 1 AND 80)
);
--> statement-breakpoint
CREATE TABLE "ln_email_saida" (
	"id" text PRIMARY KEY NOT NULL,
	"leitor_id" text,
	"modelo" text NOT NULL,
	"estado" text DEFAULT 'retido' NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_email_saida_modelo" CHECK ("ln_email_saida"."modelo" IN ('link_magico', 'boas_vindas', 'confirmacao', 'alerta_campanhas', 'the_loyal', 'the_loyal_pro', 'teste_edicao')),
	CONSTRAINT "ln_email_saida_estado" CHECK ("ln_email_saida"."estado" IN ('retido', 'enviado'))
);
--> statement-breakpoint
CREATE TABLE "ln_favoritos" (
	"leitor_id" text NOT NULL,
	"program_id" text NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_favoritos_leitor_id_program_id_pk" PRIMARY KEY("leitor_id","program_id")
);
--> statement-breakpoint
CREATE TABLE "ln_leitor_links" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"leitor_id" text NOT NULL,
	"destino" text,
	"criado_em" timestamp with time zone NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"usado_em" timestamp with time zone,
	CONSTRAINT "ln_leitor_links_destino" CHECK ("ln_leitor_links"."destino" IS NULL OR ("ln_leitor_links"."destino" LIKE '/%' AND "ln_leitor_links"."destino" NOT LIKE '//%' AND char_length("ln_leitor_links"."destino") <= 300))
);
--> statement-breakpoint
CREATE TABLE "ln_leitor_sessoes" (
	"id" text PRIMARY KEY NOT NULL,
	"leitor_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"criada_em" timestamp with time zone NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"revogada_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "ln_leitores" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text,
	"nome" text,
	"perfil" text,
	"cargo" text,
	"empresa" text,
	"area" text,
	"senha_hash" text,
	"etapa" integer DEFAULT 1 NOT NULL,
	"confirmado_em" timestamp with time zone,
	"criado_em" timestamp with time zone NOT NULL,
	"atualizado_em" timestamp with time zone NOT NULL,
	"excluido_em" timestamp with time zone,
	CONSTRAINT "ln_leitores_perfil" CHECK ("ln_leitores"."perfil" IS NULL OR "ln_leitores"."perfil" IN ('consumidor', 'profissional')),
	CONSTRAINT "ln_leitores_area" CHECK ("ln_leitores"."area" IS NULL OR "ln_leitores"."area" IN ('programa_fidelidade', 'banco_emissor', 'varejo', 'viagem', 'tecnologia', 'agencia', 'consultoria', 'outro')),
	CONSTRAINT "ln_leitores_etapa" CHECK ("ln_leitores"."etapa" BETWEEN 1 AND 5),
	CONSTRAINT "ln_leitores_excluido" CHECK ("ln_leitores"."excluido_em" IS NULL OR ("ln_leitores"."email" IS NULL AND "ln_leitores"."nome" IS NULL AND "ln_leitores"."cargo" IS NULL AND "ln_leitores"."empresa" IS NULL AND "ln_leitores"."senha_hash" IS NULL)),
	CONSTRAINT "ln_leitores_ativo_com_email" CHECK ("ln_leitores"."excluido_em" IS NOT NULL OR "ln_leitores"."email" IS NOT NULL),
	CONSTRAINT "ln_leitores_textos" CHECK (coalesce(char_length("ln_leitores"."nome"), 0) <= 120 AND coalesce(char_length("ln_leitores"."cargo"), 0) <= 120 AND coalesce(char_length("ln_leitores"."empresa"), 0) <= 120 AND coalesce(char_length("ln_leitores"."email"), 0) <= 320)
);
--> statement-breakpoint
CREATE TABLE "ln_newsletter_edicoes" (
	"id" text PRIMARY KEY NOT NULL,
	"newsletter" text NOT NULL,
	"assunto" text NOT NULL,
	"pre_cabecalho" text DEFAULT '' NOT NULL,
	"blocos" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"agendada_para" timestamp with time zone,
	"enviada_em" timestamp with time zone,
	"criada_por" text NOT NULL,
	"criada_em" timestamp with time zone NOT NULL,
	"atualizada_por" text NOT NULL,
	"atualizada_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_newsletter_edicoes_newsletter" CHECK ("ln_newsletter_edicoes"."newsletter" IN ('the_loyal', 'the_loyal_pro')),
	CONSTRAINT "ln_newsletter_edicoes_status" CHECK ("ln_newsletter_edicoes"."status" IN ('rascunho', 'agendada', 'enviada', 'cancelada')),
	CONSTRAINT "ln_newsletter_edicoes_agendada" CHECK ("ln_newsletter_edicoes"."status" <> 'agendada' OR "ln_newsletter_edicoes"."agendada_para" IS NOT NULL),
	CONSTRAINT "ln_newsletter_edicoes_textos" CHECK (char_length("ln_newsletter_edicoes"."assunto") BETWEEN 1 AND 150 AND char_length("ln_newsletter_edicoes"."pre_cabecalho") <= 200)
);
--> statement-breakpoint
ALTER TABLE "ln_alerta_envios" ADD CONSTRAINT "ln_alerta_envios_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_alerta_envios" ADD CONSTRAINT "ln_alerta_envios_campaign_id_loyalty_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."loyalty_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_alertas" ADD CONSTRAINT "ln_alertas_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_alertas" ADD CONSTRAINT "ln_alertas_program_id_ln_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."ln_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_consentimentos" ADD CONSTRAINT "ln_consentimentos_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_email_saida" ADD CONSTRAINT "ln_email_saida_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_favoritos" ADD CONSTRAINT "ln_favoritos_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_favoritos" ADD CONSTRAINT "ln_favoritos_program_id_ln_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."ln_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_leitor_links" ADD CONSTRAINT "ln_leitor_links_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_leitor_sessoes" ADD CONSTRAINT "ln_leitor_sessoes_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ln_alerta_envios_dia_idx" ON "ln_alerta_envios" USING btree ("dia","estado");--> statement-breakpoint
CREATE INDEX "ln_alertas_leitor_idx" ON "ln_alertas" USING btree ("leitor_id");--> statement-breakpoint
CREATE INDEX "ln_consentimentos_leitor_idx" ON "ln_consentimentos" USING btree ("leitor_id","finalidade","contexto_id","criado_em");--> statement-breakpoint
CREATE INDEX "ln_email_saida_criado_idx" ON "ln_email_saida" USING btree ("criado_em");--> statement-breakpoint
CREATE INDEX "ln_leitor_links_leitor_idx" ON "ln_leitor_links" USING btree ("leitor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ln_leitor_sessoes_token_uq" ON "ln_leitor_sessoes" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "ln_leitor_sessoes_leitor_idx" ON "ln_leitor_sessoes" USING btree ("leitor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ln_leitores_email_uq" ON "ln_leitores" USING btree ("email");--> statement-breakpoint
CREATE INDEX "ln_newsletter_edicoes_idx" ON "ln_newsletter_edicoes" USING btree ("newsletter","criada_em");--> statement-breakpoint
-- Consentimento é imutável (LGPD): revogar grava um registro novo com aceito=false; editar ou apagar é recusado (mesmo erro 23000).
CREATE TRIGGER ln_consentimentos_append_only BEFORE UPDATE OR DELETE ON ln_consentimentos FOR EACH ROW EXECUTE FUNCTION ln_reject_mutation();
