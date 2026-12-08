# Radar de campanhas (Intelligence) — desenho e primeira versão

Código: `src/campaigns/` (exportado pelo pacote). Testes: `src/campaigns/tests/radar.test.ts`.
Estado: motor, histórico no banco (migração `0038_campaign_radar`) e tela no Studio (**Intelligence > Radar de campanhas**, `/studio/radar`). Interno: nada vai ao portal.
Rotas: `GET /api/studio/radar?mes=AAAA-MM&visao=neutra|latam|gol|azul` (`entidades:read`) e `POST /api/studio/radar/rotulos` (`entidades:update`, auditado). Código da rota: `apps/web/app/api/_lib/radar.ts`.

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

## Histórico e métricas
- **Motor do worker (Fase 0, 08/12):** a tarefa `radar.sync` do motor (`apps/workers/src/motor.ts`, agenda persistente em `engine_runs`) roda a cada 15 min e leva os itens novos da caixa de pautas para `campaign_signals`, gravando as contagens e métricas do motor em cada execução. A tela só lê; se o motor estiver atrasado (sem execução boa há 30 min), a abertura sincroniza ela mesma, como reserva. A situação do motor aparece no topo da tela. Parada: `LN_MOTOR_PAUSED=1`.
- **Campanhas consolidadas e Nota da oferta (M0-4):** a tarefa `campanhas.consolidar` (15 min) reagrupa 25 meses de leituras em `loyalty_campaigns` (id estável, situação vigente/estimada/encerrada, retroativa sim/não) com a Nota da oferta (`src/campaigns/score.ts`, versão `nota-v0`): bônus diante das campanhas anteriores do mesmo par em 12 meses (até 60), recorde em 12 meses (+15), todos os cartões (+10), duração (até +10), relâmpago (+5); com menos de 3 anteriores, escala absoluta e selo `sem_historico`. Leitura da carga retroativa usa fonte `retro:<fonte>`.
- **Faixa quente (M0-3):** a tarefa `radar.quente` (`apps/workers/src/radar-hot-lane.ts`, ciclo de 5 min) lê só o feed RSS dos blogs de milhas habilitados (Passageiro de Primeira, Melhores Destinos, Pontos pra Voar, Mestre das Milhas, Melhores Cartões), sem ler páginas nem gravar na caixa de pautas, e grava as campanhas com a hora do feed. Cada fonte usa no máximo 1/4 do seu teto por hora (teto 20/h → a cada 12 min; blogs com restrição → a cada 40 min), pelo contador por host no banco (uso `radar` do coletor).
- **Preço do milheiro (M0-5):** `src/campaigns/mile-price.ts` acha o preço do milheiro citado no título e no começo do texto ("milheiro a R$ 16,80", "R$ 24 o milheiro", "R$ 18,50 por mil pontos"), liga ao programa citado mais perto (de preferência antes) e grava em `mile_price_quotes` (tipo `custo_campanha` quando o texto fala de compra/bônus/transferência, senão `citado`; faixa R$ 5 a R$ 80). Alimentado pela caixa de pautas (`radar.sync`) e pelos feeds (`radar.quente`). É a série do Termômetro do milheiro: só fato publicado, nunca estimativa.
- Os itens novos da caixa de pautas viram leituras em `campaign_signals` (só fatos curtos + título e link). O título do item sobrevive ao prazo de 7 dias do texto bruto, então nada se perde entre aberturas. Pedido de retirada (título apagado) apaga a leitura.
- `campaign_feedback` guarda cada rótulo do editor; o motor usa o mais recente de cada par.
- **Métricas de desempenho** (`metrics.ts`, no topo da tela): campanhas, leituras e fontes; % com hora exata; precisão e revocação do contra-ataque contra o rótulo do editor; **Brier** e acertos da previsão de resposta, testada contra o passado (para cada gatilho encerrado, o modelo é reajustado só com o que existia antes dele).

## Produtos da Fase 1 (motor, `produtos.calcular` a cada hora)

O motor do worker lê `loyalty_campaigns` (760 dias) e grava em `intel_snapshots` (chave produto + período, metodologia `produtos-v0`):

- `historico_pares` (período = dia de Brasília): por par, campanhas e média/máximo em 12 meses, campanha vigente diante da média e
  próximo bônus provável em 30 dias (Poisson pela frequência do par, janela de 90 a 365 dias; abaixo de 3 campanhas não há número).
- `indice_agressividade` (período = semana de Brasília, segunda-feira): soma das notas das campanhas da semana por programa (quem
  recebe a transferência ou faz a campanha), sobre a semana × programa mais forte das últimas 12 (= 100).
