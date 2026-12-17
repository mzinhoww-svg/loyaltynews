CREATE TABLE "ln_assinaturas" (
	"id" text PRIMARY KEY NOT NULL,
	"leitor_id" text,
	"email" text,
	"empresa" text,
	"plano" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fim" timestamp with time zone,
	"status" text DEFAULT 'ativa' NOT NULL,
	"concedida_por" text NOT NULL,
	"observacao" text,
	"criado_em" timestamp with time zone NOT NULL,
	"atualizado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_assinaturas_alvo" CHECK ("ln_assinaturas"."leitor_id" IS NOT NULL OR "ln_assinaturas"."email" IS NOT NULL),
	CONSTRAINT "ln_assinaturas_plano" CHECK ("ln_assinaturas"."plano" IN ('pro', 'fornecedor_essencial', 'fornecedor_parceiro', 'fornecedor_fundador')),
	CONSTRAINT "ln_assinaturas_status" CHECK ("ln_assinaturas"."status" IN ('ativa', 'suspensa', 'cancelada'))
);
--> statement-breakpoint
CREATE TABLE "ln_estudo_arquivos" (
	"estudo_id" text PRIMARY KEY NOT NULL,
	"nome_arquivo" text NOT NULL,
	"tipo" text NOT NULL,
	"tamanho" integer NOT NULL,
	"sha256" text NOT NULL,
	"conteudo" "bytea" NOT NULL,
	"enviado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_estudo_arquivos_tipo" CHECK ("ln_estudo_arquivos"."tipo" = 'application/pdf'),
	CONSTRAINT "ln_estudo_arquivos_tamanho" CHECK ("ln_estudo_arquivos"."tamanho" BETWEEN 1 AND 20971520)
);
--> statement-breakpoint
CREATE TABLE "ln_estudos" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"titulo" text NOT NULL,
	"resumo" text NOT NULL,
	"acesso" text DEFAULT 'aberto_com_cadastro' NOT NULL,
	"patrocinador_brand_id" text,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"publicado_em" timestamp with time zone,
	"criado_por" text NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	"atualizado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_estudos_acesso" CHECK ("ln_estudos"."acesso" IN ('aberto_com_cadastro', 'pro')),
	CONSTRAINT "ln_estudos_status" CHECK ("ln_estudos"."status" IN ('rascunho', 'publicado', 'despublicado')),
	CONSTRAINT "ln_estudos_slug" CHECK ("ln_estudos"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "ln_fornecedores" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"brand_id" text NOT NULL,
	"descricao" text NOT NULL,
	"solucoes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cases" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"site" text,
	"destaque_pago" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"criado_por" text NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	"atualizado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_fornecedores_status" CHECK ("ln_fornecedores"."status" IN ('rascunho', 'publicado', 'despublicado')),
	CONSTRAINT "ln_fornecedores_slug" CHECK ("ln_fornecedores"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "ln_fornecedores_site" CHECK ("ln_fornecedores"."site" IS NULL OR "ln_fornecedores"."site" ~ '^https://')
);
--> statement-breakpoint
CREATE TABLE "ln_lead_exportacoes" (
	"id" text PRIMARY KEY NOT NULL,
	"origem" text NOT NULL,
	"alvo_id" text DEFAULT '' NOT NULL,
	"ator_id" text NOT NULL,
	"para_patrocinador" boolean NOT NULL,
	"quantidade" integer NOT NULL,
	"criado_em" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ln_leads" (
	"id" text PRIMARY KEY NOT NULL,
	"origem" text NOT NULL,
	"alvo_id" text DEFAULT '' NOT NULL,
	"leitor_id" text,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"empresa" text,
	"cargo" text,
	"telefone" text,
	"mensagem" text,
	"interesses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"patrocinador_brand_id" text,
	"consentimento_patrocinador" boolean DEFAULT false NOT NULL,
	"consentimento_texto" text,
	"consentimento_versao" text,
	"vezes" integer DEFAULT 1 NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	"atualizado_em" timestamp with time zone NOT NULL,
	"excluido_em" timestamp with time zone,
	CONSTRAINT "ln_leads_origem" CHECK ("ln_leads"."origem" IN ('webinar', 'estudo', 'fornecedor', 'pro_interesse')),
	CONSTRAINT "ln_leads_alvo" CHECK (("ln_leads"."origem" = 'pro_interesse') = ("ln_leads"."alvo_id" = '')),
	CONSTRAINT "ln_leads_consentimento" CHECK (NOT "ln_leads"."consentimento_patrocinador" OR ("ln_leads"."patrocinador_brand_id" IS NOT NULL AND "ln_leads"."consentimento_texto" IS NOT NULL AND "ln_leads"."consentimento_versao" IS NOT NULL)),
	CONSTRAINT "ln_leads_textos" CHECK (char_length("ln_leads"."nome") <= 120 AND char_length("ln_leads"."email") <= 320 AND coalesce(char_length("ln_leads"."empresa"), 0) <= 120 AND coalesce(char_length("ln_leads"."cargo"), 0) <= 120 AND coalesce(char_length("ln_leads"."mensagem"), 0) <= 2000)
);
--> statement-breakpoint
CREATE TABLE "ln_pedidos" (
	"id" text PRIMARY KEY NOT NULL,
	"leitor_id" text,
	"email" text NOT NULL,
	"empresa" text,
	"documento" text,
	"plano_slug" text NOT NULL,
	"valor_centavos" integer NOT NULL,
	"periodicidade" text NOT NULL,
	"provedor" text DEFAULT 'manual' NOT NULL,
	"referencia_externa" text,
	"estado" text DEFAULT 'aberto' NOT NULL,
	"assinatura_id" text,
	"criado_em" timestamp with time zone NOT NULL,
	"atualizado_em" timestamp with time zone NOT NULL,
	"pago_em" timestamp with time zone,
	CONSTRAINT "ln_pedidos_estado" CHECK ("ln_pedidos"."estado" IN ('aberto', 'pago', 'cancelado', 'expirado')),
	CONSTRAINT "ln_pedidos_valor" CHECK ("ln_pedidos"."valor_centavos" >= 0),
	CONSTRAINT "ln_pedidos_periodicidade" CHECK ("ln_pedidos"."periodicidade" IN ('mensal', 'anual'))
);
--> statement-breakpoint
CREATE TABLE "ln_planos" (
	"slug" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"descricao" text DEFAULT '' NOT NULL,
	"beneficios" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"preco_centavos" integer,
	"periodicidade" text,
	"ativo" boolean DEFAULT false NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"atualizado_por" text,
	"atualizado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_planos_slug" CHECK ("ln_planos"."slug" IN ('pro', 'fornecedor_essencial', 'fornecedor_parceiro', 'fornecedor_fundador')),
	CONSTRAINT "ln_planos_preco" CHECK ("ln_planos"."preco_centavos" IS NULL OR "ln_planos"."preco_centavos" >= 0),
	CONSTRAINT "ln_planos_periodicidade" CHECK ("ln_planos"."periodicidade" IS NULL OR "ln_planos"."periodicidade" IN ('mensal', 'anual'))
);
--> statement-breakpoint
CREATE TABLE "ln_webinars" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"titulo" text NOT NULL,
	"descricao" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"duracao_min" integer NOT NULL,
	"patrocinador_brand_id" text,
	"url_transmissao" text,
	"url_gravacao" text,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"criado_por" text NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	"atualizado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "ln_webinars_status" CHECK ("ln_webinars"."status" IN ('rascunho', 'agendado', 'ao_vivo', 'gravado', 'cancelado')),
	CONSTRAINT "ln_webinars_slug" CHECK ("ln_webinars"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "ln_webinars_duracao" CHECK ("ln_webinars"."duracao_min" BETWEEN 5 AND 600),
	CONSTRAINT "ln_webinars_urls" CHECK (("ln_webinars"."url_transmissao" IS NULL OR "ln_webinars"."url_transmissao" ~ '^https://') AND ("ln_webinars"."url_gravacao" IS NULL OR "ln_webinars"."url_gravacao" ~ '^https://'))
);
--> statement-breakpoint
ALTER TABLE "ln_assinaturas" ADD CONSTRAINT "ln_assinaturas_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_estudo_arquivos" ADD CONSTRAINT "ln_estudo_arquivos_estudo_id_ln_estudos_id_fk" FOREIGN KEY ("estudo_id") REFERENCES "public"."ln_estudos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_estudos" ADD CONSTRAINT "ln_estudos_patrocinador_brand_id_ln_brands_id_fk" FOREIGN KEY ("patrocinador_brand_id") REFERENCES "public"."ln_brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_fornecedores" ADD CONSTRAINT "ln_fornecedores_brand_id_ln_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."ln_brands"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_leads" ADD CONSTRAINT "ln_leads_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_leads" ADD CONSTRAINT "ln_leads_patrocinador_brand_id_ln_brands_id_fk" FOREIGN KEY ("patrocinador_brand_id") REFERENCES "public"."ln_brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_pedidos" ADD CONSTRAINT "ln_pedidos_leitor_id_ln_leitores_id_fk" FOREIGN KEY ("leitor_id") REFERENCES "public"."ln_leitores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_pedidos" ADD CONSTRAINT "ln_pedidos_plano_slug_ln_planos_slug_fk" FOREIGN KEY ("plano_slug") REFERENCES "public"."ln_planos"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_pedidos" ADD CONSTRAINT "ln_pedidos_assinatura_id_ln_assinaturas_id_fk" FOREIGN KEY ("assinatura_id") REFERENCES "public"."ln_assinaturas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_webinars" ADD CONSTRAINT "ln_webinars_patrocinador_brand_id_ln_brands_id_fk" FOREIGN KEY ("patrocinador_brand_id") REFERENCES "public"."ln_brands"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ln_assinaturas_leitor_idx" ON "ln_assinaturas" USING btree ("leitor_id");--> statement-breakpoint
CREATE INDEX "ln_assinaturas_email_idx" ON "ln_assinaturas" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "ln_estudos_slug_uq" ON "ln_estudos" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "ln_fornecedores_slug_uq" ON "ln_fornecedores" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "ln_lead_exportacoes_alvo_idx" ON "ln_lead_exportacoes" USING btree ("origem","alvo_id","criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "ln_leads_origem_alvo_email_uq" ON "ln_leads" USING btree ("origem","alvo_id","email");--> statement-breakpoint
CREATE INDEX "ln_leads_origem_alvo_idx" ON "ln_leads" USING btree ("origem","alvo_id","criado_em");--> statement-breakpoint
CREATE INDEX "ln_pedidos_estado_idx" ON "ln_pedidos" USING btree ("estado","criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "ln_webinars_slug_uq" ON "ln_webinars" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "ln_webinars_inicio_idx" ON "ln_webinars" USING btree ("inicio");--> statement-breakpoint
CREATE TRIGGER ln_lead_exportacoes_append_only BEFORE UPDATE OR DELETE ON "ln_lead_exportacoes" FOR EACH ROW EXECUTE FUNCTION ln_reject_mutation();
--> statement-breakpoint
INSERT INTO "ln_planos" ("slug", "nome", "ordem", "atualizado_em") VALUES ('pro', 'LN Pro', 1, now()), ('fornecedor_essencial', 'Fornecedor Essencial', 2, now()), ('fornecedor_parceiro', 'Fornecedor Parceiro', 3, now()), ('fornecedor_fundador', 'Fornecedor Fundador', 4, now()) ON CONFLICT DO NOTHING;
