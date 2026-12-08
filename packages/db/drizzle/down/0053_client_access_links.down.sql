-- Reverte client_access_links: todos os links de acesso de assinante deixam de valer.
DROP TABLE IF EXISTS client_access_links;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796750400411;
