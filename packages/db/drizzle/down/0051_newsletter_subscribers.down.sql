-- Reverte newsletter_subscribers: apaga as inscrições da The Loyal.
DROP TABLE IF EXISTS newsletter_subscribers;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796728557556;
