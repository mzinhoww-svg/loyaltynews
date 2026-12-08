-- Links de acesso do assinante do Intelligence: o cliente B2B lê o próprio briefing e painel no portal por link com token.
-- Só a impressão (SHA-256) do token; sem dado pessoal. Um link vale até expirar ou ser revogado.
CREATE TABLE "client_access_links" (
	"id" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "client_access_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "client_access_links" ADD CONSTRAINT "client_access_links_client_id_intel_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."intel_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_access_links_client_idx" ON "client_access_links" USING btree ("client_id");