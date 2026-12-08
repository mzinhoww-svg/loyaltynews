-- Reverte o detector de regra: perde as impressões e o histórico de mudanças (a próxima leitura vira a nova base).
DROP TABLE IF EXISTS rule_changes;
DROP TABLE IF EXISTS rule_pages;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796702993267;
