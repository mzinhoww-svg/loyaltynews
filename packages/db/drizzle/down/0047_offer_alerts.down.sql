-- Reverte offer_alerts: perde o registro dos alertas (campanhas fortes das últimas 48 h alertam de novo).
DROP TABLE IF EXISTS offer_alerts;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796703879123;