- `mapa_parcerias` (período = mês): pares origem → destino de transferência, contagem em 12 meses, par novo no mês, par silencioso
  (180+ dias). Paridade padrão vem só da tabela curada `transfer_parities` (migração 0045), gravada pela redação no Studio
  com link https da fonte e data da conferência (POST `/api/studio/radar/paridades`, entidades:update, auditado); nada é inferido.

Portões: o índice só pode ir a público com 4+ semanas observadas (`gates_ok`); pares sem amostra viram nota. Studio em
`/studio/radar/produtos` (API `GET /api/studio/radar/produtos?par=`), lendo a foto; sem foto, calcula na hora sem gravar.

## Carga retroativa (motor, `radar.retroativa` a cada 10 min, até concluir)

Lê uma vez o arquivo público dos 5 blogs da faixa quente pela busca do próprio site em feed (WordPress `/?s=<busca>&feed=rss2&paged=N`,
ou `/search/<busca>/feed/rss2/`), com 3 buscas ("transferência bonificada", "bônus transferência", "compra de pontos"), até 24 meses,
o fim do arquivo (404) ou 80 páginas. Grava em `campaign_signals` com fonte `retro:<fonte>` (campanha só com leituras retroativas =
histórica) e o preço do milheiro citado. Posts da última semana ficam para as faixas ao vivo. Ritmo: até 15% do teto por hora do
site, pelo mesmo coletor (robots.txt, contador por host); robots.txt barrando as duas formas deixa a fonte "bloqueada", sem desvio.
Progresso em `radar_backfill` (migração 0044).

## Mudança de regra (motor, `regras.detectar`, uma vez por dia a partir das 4h de Brasília)

Lê as páginas de regulamento das fontes oficiais habilitadas (termos/listagem com "regulamento", "termos" ou "condições" no
caminho, no host da fonte) pelo coletor de sempre, direto ou pelo serviço de leitura (DP-127, teto diário por host). Guarda só a
impressão (hash de 12 caracteres) de cada frase de 40+ caracteres em `rule_pages`; quando 2+ frases entram ou saem, registra em
`rule_changes` com até 5 trechos curtos das frases novas e os assuntos (paridade, validade, bônus, transferência, taxa, clube,
resgate, categoria). Migração 0046. A confirmação oficial de campanha segue pela leitura das fontes oficiais (`officialConfirmed`).

## Páginas públicas (Fase 2, prontas e desligadas)

`/indicadores/transferencias` e `/indicadores/transferencias/<par>` no portal, sobre a API pública `GET /api/publico/campanhas` e
`/api/publico/campanhas/<par>`, que só leem as fotos do motor e as campanhas consolidadas (sem identificador interno de fonte;
próximo bônus só em faixa e com 3+ campanhas). Ligam junto com o Market Data do portal (`flags.marketData` em
`apps/web/app/(portal)/_lib/flags.ts`), decisão do dono; desligadas respondem 404. O índice só aparece com 4+ semanas observadas
E 28 dias de `produtos.calcular` no ar (a carga retroativa enche as semanas logo de cara).

## Bloco da newsletter e alertas (Fase 2)

- `produtos.calcular` grava `bloco_newsletter` por semana: campanhas da semana pela nota, índice só quando público, pares para ficar
  de olho. Texto pronto para copiar no Studio; a The Loyal segue desligada.
- `campanhas.consolidar` alerta uma vez por campanha ao vivo com nota 80+ vista nas últimas 48 h (`offer_alerts`, migração 0047;
  linha "ALERTA oferta forte:" no log do worker). A redação marca como visto no Studio (POST `/api/studio/radar/alertas`, auditado).

## Anuário das campanhas (Fase 2)

`produtos.calcular` grava `anuario` por ano: o corrente (parcial) e, em janeiro e fevereiro, o anterior (rascunho até 15/01, depois
final para a redação). Totais por tipo, mês e programa, recordes de 12 meses, 10 melhores pela nota, parcerias mais ativas. Studio
em `/studio/radar/anuario`. Publicação em fevereiro por decisão do dono; patrocínio desligado.

## Briefing por cliente e painel trimestral (Fase 3)

Clientes do piloto B2B em `intel_clients` (empresa, programas próprios, concorrentes; sem contato pessoal) e relatórios em
`client_reports` (migração 0048). A tarefa `clientes.relatorios` (60 min) calcula para cada cliente ativo o briefing da semana
(campanhas próprias e dos concorrentes pela nota, pares para ficar de olho, mudanças de regra, milheiro citado) e o painel do
trimestre (campanhas, bônus, nota média, ofertas fortes, participação nas notas), só com dados públicos do radar. Studio em
`/studio/radar/clientes` (cadastro: admin, editor-chefe, editor; leitura: quem lê entidades). Envio desligado.

