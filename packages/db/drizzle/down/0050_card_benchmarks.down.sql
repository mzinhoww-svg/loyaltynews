-- Reverte card_benchmarks: perde o benchmark curado.
DROP TABLE IF EXISTS card_benchmarks;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796705197130;
