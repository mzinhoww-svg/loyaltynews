-- Reverte a entrada da Conta LN por telefone e WhatsApp (códigos, saída de WhatsApp e a coluna telefone).
DROP TABLE IF EXISTS ln_whatsapp_saida;
DROP TABLE IF EXISTS ln_leitor_codigos;
ALTER TABLE ln_leitores DROP CONSTRAINT IF EXISTS ln_leitores_ativo_com_contato;
ALTER TABLE ln_leitores DROP CONSTRAINT IF EXISTS ln_leitores_excluido;
ALTER TABLE ln_leitores DROP CONSTRAINT IF EXISTS ln_leitores_telefone;
DROP INDEX IF EXISTS ln_leitores_telefone_uq;
ALTER TABLE ln_leitores DROP COLUMN IF EXISTS telefone;
ALTER TABLE ln_leitores ADD CONSTRAINT ln_leitores_excluido CHECK (excluido_em IS NULL OR (email IS NULL AND nome IS NULL AND cargo IS NULL AND empresa IS NULL AND senha_hash IS NULL));
ALTER TABLE ln_leitores ADD CONSTRAINT ln_leitores_ativo_com_email CHECK (excluido_em IS NOT NULL OR email IS NOT NULL);
