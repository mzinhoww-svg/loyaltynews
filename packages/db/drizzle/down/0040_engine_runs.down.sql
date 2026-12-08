-- Reverte engine_runs: o motor do Intelligence perde o histórico de execuções e volta a rodar cada tarefa na primeira oportunidade.
-- Nenhuma outra tabela é tocada.
DROP TABLE IF EXISTS engine_runs;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796700410211;
