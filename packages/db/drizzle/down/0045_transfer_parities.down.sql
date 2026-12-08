-- Reverte transfer_parities: perde as paridades curadas (o mapa volta a mostrar paridade vazia).
DROP TABLE IF EXISTS transfer_parities;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796702647435;
