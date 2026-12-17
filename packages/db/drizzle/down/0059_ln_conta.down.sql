-- Reverte a Conta LN da Fase 3 (leitores, sessões, links, favoritos, alertas, consentimentos, fila de alertas, saída de e-mail e edições).
DROP TABLE IF EXISTS ln_alerta_envios;
DROP TABLE IF EXISTS ln_email_saida;
DROP TABLE IF EXISTS ln_newsletter_edicoes;
DROP TABLE IF EXISTS ln_consentimentos;
DROP TABLE IF EXISTS ln_alertas;
DROP TABLE IF EXISTS ln_favoritos;
DROP TABLE IF EXISTS ln_leitor_links;
DROP TABLE IF EXISTS ln_leitor_sessoes;
DROP TABLE IF EXISTS ln_leitores;
