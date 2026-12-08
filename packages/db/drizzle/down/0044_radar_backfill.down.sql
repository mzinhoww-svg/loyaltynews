-- Reverte radar_backfill: a carga retroativa recomeça do início na próxima subida (as leituras já gravadas ficam).
DROP TABLE IF EXISTS radar_backfill;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796702325177;
