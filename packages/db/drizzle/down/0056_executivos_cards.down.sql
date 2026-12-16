-- Reverte 0056: apaga sinais, tira a trava de chaves e volta a desligar o dado pessoal ampliado (apaga as linhas de foto/trajetória).
DROP TABLE IF EXISTS intelligence.executive_change_signal;
DELETE FROM intelligence.person_extended;
ALTER TABLE intelligence.person_extended DROP CONSTRAINT IF EXISTS person_extended_chaves_dp138;
UPDATE intelligence.intel_settings SET bool_value = false WHERE key = 'extended_personal_data';
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1797460000000;
