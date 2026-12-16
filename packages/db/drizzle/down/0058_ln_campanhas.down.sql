-- Reverte a curadoria de campanhas do LN 2027 (as campanhas do motor em loyalty_campaigns ficam intactas).
DROP TABLE IF EXISTS ln_campaign_curation;
DROP INDEX IF EXISTS ln_programs_motor_uq;
ALTER TABLE ln_programs DROP COLUMN IF EXISTS motor_program_id;
