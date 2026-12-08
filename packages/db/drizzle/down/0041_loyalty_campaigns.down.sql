-- Reverte loyalty_campaigns: some a tabela de campanhas consolidadas; o motor a recria a partir de campaign_signals quando a migração voltar.
DROP TABLE IF EXISTS loyalty_campaigns;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796701105822;
