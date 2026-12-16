-- LN 2027, Fase 2 (DP-139): curadoria das campanhas (ln_campaign_curation) sobre loyalty_campaigns e o id do motor em ln_programs.
-- Nada no site muda sem a flag lnCampanhas. Campanha descartada pela redação não aparece nem conta para a previsão.
CREATE TABLE "ln_campaign_curation" (
	"campaign_id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"state" text DEFAULT 'para_verificar' NOT NULL,
	"verified_at" timestamp with time zone,
	"verified_by" text,
	"conditions" text,
	"how_to_url" text,
	"segments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sponsored" boolean DEFAULT false NOT NULL,
	"sponsor_brand_id" text,
	"sponsor_status" text DEFAULT 'nao' NOT NULL,
	"note" text,
	"updated_at" timestamp with time zone NOT NULL,
	"updated_by" text NOT NULL,
	CONSTRAINT "ln_campaign_curation_slug" CHECK ("ln_campaign_curation"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length("ln_campaign_curation"."slug") <= 120),
	CONSTRAINT "ln_campaign_curation_state" CHECK ("ln_campaign_curation"."state" IN ('para_verificar', 'verificada', 'descartada')),
	CONSTRAINT "ln_campaign_curation_verificada" CHECK ("ln_campaign_curation"."state" <> 'verificada' OR ("ln_campaign_curation"."verified_at" IS NOT NULL AND "ln_campaign_curation"."verified_by" IS NOT NULL)),
	CONSTRAINT "ln_campaign_curation_patrocinio" CHECK ("ln_campaign_curation"."sponsor_status" IN ('nao', 'pendente', 'aprovado') AND ("ln_campaign_curation"."sponsored" = ("ln_campaign_curation"."sponsor_status" <> 'nao')) AND (NOT "ln_campaign_curation"."sponsored" OR "ln_campaign_curation"."sponsor_brand_id" IS NOT NULL)),
	CONSTRAINT "ln_campaign_curation_textos" CHECK (("ln_campaign_curation"."conditions" IS NULL OR char_length("ln_campaign_curation"."conditions") <= 2000) AND ("ln_campaign_curation"."note" IS NULL OR char_length("ln_campaign_curation"."note") <= 1000)
      AND ("ln_campaign_curation"."how_to_url" IS NULL OR ("ln_campaign_curation"."how_to_url" LIKE 'https://%' AND char_length("ln_campaign_curation"."how_to_url") <= 500)))
);
--> statement-breakpoint
ALTER TABLE "ln_programs" ADD COLUMN "motor_program_id" text;--> statement-breakpoint
ALTER TABLE "ln_campaign_curation" ADD CONSTRAINT "ln_campaign_curation_campaign_id_loyalty_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."loyalty_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ln_campaign_curation" ADD CONSTRAINT "ln_campaign_curation_sponsor_brand_id_ln_brands_id_fk" FOREIGN KEY ("sponsor_brand_id") REFERENCES "public"."ln_brands"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ln_campaign_curation_slug_uq" ON "ln_campaign_curation" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "ln_campaign_curation_state_idx" ON "ln_campaign_curation" USING btree ("state");--> statement-breakpoint
CREATE UNIQUE INDEX "ln_programs_motor_uq" ON "ln_programs" USING btree ("motor_program_id");