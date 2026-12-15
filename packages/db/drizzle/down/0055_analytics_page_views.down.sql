-- Reverte analytics_page_views: apaga as contagens agregadas da medição própria.
DROP TABLE IF EXISTS analytics_page_views;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1797349166840;
