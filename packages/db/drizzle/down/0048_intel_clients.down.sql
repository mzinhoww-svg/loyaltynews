-- Reverte clientes do Intelligence: perde o cadastro do piloto e os relatórios gerados.
DROP TABLE IF EXISTS client_reports;
DROP TABLE IF EXISTS intel_clients;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796704319702;
