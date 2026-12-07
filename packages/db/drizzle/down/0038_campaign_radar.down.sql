-- Reverte campaign_radar: remove o histórico do radar de campanhas e os rótulos do editor. PERDE os rótulos (o motor volta aos pesos iniciais)
-- e as leituras já sem texto bruto na caixa de pautas. Nenhuma outra tabela é tocada.
DROP TABLE IF EXISTS campaign_feedback;
DROP TABLE IF EXISTS campaign_signals;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796668407261;