## Monitor regulatório (Fase 3)

`regulatorio.monitorar` (60 min) lê a caixa de pautas e separa o que as fontes oficiais de regulação e fiscalização (CVM, BCB,
Senacon, ANAC, ANPD, Cade, Senado, Câmara, Procon-SP) publicaram sobre fidelidade: projeto de lei (com número), decisão, norma ou
notícia, com assuntos (venda de milhas, validade, consumidor, dados, concorrência, cartão, aviação). Tabela `regulatory_items`
(migração 0049), só título, link e data; item retirado pela fonte sai. Aparece no Studio e no briefing de todos os clientes.

## Rumo (pedido do dono, 07/12)
O radar fica no Intelligence e acompanhamos as métricas de desempenho. Depois entra na newsletter e, mais adiante, vira produto vendido com acesso antecipado. Por isso: tudo sai de funções puras (a newsletter reaproveita `RadarReport`), o ponto de vista é parâmetro (visão neutra para o portal; LATAM/GOL/Azul para um cliente), e as métricas mostram com número se o motor acerta.

## Próximos passos (cada um é uma rodada separada)
1. **Coleta mais frequente nas fontes de campanha** (hoje 2 h): a precisão do "9h → 13h" depende disso e da hora que a fonte publica.
2. **Bloco do radar na newsletter** (The Loyal): agenda da semana, contra-ataques confirmados e previsões, a partir do mesmo `RadarReport`.
3. **Produto com acesso antecipado**: área de assinante com ponto de vista por cliente, alertas de contra-ataque e histórico; decidir o que é público (sem menção a IA) e o que é pago.
4. Extrator com modelo barato só para títulos que as regras não entendem, dentro do teto de US$ 50/mês, medindo o ganho nas métricas.

## Termômetro do milheiro e The Loyal Pro (Fase 4)

- `mileThermometer` (thermometer.ts) resume as cotações gravadas em `mile_price_quotes` por programa: mediana, mínimo, máximo e tendência de 30 dias. Só sai com 5 cotações ou mais (`THERMOMETER_MIN_QUOTES`). Snapshot `termometro_milheiro`.
- `proEdition` (pro-edition.ts) monta a prévia semanal do The Loyal Pro: ofertas fortes, próximos bônus prováveis, mudanças de regra, itens regulatórios e termômetro. Snapshot `edicao_pro`, sempre com `gatesOk=false` e nota "envio desligado": não há envio pago até decisão do dono.
- Página pública `/indicadores/milheiro` e `/api/publico/milheiro` ficam atrás do mesmo interruptor das campanhas públicas (`flags.marketData`), hoje desligado; com ele desligado respondem 404.

## Benchmark de cartões (Fase 4)

- Tabela curada `card_benchmarks` (migração 0050): um cartão por linha, com emissor, programa dos pontos, pontos por US$, anuidade, renda mínima, destaques, link https da página do emissor e data da conferência. Gravada no Studio (`/studio/radar/produtos`, POST `/api/studio/radar/cartoes`, auditado). Nada é inferido de matéria.
- `cardBenchmark` (cards.ts) ordena por pontos por dólar, desempata pela anuidade menor e marca como vencida a conferência com mais de 90 dias.
- Visão pública `/indicadores/cartoes` e `/api/publico/cartoes` só mostram linhas não vencidas, atrás do mesmo interruptor do Market Data (404 enquanto desligado).

## Área do assinante (primeiro passo para vender)

- O cliente do piloto lê o próprio briefing da semana e os painéis trimestrais em `/assinante/<token>`, sem login. O link é gerado no Studio, na página do cliente (`POST /api/studio/radar/clientes/:id/acesso`, `entidades:update`, auditado).
- O token tem 256 bits e aparece uma única vez, para quem gerou. O banco guarda só a impressão SHA-256 (tabela `client_access_links`, migração 0052). Só um link vale por cliente: gerar outro revoga o anterior. Validade padrão de 90 dias (1 a 366), revogável a qualquer momento; cliente pausado também perde o acesso.
- `GET /api/assinante/:token` responde 404 uniforme para flag desligada, token desconhecido, revogado, vencido ou cliente pausado; sai com `Cache-Control: private, no-store` e `X-Robots-Tag: noindex, nofollow`. A resposta não leva id de cliente nem identificador interno de fonte.
- Tudo atrás da flag `intelligenceAssinantes`, desligada. Ligar é decisão do dono (commit revisado com DP). Não há cobrança nem envio: a venda do piloto segue por contrato e fatura; meio de pagamento (`planosPagos`), envio do briefing por e-mail e alertas por WhatsApp continuam fora, à espera de decisão.
