-- Inscrições na The Loyal (DP-132): e-mail e nome opcional com consentimento específico; nada é enviado ainda.
-- Dado pessoal (restrito): sem IP nem navegador.
CREATE TABLE "newsletter_subscribers" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"nome" text,
	"status" text DEFAULT 'aguardando_confirmacao' NOT NULL,
	"consentimento_em" timestamp with time zone NOT NULL,
	"consentimento_versao" text NOT NULL,
	"criado_em" timestamp with time zone NOT NULL,
	CONSTRAINT "newsletter_subscribers_email_unique" UNIQUE("email"),
	CONSTRAINT "newsletter_subscribers_status" CHECK ("newsletter_subscribers"."status" IN ('aguardando_confirmacao', 'confirmada')),
	CONSTRAINT "newsletter_subscribers_len" CHECK (char_length("newsletter_subscribers"."email") <= 320 AND ("newsletter_subscribers"."nome" IS NULL OR char_length("newsletter_subscribers"."nome") <= 120))
);
