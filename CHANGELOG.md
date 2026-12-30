# Histórico de versões

As versões publicadas têm uma etiqueta no repositório (`v2.2.0`). A etiqueta aponta para o commit que está no ar.

## 2.7.0 (30/12/2026)

Série sobre reclamações nos programas de fidelidade e o estudo completo em PDF. Tudo tem data marcada.

- Doze estudos no portal, de 12/01 a 26/02: quem resolve, o ano mês a mês, um texto para cada um dos sete programas, as regras comparadas, ofertas curtas com Justiça e SAC, e as direções para 2027.
- O PDF de 73 páginas sai em 02/03 em `/pro/estudos/reclamacoes-e-atuacao-2026`, pela carga do worker.
- As fontes e o método da série ficam em `apps/web/conteudo/reclamacoes.ts`; as tabelas, em `dados-projetos.json`, com o começo `rec-`.
- As matérias sobre reclamação, SAC, Justiça e balanço do ano passam a indicar esses textos.
- As imagens dos posts estão em `packages/growth/reclamacoes-2026`.

## 2.6.1 (29/12/2026)

Quatro guias de direitos do cliente, com data marcada. Cada um aparece sozinho, à meia-noite de São Paulo.

- Os pontos não caíram (04/01), como cancelar o clube (11/01), conta bloqueada (18/01) e produto trocado por pontos com defeito ou atraso (25/01).
- As matérias que falam de reclamação, golpe ou cancelamento de clube passam a indicar esses guias.
- As imagens dos posts estão em `packages/growth/guias-direitos`.

## 2.6.0 (28/12/2026)

Estudos em PDF com data marcada, sem passar pelo Studio. O site sobe antes do worker: é ele que esconde o estudo até o dia.

- `/pro/estudos` só mostra e só entrega o PDF a partir da data de publicação. Antes dela, a página e o download respondem 404.
- O worker grava na subida os estudos de `apps/workers/data/estudos`. Os arquivos vão cifrados no repositório; a chave é a variável `LN_ESTUDOS_CHAVE` do worker, e sem ela nada é carregado.
- Quatro PDFs programados: Sua campanha se paga? (07/01), Quanto valem as promoções no Brasil? (14/01), Quanto custa encerrar um programa? (21/01) e Milhas, herança e venda (04/02).
- No Studio, o estudo com data no futuro aparece como Programado. Cancelar a data tira do calendário; publicar de novo põe no ar na hora.

## 2.5.0 (28/12/2026)

Calculadoras para quem cuida de um programa e oito textos novos. Tudo tem data marcada: o portal publica cada item sozinho, à meia-noite de São Paulo.

- `/calculadoras`: campanha e encerramento (07/01), transferência de pontos (08/01), campanha com totais (11/02), meta de milhas nos clubes (18/02), caixa (23/02), primeiro prêmio (09/03) e pontos vencidos (25/03). A página dá 404 e fica fora do rodapé e do mapa do site até 07/01.
- Estudos: panorama da fidelização (22/01) e Clube Smiles ou Clube Azul (18/02).
- Guias: indicadores (11/02), como funciona um programa (23/02), varejo (09/03), inteligência artificial (24/03), breakage (25/03), regulação e LGPD (08/04).
- `dados-projetos.json` guarda as tabelas escritas à mão, com a fonte; `dados-estudos.json` continua gerado do histórico.
- Correção nos guias sobre venda de milhas e sobre validade: o STJ decidiu em 01/12/2026 que milhas com valor econômico entram na herança.

## 2.4.1 (25/12/2026)

- Ahrefs Web Analytics nas páginas públicas do portal. Não usa cookie; fica fora do Studio, da Conta e das páginas do assinante, e respeita o sinal de não rastrear do navegador. A política de privacidade (item 8) descreve a ferramenta.

## 2.4.0 (25/12/2026)

Seção nova no portal, o Blog (`/blog`). Tem migração de banco (0063): o worker sobe antes do site.

- Os artigos chegam por `POST /api/sorank/webhook` (contrato do Sorank, versão 2) e aparecem no site, no mapa do site e no `llms.txt` na hora.
- Correções de auditoria só valem em artigos do Blog. As outras páginas do portal não são alteradas por essa rota.
- `/api/sorank/gestao` lista os artigos, exclui um artigo e desfaz uma correção.
- O link do Blog aparece no rodapé quando há pelo menos um artigo.
- Configuração: `SORANK_WEBHOOK_SECRET` no site (32 letras ou mais). Sem ela, a rota recusa tudo.

## 2.3.1 (24/12/2026)

- Guias e Estudos ganham a faixa de números das outras seções, e cada guia mostra o seu número na lista. No celular a lista fica mais curta.
- Publicidade, Contato, Quem somos e as outras páginas institucionais começam na mesma margem do cabeçalho.
- Guias e estudos usam a mesma coluna da matéria.
- Páginas de bônus: a média não encosta mais no menor valor da régua.

## 2.3.0 (24/12/2026)

Duas seções novas no portal, Guias e Estudos, sem migração de banco.

### Portal
- Guias: 17 textos no ar e 1 agendado sobre pontos, milhas, clubes, imposto, regras de venda e mercado de fidelidade, com tabelas, gráficos e calculadoras.
- Estudos: 10 textos no ar e 2 agendados com os dados próprios de campanhas desde 2022, com planilha para baixar em cada um.
- Os textos agendados entram sozinhos na data, no site, no mapa do site e nas listas.
- Matérias, programas, capa e busca passam a indicar os guias e estudos do assunto.
- Executivos com cargo confirmado ganham lista própria e links entre si.

### Buscadores
- O Bing e os outros buscadores do IndexNow recebem sozinhos o aviso de página nova ou mudada. O Google não participa e segue pelo mapa do site.

### Fábrica
- As matérias já saem com nome completo do programa, termo que o leitor procura no título e resposta no primeiro parágrafo. A revisão não ganha motivo novo para barrar.

## 2.2.0 (23/12/2026)

Redesenho completo do portal e do Studio. Muda só a apresentação: regras de negócio, dados, permissões e coleta seguem iguais, sem migração de banco.

### Portal
- Títulos em serifa, listas em linhas no lugar de cartões e telas mais compactas, no claro e no escuro.
- Capa com o Painel do mercado, uma faixa com os números de Campanhas, Programas, Transferências, Agenda e Campanhas Pro.
- Mesmo padrão nas cinco seções: abertura, números, filtros, gráfico e lista.
- Busca, editorias, últimas notícias, evento, páginas institucionais e estados vazios redesenhados.
- Market Data, página do par, cartões, milheiro, comparar, programa e campanha redesenhados.
- Executivos, LoyaltyNews Pro, conta e The Loyal redesenhados.
- Fonte dos títulos aparece já na primeira visita.
- Par sem bônus há mais de três intervalos típicos deixa de dizer que "costuma ter bônus a cada N dias" e informa só a data do último.
- Em Executivos, "Ver os N" abre a empresa inteira, com o número que o link promete.

### Studio
- Um estilo só em todas as áreas, com CRM e FinOps refeitos e página própria para endereço inexistente.
- Tabelas, formulários e filtros ajustados para o celular.
- No CRM, um cadastro recusado volta aberto ao lado do aviso.

## 2.1.0 (23/12/2026)

Marco do que estava no ar antes do redesenho. É o ponto de volta da 2.2.0.
