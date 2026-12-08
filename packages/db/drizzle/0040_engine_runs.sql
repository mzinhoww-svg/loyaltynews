-- Motor do Intelligence (Fase 0, M0-1): uma linha por execução de cada tarefa recorrente do worker (agenda persistente, saúde e painel
-- Motor no Studio). Só contagens e a mensagem curta do erro; retenção de 30 dias feita pelo próprio motor. Nenhum dado pessoal.
CREATE TABLE "engine_runs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"task" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text NOT NULL,
	"counts" jsonb,
	"error" text,
	CONSTRAINT "engine_runs_status" CHECK ("engine_runs"."status" in ('rodando', 'ok', 'erro')),
	CONSTRAINT "engine_runs_error_len" CHECK ("engine_runs"."error" IS NULL OR char_length("engine_runs"."error") <= 300)
);
--> statement-breakpoint
CREATE INDEX "engine_runs_task_started_idx" ON "engine_runs" USING btree ("task","started_at");