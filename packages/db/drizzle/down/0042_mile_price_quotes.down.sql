-- Reverte mile_price_quotes: perde o histórico de preços do milheiro citados (não há como recoletar o passado).
DROP TABLE IF EXISTS mile_price_quotes;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796701678462;
