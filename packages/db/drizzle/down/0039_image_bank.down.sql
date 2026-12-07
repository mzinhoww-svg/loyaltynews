-- Reverte image_bank: remove o banco de imagens. A Fábrica volta a usar só a og:image da página e a imagem padrão da editoria.
-- Nenhuma outra tabela é tocada; o banco é repovoado das matérias publicadas na próxima subida do worker se a migração voltar.
DROP TABLE IF EXISTS image_bank;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1796669851977;
