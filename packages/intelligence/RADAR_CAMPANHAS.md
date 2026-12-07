# Radar de campanhas (Intelligence) — desenho e primeira versão

Código: `src/campaigns/` (exportado pelo pacote). Testes: `src/campaigns/tests/radar.test.ts`.
Estado: motor e dados das telas prontos, com testes. **Ainda não roda em produção**: falta guardar o histórico, ligar ao worker e fazer a tela do Studio (ver "Próximos passos").

## O que o radar responde
1. **Principais notícias de fidelidade** da semana, ordenadas por relevância (bônus, confirmação oficial, repercussão, ser contra-ataque).
2. **Agenda do mês**: cada campanha vira uma barra do início ao fim, numa faixa por programa (LATAM Pass, Smiles, Azul Fidelidade, Livelo, Esfera, Outros). Transferência entra na faixa do programa que recebe. Sem data de fim na fonte, a barra usa a duração típica do tipo e sai marcada como **estimada**.
3. **Contra-ataques táticos**: "blog posta Livelo → Smiles às 9h; às 13h a LATAM solta bônus para todos os cartões". O par aparece com a probabilidade de ser resposta e o porquê (sinais que mais pesaram).
4. **Previsão**: com um gatilho agressivo aberto, a chance de cada rival responder no que resta da janela e a faixa de horário provável; e, para cada grupo, a chance de lançar algo nos próximos 7 dias, o tipo mais provável e os dias do mês preferidos.
5. **Vigência e cobertura**, nas regras do radar diário da LATAM: só entra em "hoje" o que está vigente; sem término declarado é `(n/c)`; a matriz de **12 origens × 3 programas** mostra cada cruzamento como `ativa`, `(n/c)` ou `não vista`. O radar nunca afirma "sem oferta": isso exige checar a fonte oficial.

## De onde vêm os dados
O coletor já guarda, por item, fonte, título, link, **hora de publicação** (RSS/página) e hora da coleta (`Evidence` no registro da caixa de pautas). `itemsFromArticles` lê isso. O relógio de cada campanha é a **primeira publicação** de qualquer fonte, com a precisão anotada: `exact` (a fonte deu hora), `day` (só a data) ou `fetched` (só a hora da coleta, que roda a cada 2 h). Só pares com hora exata nos dois lados provam ordem no mesmo dia.

## Como funciona
- **Extração** (`extract.ts`): regras em português sobre título (e o começo do texto, só para completar). Tipo (transferência, compra, clube, resgate, acúmulo), origem, destino, % de bônus, "todos os cartões", relâmpago, "até DD/MM". Custo zero. É uma porta (`CampaignExtractor`): um extrator com modelo barato pode entrar depois, dentro do teto de US$ 50/mês, só para títulos que as regras não entendem.
- **Consolidação** (`cluster.ts`): leituras do mesmo movimento em 48 h viram uma campanha, com id estável.
- **Motor que aprende** (`model.ts`), reconstruído a cada rodada a partir do histórico inteiro:
  - **Classificador de contra-ataque** (regressão logística). Sinais: rapidez da resposta, "todos os cartões", relâmpago, validade curta, fora da cadência normal do grupo, bônus que cobre o do rival, agressividade do gatilho, mesmo mecanismo, hora exata. Começa com pesos que traduzem a leitura de mercado e é **reajustado pelo rótulo do editor** (confirma/descarta). Com poucos rótulos, fica perto da intuição; com muitos, segue os dados.
  - **Propensão por par de grupos** (Beta-Binomial): quantas vezes a LATAM respondeu à Smiles, e com que atraso.
  - **Cadência por grupo**: intervalos entre campanhas e dias do mês preferidos.
  - Toda saída é probabilidade com tamanho da amostra (`confiança baixa/média/alta`), nunca um sim/não fixo.
- **Ameaça** (`threatOf`): `própria / baixa / média / alta / crítica`, a partir de um ponto de vista opcional (`perspective: 'latam'`). Sem ponto de vista, mede só a intensidade (visão neutra do portal).

## Próximos passos (cada um é uma rodada separada)
1. **Guardar o histórico**: tabela de campanhas e de rótulos do editor (proposta de migração), para o radar não depender do prazo de retenção do texto bruto. O motor só guarda fatos curtos (programa, %, datas, link), nunca o texto.
2. **Rodar no worker** depois de cada coleta, atrás de uma flag nova desligada por padrão.
3. **Tela no Studio**: agenda do mês, lista de contra-ataques com botão confirmar/descartar (é o que ensina o motor), previsões e cobertura.
4. **Coleta mais frequente nas fontes de campanha** (hoje 2 h): a precisão do "9h → 13h" depende disso e da hora que a fonte publica.
5. Decidir o que vai ao leitor no portal (sem menção a IA) e o que fica interno.
