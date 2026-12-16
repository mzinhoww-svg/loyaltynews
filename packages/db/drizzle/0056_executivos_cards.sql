-- DP-138 (16/12/2026, escolha do proprietário): executivos do setor de fidelidade com foto padronizada e trajetória do perfil público.
-- Amplia o DP-11 P4 SÓ para foto, trajetória, segmento e data de coleta: a trava de dado pessoal ampliado é ligada, mas a tabela
-- person_extended passa a recusar QUALQUER outra chave (nada de e-mail, telefone, endereço, documento, idade, família, redes pessoais).
-- executive_change_signal: sinais de possível troca de empresa achados pela tarefa mensal executivos.mudancas, para revisão no Studio.
-- Sinal nunca vira Move nem fato no portal sozinho; a revisão humana decide.
UPDATE intelligence.intel_settings SET bool_value = true WHERE key = 'extended_personal_data';
--> statement-breakpoint
ALTER TABLE intelligence.person_extended ADD CONSTRAINT person_extended_chaves_dp138
  CHECK ((attributes - ARRAY['foto', 'trajetoria', 'segmento', 'coletado_em']) = '{}'::jsonb);
--> statement-breakpoint
CREATE TABLE intelligence.executive_change_signal (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id    uuid NOT NULL REFERENCES intelligence.person(id),
  source_url   text NOT NULL CHECK (source_url ~* '^https://'),
  source_title text NOT NULL CHECK (char_length(source_title) <= 300),
  excerpt      text CHECK (excerpt IS NULL OR char_length(excerpt) <= 500),
  detected_at  timestamptz NOT NULL DEFAULT now(),
  status       text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'confirmado', 'descartado')),
  reviewed_by  text,
  reviewed_at  timestamptz,
  CONSTRAINT executive_change_signal_uq UNIQUE (person_id, source_url)
);
--> statement-breakpoint
CREATE INDEX executive_change_signal_status_idx ON intelligence.executive_change_signal (status, detected_at DESC);
