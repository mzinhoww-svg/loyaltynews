-- Reverte a base de programas do LN 2027: apaga programas, marcas, fontes, mudanças, revisões e notícias ligadas.
DROP TABLE IF EXISTS ln_program_news;
DROP TABLE IF EXISTS ln_revisions;
DROP TABLE IF EXISTS ln_program_changes;
DROP TABLE IF EXISTS ln_source_links;
DROP TABLE IF EXISTS ln_sources;
DROP TABLE IF EXISTS ln_programs;
DROP TABLE IF EXISTS ln_brands;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1797456782935;
