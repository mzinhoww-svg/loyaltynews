-- Reverte regulatory_items: perde o histórico do monitor (a próxima rodada relê o que ainda estiver na caixa de pautas).
DROP TABLE IF EXISTS regulatory_items;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796704639124;
