-- Reverte market_alerts: apaga os pedidos de alerta.
DROP TABLE IF EXISTS market_alerts;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796749724148;
