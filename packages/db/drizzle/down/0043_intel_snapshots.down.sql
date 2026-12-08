-- Reverte intel_snapshots: some a foto dos produtos; o motor recalcula a do período corrente quando a migração voltar.
DROP TABLE IF EXISTS intel_snapshots;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796701870742;
