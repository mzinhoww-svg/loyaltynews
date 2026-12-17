# Acervo retroativo: barradas antigas publicadas com a data original (17/12/2026)

Pedido do proprietário: publicar as barradas recuperáveis (sobretudo as recusadas só por terem mais de 7 dias) com a data exata do fato,
para povoar o site e os históricos, usando o modelo mais barato (Haiku). Decidido de forma autônoma pela regra do proprietário de 17/12.

## Decisões
- **Modelo:** o Haiku redige (e tria). A checagem de fatos e a revisão final usam o Sonnet, porque a DP-116 exige modelo distinto do redator
  e o Haiku não pode checar a si mesmo. O Opus sai deste caminho. Estimativa: perto de US$ 0,08 por matéria (contra ~US$ 0,25 no pipeline
  normal); o worker mede o valor real no ledger e escreve a média no log.
- **Data:** o registro da Fábrica ganha `retroativa.dataOriginal` (data do fato na fonte). Na publicação, o web grava essa data em
  `articles.publicado_em`; a trilha (transição, auditoria, recibo) guarda o momento real. A marca vem do banco, nunca do corpo da requisição.
- **Home e LinkedIn:** a lista pública ordena por `publicado_em`, então fato antigo não disputa o topo. O gancho de redes (LinkedIn) não é
  chamado para matéria retroativa, nem pela reentrada humana.
- **Seleção sem modelo:** fila `editorial_reavaliacao` (PR 260), nota >= 60, motivo original "antiga" ou "falha_tecnica", data do fato
  conhecida, fonte primária ou blog autorizado a ancorar, sem decisão de pessoa, maior nota primeiro. Assunto repetido (matéria já
  publicada ou outra do lote, mesma regra de `mesmoAssunto`) recebe "recusar" do sistema, com o motivo.
- **Regras mantidas:** triagem, gate determinístico, anti-cópia, todos os claims "pass", termo proibido, DP-128 e recibo. Imagem pelo mesmo
  gancho, que nunca trava a publicação.
- **Orçamento:** o lote só roda com o uso do mês abaixo de 82% (o degrau das tarefas essenciais é 84%; teto agregado atual US$ 150) e com o gasto do acervo no mês abaixo
  da verba do mês: US$ 30 em janeiro de 2027 (decisão do proprietário, card de 17/12) e US$ 2 nos demais (`tetoDoMes`).

## Operação
- Roda no fim de cada rodada da Fábrica, com a mesma trava, sem coletar fontes (`semColeta`). Lote: `LN_ACERVO_POR_RODADA` (padrão 5).
- Desligar: `LN_ACERVO_RETROATIVO=off`. Outros ajustes: `LN_ACERVO_NOTA_MIN`, `LN_ACERVO_PARA_EM_PCT`, `LN_ACERVO_MODEL_DRAFT`, `LN_ACERVO_MODEL_CHECK`.
- Log: `[workers] acervo retroativo: lote N, publicadas N, bloqueadas N (...), repetidas N, sem âncora N; uso do orçamento antes X%, acervo no mês antes US$ Y (média ...)`.
- Sem migração: as decisões usam os valores já existentes (`reentrou`, `reentrada_falhou`, `recusar`) com o usuário `sistema:acervo`.
