# Inventário de atos sem assinatura raiz

Gerado em 08/12/2026 a partir do histórico da `main` (primeiro pai), de `e2f7dd24` (PR #89, 28/11/2026) até `09aa3352f0285fa0b639f041ca1d223b38eb2a86`.
Só leitura do histórico: nada no verificador ou no produto foi alterado para gerar este arquivo.

Reproduzir: `git log --first-parent --reverse e2f7dd24..09aa3352` e, por commit, `git diff --name-only <pai> <commit>`.

Caminhos tratados como protegidos: `governance/`, `verifier-kit/`, `.github/`, `contracts/`, `packages/contracts/src/flags*` (flags de produção), `packages/db/drizzle/` (migrações) e `tools/gov.py`.

## Entradas na main (85, sendo 2 commits diretos sem PR)

| PR | Commit na main | Data | Resumo | Tamanho | Caminhos protegidos tocados |
|---|---|---|---|---|---|
| #90 | `4460d5c0` | 2026-11-28 | benchmark e pauta: retira o texto de fontes citadas e passa a receber chave só por variável de ambiente | 16 arq, +385/-242 | nenhum |
| #91 | `592abace` | 2026-11-28 | fix(intelligence): scripts de provedor recebem a chave só por entrada; sem caminho local | 11 arq, +140/-57 | nenhum |
| #92 | `092ecd21` | 2026-11-28 | fix(home): bloco de agenda filtra a fonte válida antes de limitar | 2 arq, +110/-4 | nenhum |
| direto | `023057e5` | 2026-11-30 | Co-authored-by: OpenBot <335604065+openbotgit[bot]@users.noreply.github.com> | 2 arq, +187/-11 | nenhum |
| #95 | `df3372e1` | 2026-11-30 | Registro das decisoes ate a DP-114 e ADR-006 - ato raiz (5a sessao) | 2 arq, +227/-2 | governance |
| #97 | `343c4355` | 2026-12-01 | R0-08: texto v10 dos ADRs (3398c4bf) | 5 arq, +10/-16 | nenhum |
| #96 | `d3a75009` | 2026-12-01 | M-COMP3: composto ca69b5e6 + 10 itens revisados + CSP re-aplicado (66f48d76) | 188 arq, +6251/-732 | nenhum |
| #98 | `50e7d728` | 2026-12-01 | M-ALVO-NOVO (207a4e44) | 0 arq, +0/-0 | nenhum |
| #100 | `d674ae5c` | 2026-12-01 | Sec/r0 02 deposito 50e7d728 | 6 arq, +221/-205 | governance |
| #55 | `f059f9fe` | 2026-12-02 | ci: instala o workflow de CI (nao bloqueante) | 2 arq, +69/-4 | .github |
| #61 | `3f6680d4` | 2026-12-02 | Portal: Moves com estado honesto, e2e da seed v3 (pessoas, empresas, editorias) e og:image por matéria | 39 arq, +1511/-79 | nenhum |
| #102 | `f486c2fc` | 2026-12-02 | R-bfaf: autoria do cartao quebra + React 418 (bc2a5392, 391c4c4b, bfaf3803) | 2 arq, +49/-4 | nenhum |
| #103 | `6c92913d` | 2026-12-02 | Atto raiz: baseline assinado para R0-04/R0-09 (74b4a54b) | 0 arq, +0/-0 | nenhum |
| #104 | `87bf77f3` | 2026-12-02 | Ato raiz (Mac): baseline assinado pela raiz vigente 2D7BE891 | 0 arq, +0/-0 | nenhum |
| #106 | `83c6f3dc` | 2026-12-02 | Sec/r0 02 deposito 87bf77f3 | 4 arq, +30/-13 | governance |
| #105 | `eb459137` | 2026-12-02 | fix(R0-02): corrige registro editorial do R0-02 (aceite do PM, sessao de assinatura 2026-12-02) | 1 arq, +12/-6 | nenhum |
| #107 | `2b9311ae` | 2026-12-05 | Entrega direta: branches limpas integradas + Deployment Reporter | 132 arq, +2535/-277 | nenhum |
| #108 | `c883d9f9` | 2026-12-05 | Fábrica autônoma na Anthropic + post automático no LinkedIn (DP-115, DP-116) | 102 arq, +6196/-483 | governance; flags |
| #109 | `0bfc7f12` | 2026-12-05 | workers: log dos códigos de bloqueio da fábrica | 1 arq, +2/-0 | nenhum |
| #110 | `387feeb9` | 2026-12-05 | Fábrica: prompt editorial-0.4 e uma reescrita guiada contra cópia literal | 14 arq, +303/-44 | nenhum |
| #111 | `4ec43b7c` | 2026-12-05 | Prompt editorial-0.5 contra cópia, log da sub-checagem; Studio Publicações (L-14) e retirada (L-15) | 37 arq, +1375/-25 | nenhum |
| #112 | `db06c4d0` | 2026-12-05 | Monitoramento da Fábrica (L-11), backup (L-12), teto único US$50 (L-13) | 40 arq, +2052/-735 | nenhum |
| #113 | `5165fb3f` | 2026-12-05 | Fábrica: filtro de atualidade e recibo do mLabs tolerante; contrato de ambiente | 10 arq, +341/-23 | nenhum |
| #114 | `d3e720ea` | 2026-12-05 | Fábrica: fonte primária antes de blog; bloqueio sem modelo não ocupa vaga | 3 arq, +42/-7 | nenhum |
| #115 | `8920d20a` | 2026-12-05 | Alerta de produção por issue do GitHub e logs operacionais no banco (L-11) | 6 arq, +171/-5 | .github |
| #117 | `342ce08d` | 2026-12-06 | Fábrica: fila por prioridade da fonte (governo por último) | 3 arq, +92/-2 | nenhum |
| direto | `1e5b9b8a` | 2026-12-06 | Create settings.json | 1 arq, +30/-0 | nenhum |
| #118 | `0d5c11a8` | 2026-12-06 | feat(openbot): identidade de serviço no Studio (L-04b) | 6 arq, +273/-1 | nenhum |
| #119 | `5195879c` | 2026-12-06 | feat(fabrica): log mostra o motivo da recusa do revisor | 2 arq, +29/-1 | nenhum |
| #120 | `f7abb1b2` | 2026-12-06 | fix(portal): arte padrão da marca no lugar da cena genérica por editoria | 3 arq, +81/-66 | nenhum |
| #121 | `3420a653` | 2026-12-06 | feat(fabrica): DP-117 amplia fontes que ancoram e filtra secundárias pelas 10 editorias | 8 arq, +203/-16 | governance |
| #122 | `8a31da07` | 2026-12-06 | Fábrica: revisor com regra 7 + DP-118 (pessoas e vendas de anúncio em produção) | 13 arq, +151/-72 | governance; flags |
| #123 | `90e41ab1` | 2026-12-06 | Métricas para o OpenBot, imagem da fonte (DP-119) e Intelligence populada em produção (DP-118) | 25 arq, +593/-58 | governance; .github |
| #124 | `f603e31e` | 2026-12-06 | DP-120: Melhores Destinos e Consumidor Moderno podem ancorar | 3 arq, +18/-6 | governance |
| #125 | `0c7c84e5` | 2026-12-06 | DP-121: blogs brasileiros de fidelidade ancoram (Passagens Promo) | 3 arq, +15/-4 | governance |
| #126 | `2c8cd477` | 2026-12-06 | Fábrica: filtro de fidelidade antes do modelo e até 2 reescritas contra cópia | 9 arq, +85/-31 | nenhum |
| #127 | `6ae4088a` | 2026-12-06 | OpenBot: métricas com custo do mês (teto US$ 50) | 2 arq, +13/-1 | nenhum |
| #128 | `347d224a` | 2026-12-06 | DP-122: fontes secundárias em inglês saem da coleta | 3 arq, +34/-0 | governance |
| #129 | `97d62acd` | 2026-12-06 | DP-123: varredura semanal do Intelligence; fábrica sem teto diário | 4 arq, +139/-0 | governance |
| #130 | `086ec8ab` | 2026-12-06 | LinkedIn com imagem T01 e extração por modelo no Intelligence | 12 arq, +1153/-54 | nenhum |
| #132 | `6cda82f3` | 2026-12-07 | Coleta: pular matérias já conhecidas antes da leitura | 4 arq, +66/-10 | nenhum |
| #133 | `05ad6446` | 2026-12-07 | DP-124: cópia em 15 palavras e tema pelas 10 editorias | 8 arq, +57/-19 | governance |
| #134 | `c57f764c` | 2026-12-07 | DP-124: prompts alinhados ao limite de 15 palavras | 3 arq, +5/-5 | nenhum |
| #135 | `9ee47bcd` | 2026-12-07 | FinOps: ritmo do mês; título no log de fora do tema | 6 arq, +205/-1 | nenhum |
| #136 | `a2f67d70` | 2026-12-07 | Coleta: corrige 4 bugs do coletor e 6 cadastros de fontes | 7 arq, +198/-19 | nenhum |
| #137 | `0d1c0736` | 2026-12-07 | DP-125: paywall com selo de gratuidade, gzip, fontes retiradas e fontes oficiais novas | 16 arq, +472/-16 | governance |
| #138 | `325b8bf4` | 2026-12-07 | DP-126: campanhas de milhas, imagem da fonte, LinkedIn só principais com foto, BNDES | 14 arq, +135/-23 | nenhum |
| #140 | `ac932a5a` | 2026-12-07 | DP-126: agenda de eventos preenchida (curadoria + Panrotas, coleta diária) | 20 arq, +838/-8 | governance; flags |
| #139 | `0c7a3684` | 2026-12-07 | Intelligence: radar de campanhas (motor, histórico, métricas e tela no Studio) | 33 arq, +9851/-10 | migração 0038, 0038 |
| #141 | `dcdccb88` | 2026-12-07 | DP-126: LinkedIn com as mais replicadas; motivo das falhas da releitura | 6 arq, +108/-29 | nenhum |
| #142 | `91b72070` | 2026-12-07 | Banco de imagens próprio com etiquetas (fotos já publicadas reaproveitadas) | 15 arq, +8625/-10 | migração 0039, 0039 |
| #143 | `41a090da` | 2026-12-07 | Worker: migrações na subida (LN_DB_MIGRATE_ON_BOOT) | 3 arq, +62/-0 | nenhum |
| #144 | `03c96408` | 2026-12-07 | Fábrica: sites dos programas lidos pela Tavily (DP-127) | 11 arq, +134/-9 | nenhum |
| #145 | `061a8e87` | 2026-12-07 | Intelligence: páginas barradas na releitura lidas pela Tavily (DP-127) | 3 arq, +44/-3 | nenhum |
| #146 | `b38bb37d` | 2026-12-07 | Leitura via provedor: Firecrawl de reserva da Tavily (DP-127) | 9 arq, +167/-18 | nenhum |
| #147 | `8a8fe8c4` | 2026-12-07 | fontes: religa as 8 fontes dos programas (DP-127) | 2 arq, +50/-4 | nenhum |
| #148 | `eace87cf` | 2026-12-07 | Redação: texto 100% do LN, sem citar o veículo-fonte, com piso de tamanho (DP-128) | 15 arq, +299/-272 | nenhum |
| #149 | `a4076acc` | 2026-12-07 | redação: cópia de trecho da fonte deixa de barrar a matéria (DP-129) | 8 arq, +41/-26 | governance |
| #150 | `7b1f8254` | 2026-12-07 | Leitura via provedor: Exa como segunda reserva (DP-127) | 5 arq, +96/-3 | nenhum |
| #151 | `add1d281` | 2026-12-07 | Intelligence: tira do ar Moves, Pessoas e Empresas; fica só o radar | 27 arq, +155/-51 | flags |
| #152 | `27caca64` | 2026-12-07 | Fábrica: alerta tudo_bloqueado ignora matérias barradas na triagem | 3 arq, +38/-5 | nenhum |
| #153 | `c1a61b56` | 2026-12-07 | âncora: Panrotas, Mobile Time e StartSe como fonte principal (DP-130) | 4 arq, +20/-6 | governance |
| #154 | `abc56d80` | 2026-12-07 | Motor do Intelligence (Fase 0): agenda persistente no worker e radar a cada 15 min | 19 arq, +8646/-61 | migração 0040, 0040 |
| #155 | `be909d57` | 2026-12-07 | Motor do Intelligence (Fase 0): campanhas consolidadas e Nota da oferta v0 | 17 arq, +8596/-13 | migração 0041, 0041 |
| #156 | `8d7e5be9` | 2026-12-07 | Motor do Intelligence (Fase 0): faixa quente dos feeds dos blogs de milhas | 11 arq, +157/-6 | nenhum |
| #157 | `3962416d` | 2026-12-07 | Motor do Intelligence (Fase 0): grava o preço do milheiro citado nas fontes | 14 arq, +8570/-13 | migração 0042, 0042 |
| #158 | `0e4f0e1c` | 2026-12-07 | Motor do Intelligence (Fase 1): histórico por par, índice de agressividade e mapa de parcerias | 24 arq, +9175/-7 | migração 0043, 0043 |
| #159 | `70885241` | 2026-12-08 | Motor do Intelligence (Fase 1): carga retroativa de 24 meses dos blogs de milhas | 15 arq, +8836/-7 | migração 0044, 0044 |
| #160 | `9f251572` | 2026-12-08 | Motor do Intelligence (Fase 1): paridades de transferência curadas no Studio | 17 arq, +8800/-27 | migração 0045, 0045 |
| #161 | `ec3200f0` | 2026-12-08 | Motor do Intelligence (Fase 1): detector diário de mudança de regra nas páginas oficiais | 20 arq, +9123/-10 | migração 0046, 0046 |
| #162 | `6a11ad4b` | 2026-12-08 | Motor do Intelligence (Fase 2): páginas públicas de transferências, prontas e desligadas | 14 arq, +384/-4 | nenhum |
| #163 | `f03312aa` | 2026-12-08 | Motor do Intelligence (Fase 2): bloco semanal Radar de campanhas para a newsletter | 8 arq, +125/-20 | nenhum |
| #164 | `ecb86ff3` | 2026-12-08 | Motor do Intelligence (Fase 2): alertas de oferta forte | 16 arq, +8969/-8 | migração 0047, 0047 |
| #165 | `f29ea285` | 2026-12-08 | Motor do Intelligence (Fase 2): anuário das campanhas no Studio | 12 arq, +237/-4 | nenhum |
| #166 | `b7453afd` | 2026-12-08 | Motor do Intelligence (Fase 3): clientes do piloto com briefing semanal e painel trimestral | 28 arq, +9552/-9 | migração 0048, 0048 |
| #167 | `6751b505` | 2026-12-08 | Motor do Intelligence (Fase 3): monitor regulatório | 23 arq, +9263/-12 | migração 0049, 0049 |
| #168 | `d736e629` | 2026-12-08 | Motor do Intelligence (Fase 4): termômetro do milheiro e edição The Loyal Pro | 17 arq, +252/-7 | nenhum |
| #169 | `d8597399` | 2026-12-08 | Motor do Intelligence (Fase 4): benchmark de cartões | 25 arq, +9459/-11 | migração 0050, 0050 |
| #170 | `617cfa14` | 2026-12-08 | worker: título e URL de origem dos itens não publicados no log (DP-131) | 2 arq, +25/-3 | nenhum |
| #171 | `aaeeae23` | 2026-12-08 | Market Data ligado em produção (DP-132) | 10 arq, +65/-33 | governance; flags |
| #172 | `9a16d965` | 2026-12-08 | The Loyal: inscrição aberta no portal, sem envio (DP-132) | 23 arq, +9507/-41 | migração 0051, 0051 |
| #173 | `28ec879e` | 2026-12-08 | fábrica: propostas de volume (DP-133) | 4 arq, +29/-6 | governance |
| #174 | `94e05ed2` | 2026-12-08 | Market Data: corrige pares duplicados em /indicadores/transferencias | 3 arq, +31/-4 | nenhum |
| #175 | `81a336cf` | 2026-12-08 | fábrica: entidades HTML decodificadas e InfoMoney no feed de Milhas (DP-134) | 5 arq, +89/-6 | governance |
| #176 | `09aa3352` | 2026-12-08 | Market Data: corrige contagem dobrada e pares falsos no histórico de transferências | 11 arq, +115/-25 | nenhum |

## Decisões do proprietário registradas sem assinatura (DP-115 a DP-135)

O hash é o SHA-256 do registro em JSON canônico (chaves ordenadas, separadores `,` e `:`, UTF-8), como está em `governance/decisions.yaml`.
As DP-127, DP-128 e DP-131 estavam em vigor no código mas faltavam no arquivo; entraram como registro retroativo junto com este inventário.

| Decisão | Data | Onde foi dada | Vínculos | SHA-256 do registro |
|---|---|---|---|---|
| DP-115 | 2026-12-05 | proprietario (chat com o Claude Code, líder técnico) | DP-76, DP-77, DP-94, DP-96, DP-97 | `943fa398d99167b1aa068d5d2dbe83903eb073b1013d78bbff1fbeb67222a39d` |
| DP-116 | 2026-12-05 | proprietario (via coordenador da sessão do Claude Code) | DP-115 | `f45ce2eb75a8bba8f38be1e41b258e0e18f6fb1b45c616a252509e5433054172` |
| DP-117 | 2026-12-06 | proprietario (na sessão do Claude Code) | DP-59, DP-103 | `beab1d47b8444b2f481b0c1c832f588aba3f42d7a222d74ad51bd43426f9162d` |
| DP-118 | 2026-12-06 | proprietario (na sessão do Claude Code) | DP-38, DP-43, DP-57 | `44e56d263baddadca8ec949af63b8cac6b8831db2b13951f734ce65cc0ffdf88` |
| DP-119 | 2026-12-06 | proprietario (na sessão do Claude Code) | DP-29, DP-117 | `de9b965bd0b0afe1fbecb6ddbb6a61cfd12cd25494e82bafaa61fef4a602f811` |
| DP-120 | 2026-12-06 | proprietario (na sessão do Claude Code) | DP-59, DP-117 | `3281b16038855e86692ba42a3f57b6f23123d6eb436f032c1dd6b4afa9a9bf89` |
| DP-121 | 2026-12-06 | proprietario (na sessão do Claude Code) | DP-59, DP-117, DP-120 | `22b6e87ed7a0f8e08959c43f0b72bd1cddf5917f16e63ce7a41be5947ba7f711` |
| DP-122 | 2026-12-06 | proprietario (na sessão do Claude Code) | DP-29, DP-117 | `f681397f4e97b3b4823f302a2eb0379b64346de16bf79c27f227edb00e74a31f` |
| DP-123 | 2026-12-06 | proprietario (na sessão do Claude Code) | DP-115, DP-118, DP-119 | `237ce4bcb9fb7d903ea61339734a9c3614e6aac366c0837e2abed892c71a1791` |
| DP-124 | 2026-12-07 | proprietario (na sessão do Claude Code) | DP-29, DP-117, DP-123 | `c299fb17506af1fe97f5437e9ab66e33c522fa5833b4d6ecc1be1e3331c0b001` |
| DP-125 | 2026-12-07 | proprietario (na sessão do Claude Code) | DP-32, DP-58, DP-121, DP-123 | `638609187e3a77a3e0dd4adcc652a2febe43b29489c5df0656c9f8386e0c6382` |
| DP-126 | 2026-12-07 | proprietario (na sessão do Claude Code) | DP-29, DP-115, DP-125 | `4561e18df7c2cf44de7f3e4f84a3031e923690172680e4fd0d39af52969b2689` |
| DP-127 | 2026-12-07 | proprietario (no projeto do Claude) | DP-103, DP-117 | `55732c7b4fb893814f019e9784e45cd682fa154be4635551fa028af1bb1f65ce` |
| DP-128 | 2026-12-07 | proprietario (no projeto do Claude) | DP-59, DP-124 | `a21fa523eb87016739eb5e3fa9efd9bc7551cd9260f7636efa7f4151127dc3b4` |
| DP-129 | 2026-12-07 | proprietario (na sessão do Claude Code) | DP-29, DP-124, DP-128 | `947ca4a65495389f8dff813917480c9eede93e02d8bf0608d8886db6235f9a4c` |
| DP-130 | 2026-12-08 | proprietario (na sessão do Claude Code) | DP-59, DP-117, DP-120, DP-128 | `955713e8691994016b676682296f443254fc746c21e3325c5ea94d9f2ba26338` |
| DP-131 | 2026-12-08 | proprietario (no projeto do Claude) | DP-115 | `4c6b1be141ca5f0fc42b8496bdf011d187ed1241cd77e1cb7cd5f310770fd99b` |
| DP-132 | 2026-12-08 | proprietario (no projeto do Claude) | DP-57, DP-115, DP-118 | `b231af982cd88997953fee877bfbb88f783b9c12498fb06aaf69b206abd910fc` |
| DP-133 | 2026-12-08 | proprietario (no projeto do Claude) | DP-103, DP-117, DP-130 | `c8214b2759094d9ef430c66cf7387a041475e848e1e83f611ccf6fb6eee65656` |
| DP-134 | 2026-12-08 | proprietario (no projeto do Claude) | DP-117, DP-127, DP-130, DP-133 | `3556fa86133a4af21c8795547c905d268e4aede40b55a4f7264fdd39b30ef915` |
| DP-135 | 2026-12-08 | proprietario (no projeto do Claude) | DP-115, DP-123, DP-128, DP-129, DP-132 | `293125a6bed400a920d0e54d44ca73f48f74512077c9f80ece4dd70159f9b898` |

## Texto de cada decisão

### DP-115 (2026-12-05)

o proprietário (Founder) decidiu, em 05/12/2026, que a geração de notícias, de ilustrações e de posts no Instagram aconteçam de forma AUTÔNOMA em produção, sem revisão humana prévia, e que a operação passe depois ao OpenBot com o time de conteúdo. Textos como recebidos: "Pode gerar sozinho desde agora usando opemrouter hoje mas quem será responsável no futuro será o openbot com o time de conteúdo" e "Preciso ter a plataforma funcional em produção, que a geração de notícias, de imagens, de POST no Instagram acontecem de forma autônoma, e então depois fazer o handover para open bot". Na mesma ordem de serviço o proprietário suspendeu assinaturas GPG e atos raiz como pré-requisito: este registro NÃO é assinado.

**Efeito no código:** FLAG_RELEASES = { staging: 'DP-115', production: 'DP-115' } e o nome em PRODUCTION_FLAGS_ON para editorialCollector, editorialPipeline, modelosHabilitados, publicacaoAutonoma, instagram. rotulagemIa NÃO é liberada: em 05/12/2026 o Founder decidiu que não há nenhum rótulo de IA ao leitor ("Não é pra ter nenhum rótulo de ia"); o canal social é o LinkedIn. Continuam obrigatórias as regras determinísticas (rules.ts), a checagem de fatos, o bloqueio de conteúdo sensível, o recibo com hash e o bloqueio de conteúdo simulado; tetos diários (LN_FACTORY_MAX_DAILY, LN_SOCIAL_MAX_DAILY), kill switches (LN_FACTORY_PAUSED, LN_SOCIAL_PAUSED) e o teto agregado de US$ 50/mês pelo ledger persistente. Fontes só entram habilitadas com registro de revisor. Nota (05/12/2026): o canal social do post autônomo é o LinkedIn (página Loyalty News no mLabs), por decisão do Founder em 05/12/2026; flag linkedin (FLAG_RELEASES DP-115 e PRODUCTION_FLAGS_ON), envio restrito por código a channels ['linkedin'] (o perfil do mLabs também guarda canais de outra empresa, que nunca recebem post); o texto público do post não menciona IA, geração automática, modelo nem provedor.

### DP-116 (2026-12-05)

o proprietário (Founder) decidiu, em 05/12/2026, que todo o texto da Fábrica rode na API da Anthropic: claude-sonnet-5-5 redige, claude-opus-5-5 faz a checagem de fatos e a revisão, claude-haiku-5-5 faz a triagem; a checagem/revisão conta como independente quando vem de MODELO diferente do que redigiu, mesmo no mesmo provedor (mesmo modelo não é independente). Decisão transmitida pelo coordenador da sessão. Como no DP-115, as assinaturas GPG e atos raiz estão suspensos como pré-requisito: este registro NÃO é assinado.

**Efeito no código:** pipeline de texto todo na Anthropic: LN_MODEL_DRAFT (padrão claude-sonnet-5-5), LN_MODEL_CHECK (padrão claude-opus-5-5, checagem e revisão), LN_MODEL_TRIAGE (padrão claude-haiku-5-5); sem ANTHROPIC_API_KEY o worker registra no_provider e não redige; a pré-checagem de saldo do OpenRouter sai. Independência por modelo distinto (rules/independence.ts) nos estágios do pipeline, no gate de publishApproved, na correção e na rechecagem do servidor (servico-fabrica.ts); o recibo interno registra o modelo redator e o checador. Todas as claims continuam precisando de 'pass'; regras determinísticas, bloqueio de conteúdo sensível, hash do recibo e bloqueio de conteúdo simulado inalterados. Orçamento: teto de US$ 50/mês inalterado; verba openai (20) passa para anthropic (22 -> 42); o Opus em fact_check/editorial_review conta na verba anthropic, não no sublimite de escalonamento de US$ 5; parada (kill switch), idempotência e teto mensal mantidos.

### DP-117 (2026-12-06)

o proprietário (Founder) decidiu, em 06/12/2026, ampliar a lista de fontes secundárias que podem ancorar uma matéria (DP-59): entram os blogs de milhas Pontos pra Voar e Melhores Cartões e, SÓ em fidelidade e em finanças ligadas à fidelidade, os veículos InfoMoney e Seu Dinheiro. E pediu para aprimorar a regra: toda fonte secundária cujo assunto não cabe em nenhuma das 10 editorias do portal é barrada antes de gastar com modelo (o filtro não é exclusivo de fidelidade). Como no DP-115, as assinaturas GPG e atos raiz estão suspensos como pré-requisito: este registro NÃO é assinado.

**Efeito no código:** BLOG_ANCHOR_ALLOWLIST (packages/editorial/src/rules/blog-anchor.ts) com 6 fontes; InfoMoney e Seu Dinheiro com escopo 'fidelidade' (isLoyaltyTopic, packages/editorial/src/rules/loyalty-topic.ts). Na Fábrica (factory/run.ts), item de fonte secundária fora das 10 editorias (isPortalTopic) é bloqueado como not_relevant/off_topic sem busca de âncora nem modelo. Continuam: atribuição no texto ('segundo o <fonte>'), link, limite de cópia, checagem e revisão por modelo distinto do redator, citação entre aspas só com fonte primária.

### DP-118 (2026-12-06)

o proprietário (Founder) decidiu, em 06/12/2026, ligar em produção a Intelligence com pessoas (flag intelligencePessoas) e a venda de anúncios do comercial (flag adServerVendas). Como no DP-115, as assinaturas GPG e atos raiz estão suspensos como pré-requisito: este registro NÃO é assinado.

**Efeito no código:** FLAG_RELEASES.intelligencePessoas.production e FLAG_RELEASES.adServerVendas.production = DP-118; as duas entram em PRODUCTION_FLAGS_ON (packages/contracts/src/flags.ts). Pessoas: só nome, cargo e empresa de fonte pública e declarada (nada inferido, sem dado pessoal estendido; supressão e direito do titular continuam). Anúncios: só servem criativos reais aprovados; posição sem criativo fica oculta; venda e ativação continuam pelas regras do comercial.

### DP-119 (2026-12-06)

o proprietário (Founder) decidiu, em 06/12/2026, que a matéria usa a imagem da própria fonte, sem cadastro de direitos fonte a fonte, registrando os dados da imagem. Como no DP-115, este registro NÃO é assinado.

**Efeito no código:** O coletor guarda a og:image (https) da página. Fonte PRIMÁRIA oficial (programa de fidelidade, sala de imprensa, RI, associação, regulador, governo) sem base própria: a imagem entra como source_image com crédito 'Divulgação/<fonte>', link para a página e base excecao_validada referenciando DP-119 (decideImage). Fonte secundária (blog, imprensa, blog de empresa) continua sem foto: a autoria é de terceiros (fotógrafo, agência) que o proprietário não pode liberar. URL de imagem sugerida pelo modelo nunca basta sem base registrada.

### DP-120 (2026-12-06)

o proprietário (Founder) autorizou, em 06/12/2026, Melhores Destinos (www.melhoresdestinos.com.br) e Consumidor Moderno (consumidormoderno.com.br) a ancorar matéria, como os blogs do DP-59/DP-117. Registro NÃO assinado, como no DP-115.

**Efeito no código:** As duas entram em BLOG_ANCHOR_ALLOWLIST (extendedBy DP-120). Continuam: filtro das 10 editorias (DP-117), atribuição no texto, link, limite de cópia, checagem e revisão por modelo distinto do redator, citação entre aspas só com fonte primária.

### DP-121 (2026-12-06)

o proprietário (Founder) decidiu, em 06/12/2026, liberar todos os blogs brasileiros de fidelidade a ancorar matéria. Do cadastro, são blogs de fidelidade no Brasil: Passageiro de Primeira, Mestre das Milhas, Pontos pra Voar, Melhores Cartões, Melhores Destinos (já liberados) e Passagens Promo (incluído aqui). Registro NÃO assinado, como no DP-115.

**Efeito no código:** passagens-promo (passagenspromo.com.br) entra em BLOG_ANCHOR_ALLOWLIST (extendedBy DP-121). Blogs brasileiros de fidelidade cadastrados no futuro entram na lista por esta decisão. Ficam de fora blogs brasileiros que não são de fidelidade (viagem geral, finanças pessoais, CRM). Travas do DP-59/DP-117 mantidas.

### DP-122 (2026-12-06)

o proprietário (Founder) decidiu, em 06/12/2026, retirar da coleta as fontes em inglês (blogs e imprensa estrangeiros). Registro NÃO assinado, como no DP-115.

**Efeito no código:** A fábrica não coleta fonte SECUNDÁRIA da editoria global (os 33 blogs e veículos estrangeiros em inglês do cadastro: The Points Guy, Simple Flying, View from the Wing, Travel Codex, Point Hacks e demais), por isRetiredEnglishSecondary em packages/editorial/src/factory/collect.ts. Fontes PRIMÁRIAS oficiais em inglês (IATA, A4A, oneworld, Star Alliance, RI da LATAM, Nubank) continuam: são emissores dos próprios fatos.

### DP-123 (2026-12-06)

o proprietário (Founder) decidiu, em 06/12/2026, que a partir desta noite tudo roda 100% automático e com volume de produção: matérias publicadas sem limite diário, só o custo como limitador, preenchendo todas as editorias; varreduras semanais de pessoas e empresas novas no Intelligence começando agora; posts no LinkedIn com a matéria e imagem real da publicação no padrão do projeto (T01, degradê). Registro NÃO assinado, como no DP-115.

**Efeito no código:** Worker de produção: LN_FACTORY_MAX_DAILY=1000 e LN_FACTORY_MAX_DAILY_ATTEMPTS=3000 (na prática sem teto) e LN_FACTORY_INTERVAL_MIN=30; o limitador é o teto único de custo de US$ 50/mês (MONTHLY_CAP_MICRO), que não foi alterado. Nova varredura semanal (apps/workers/src/intelligence-discovery.ts): evidências PRIMÁRIAS oficiais coletadas nos últimos 7 dias passam pelo consumidor do Intelligence (nome, cargo e empresa declarados; Move detectado pede revisão humana); roda na subida e a cada 7 dias. Card T01 do LinkedIn em implementação.

### DP-124 (2026-12-07)

o proprietário (Founder) decidiu, em 07/12/2026, subir o limite do gate de originalidade para 15 palavras seguidas iguais à fonte (era 6 para fonte secundária e 8 para primária) e ampliar o filtro de tema: veículos de finanças, marketing e tecnologia podem trazer pauta de qualquer uma das 10 editorias (o escopo 'fidelidade' de InfoMoney e Seu Dinheiro deixa de restringir a pauta e a âncora); a triagem por modelo decide a relevância contra o escopo das 10 editorias. Registro NÃO assinado, como no DP-115.

**Efeito no código:** packages/editorial: COPY_RUN_LIMIT e COPY_RUN_LIMIT_SECONDARY = 15; vocabulário das editorias ampliado (bancos, marketing, tecnologia, mercado); isOffTopicSecondary e isPermittedBlogAnchor usam as 10 editorias para fontes com escopo fidelidade; triagem com escopo de cada editoria.

### DP-125 (2026-12-07)

o proprietário (Founder) decidiu, em 07/12/2026: (1) página que se declara gratuita no schema.org (isAccessibleForFree true, sem nenhuma parte marcada como paga) tem os marcadores de paywall conferidos só no HTML visível (Exame e Panrotas trazem a palavra 'paywall' no script em toda matéria aberta); formulário de senha, HTTP 401/402/403 e paywall visível continuam barrando; (2) o coletor pede respostas comprimidas (gzip), com o teto de 2 MB valendo sobre os bytes da rede e a descompressão com teto; (3) Passagens Promo e Accor saem da coleta por falha persistente; (4) entram fontes oficiais novas pesquisadas nesta data, habilitadas na subida do worker pelo mesmo caminho do Studio, só se nunca tiveram estado no CMS. Posts no LinkedIn sobre matérias de IA continuam bloqueados. Registro NÃO assinado, como no DP-115.

**Efeito no código:** packages/editorial: detectGate com declaresFree; fetcher com accept-encoding gzip; campo desativada no cadastro (motivo source_retired); apps/workers/src/fontes-aprovadas.ts (APROVACOES) aplicado na subida.

### DP-126 (2026-12-07)

o proprietário (Founder) pediu, em 07/12/2026, a agenda de eventos do portal preenchida, a partir da agenda da Panrotas e de mais fontes do setor. Fica assim: (1) semente curada de eventos de fidelização, pagamentos e varejo com data conferida na página citada como fonte; (2) Panrotas lida só na página de cada evento (/agenda-eventos/AAAA/M/slug_ID.html, liberada pelo robots.txt), nunca a lista por ajax (vedada pelo robots.txt); (3) só fatos (nome, período, local, site oficial) com a página da fonte como proveniência pública; (4) o evento entra aprovado pelo serviço (servico:agenda) e o Studio pode rejeitar ou editar; o coletor não mexe em rejeitado nem em evento moderado por gente. Registro NÃO assinado, como no DP-115.

**Efeito no código:** Flag agendaColetor (staging e produção, DP-126). packages/editorial/src/agenda (parser de datas em português, parser da página de evento da Panrotas, semente, rodada); Collector.fetchPage (mesmas travas da coleta); apps/workers/src/agenda-collector.ts (rodada diária, até 15 ids novos e 8 conferências por dia na Panrotas, teto por host compartilhado com a coleta de notícias).

### DP-127 (2026-12-07)

o proprietário (Founder) mandou, em 07/12/2026, religar as fontes dos programas (Smiles, LATAM Pass, Livelo, Dotz, KMV, Premmia), que passam a ser lidas por provedor de leitura (acesso 'via-provedor': Tavily, com Firecrawl e Exa como reservas) quando a leitura direta é barrada para IP de nuvem; sem login e sem paywall; chaves só como variável de ambiente do worker. Registro retroativo de 08/12/2026 (frente de fechamento, DP-135): a decisão já estava em vigor e citada no código, mas faltava neste arquivo; o texto literal do proprietário não foi recuperado e o registro foi reconstruído do código, dos commits e da memória do projeto. Registro NÃO assinado, como no DP-115.

**Efeito no código:** apps/workers/src/editorial-autopilot.ts (acesso via-provedor); apps/workers/src/fontes-aprovadas.ts (aprovação DP-127); apps/workers/src/intelligence-reread.ts (releitura pela cadeia de provedores).

### DP-128 (2026-12-07)

o proprietário (Founder) decidiu, em 07/12/2026, que a matéria é 100% da redação do Loyalty News: nunca citar o veículo de onde veio a informação no título, no resumo ou no corpo, nem 'Fonte:' ou 'Imagem:' no post do LinkedIn; o crédito fica só no bloco Fontes, com link, e sobre a foto do card. Corpo de 250 a 450 palavras, com piso de 180 (LN_BODY_MIN_WORDS). Registro retroativo de 08/12/2026 (frente de fechamento, DP-135): a decisão já estava em vigor e citada no código, mas faltava neste arquivo; o texto literal do proprietário não foi recuperado e o registro foi reconstruído do código, dos commits e da memória do projeto. Registro NÃO assinado, como no DP-115.

**Efeito no código:** packages/editorial/src/factory/prompts.ts; packages/editorial/src/rules/rules.ts; packages/editorial/src/pipeline/stages.ts; apps/workers/src/editorial-autopilot.ts (piso de palavras).

### DP-129 (2026-12-07)

o proprietário (Founder) mandou, em 07/12/2026, tirar o bloqueio de trecho copiado da fonte ('Tira o bloqueio de trecho copiado'). A cópia literal (copy_literal) deixa de barrar a matéria em qualquer gate (redação, revisão, publicação, rota de serviço e correção); a redação da fábrica ainda pede até duas reescritas guiadas com os trechos copiados, para o texto sair com palavras próprias (DP-128), e esgotadas as reescritas a matéria segue. Os demais gates (números e datas nas evidências, falas literais, âncora primária, atribuição, direitos, tom) continuam. Registro NÃO assinado, como no DP-115.

**Efeito no código:** packages/editorial: runDeterministicChecks só roda checkOriginality com originality: true; o estágio de redação usa o detector só para pedir a reescrita guiada; copyBlocks mantém a regra antiga apenas no ensaio histórico do piloto.

### DP-130 (2026-12-08)

o proprietário (Founder) decidiu, em 08/12/2026, que Panrotas, Mobile Time e StartSe (imprensa do setor) podem ser a âncora principal de uma matéria, como os blogs da DP-59 ('Sim, libera panrotas, mobile time, startar, passageiro de primeira, mestre das milhas'); Passageiro de Primeira e Mestre das Milhas já ancoravam desde a DP-59. Continuam: checagem por provedor diferente do redator, revisão independente, crédito no bloco Fontes com link, correção pública; citação entre aspas segue pedindo fonte primária. Registro NÃO assinado, como no DP-115.

**Efeito no código:** packages/editorial/src/rules/blog-anchor.ts: panrotas, mobile-time e startse na BLOG_ANCHOR_ALLOWLIST, sem escopo.

### DP-131 (2026-12-08)

o proprietário (Founder) pediu, em 08/12/2026, para auditar o que a Fábrica veta: o log do worker passa a trazer a origem pública (título e URL da fonte) dos itens não publicados, nunca o texto. Registro retroativo de 08/12/2026 (frente de fechamento, DP-135): a decisão já estava em vigor e citada no código, mas faltava neste arquivo; o texto literal do proprietário não foi recuperado e o registro foi reconstruído do código, dos commits e da memória do projeto. Registro NÃO assinado, como no DP-115.

**Efeito no código:** apps/workers/src/editorial-autopilot.ts (originDetail).

### DP-132 (2026-12-08)

o proprietário (Founder) respondeu, em 08/12/2026, às decisões abertas do motor do Intelligence: (1) ligar o Market Data do portal ('Ligue'), com as páginas de transferências bonificadas, termômetro do milheiro e cartões que mais pontuam; (2) abrir a inscrição da newsletter The Loyal sem nenhum envio por enquanto ('Abre a newsletter pra assinar sem envio ainda'); (4) teto de US$ 5/mês de chamadas de modelo para o Intelligence, dentro do teto geral de US$ 50 ('ok'); (5) sem área de assinante nem cobrança: os produtos pagos rodam só no Studio ('ainda sem. Produto vai rodar interno'). O índice de agressividade segue com portão próprio (4 semanas observadas e 28 dias de motor no ar). Registro NÃO assinado, como no DP-115.

**Efeito no código:** packages/contracts/src/flags.ts: portalMarketData com FLAG_RELEASES staging e production DP-132 e em PRODUCTION_FLAGS_ON; apps/web/lib/campanhas-publicas.ts lê a flag em execução. Inscrição da The Loyal atrás de portalFormularios (DP-57), gravando o consentimento sem disparar e-mail; theLoyal (entrega) continua desligada.

### DP-133 (2026-12-08)

o proprietário autorizou, em 08/12/2026, as propostas de volume da fábrica ('Pode aplicar as propostas de volume'): (1) prazo de atualidade de 7 para 14 dias (LN_FACTORY_MAX_AGE_DAYS=14 no worker); (2) teto por hora das fontes secundárias produtivas de leitura direta (Panrotas, Mobile Time, StartSe, InfoMoney, Exame) de 6 para 12 requisições; Passageiro de Primeira e Mestre das Milhas mantêm 6/h, condição do parecer 64 (DP-103); (3) CADE para o fim da fila (prioridade 4, como governo), porque gerava quase só notícia institucional barrada na triagem. Registro NÃO assinado, como no DP-115.

**Efeito no código:** packages/editorial/src/sources/seed-blogs.ts (maxRequestsPerHour 12 nas 5 fontes); packages/editorial/src/sources/priority.ts (PRIORIDADE_POR_FONTE cade: 4); variável LN_FACTORY_MAX_AGE_DAYS=14 no worker de produção.

### DP-134 (2026-12-08)

o proprietário autorizou, em 08/12/2026 ('Sim, faça os dois'): (1) trocar o feed geral da InfoMoney pelo feed do tema Milhas (https://www.infomoney.com.br/tudo-sobre/milhas/feed/), com reaprovação da fonte; a Exame não tem feed por seção nem sitemap utilizável, segue no feed geral e o ruído dela é barrado pelo filtro de tema sem chamar modelo; (2) investigar os bloqueios por afirmação sem respaldo da Panrotas: a causa encontrada é o extrator, que só decodificava 6 entidades HTML; acentos em entidades nomeadas (Minist&eacute;rio, bilh&otilde;es) e entidades numéricas (&#039;) chegavam crus à evidência e à checagem. Corrigido com decodificação completa em uma passada. Registro NÃO assinado, como no DP-115.

**Efeito no código:** packages/editorial/src/collector/sanitize.ts (decodeEntity); packages/editorial/src/sources/seed-blogs.ts (InfoMoney: feed e listagem do tema Milhas, paywall none, editorias pontos e programas); apps/workers/src/fontes-aprovadas.ts (aprovação DP-134 com reRevisar).

### DP-135 (2026-12-08)

o proprietário (Founder) definiu, em 08/12/2026, a regra da frente de fechamento do projeto: 'essa frente nao toca no que ja foi feito ate entao, nao pode barrar nada que esta funcionando, apenas fechar o que ja temos e devolver a logica mas sem afetar todas as regras que estao valendo, tudo que esta funcional, tudo que esta funcionando deve permancer com suas regras e essas regras atuais sao as principais'. E autorizou a execução autônoma do plano, do início ao fim: 'aplique de forma 100% autonoma o projeto de melhoria, todas as fases, nao precisa pedir nenhuma autorizacao pra mim, execute do inicio ao fim'. Efeito: as regras em vigor na produção (DP-115 a DP-134) prevalecem sobre regras anteriores que as contrariem; o fechamento não cria bloqueio, limite ou portão novo sobre o que já funciona; todo componente novo entra desligado e só liga por decisão do proprietário; gates de governança são registro e prova, sem gancho em CI, deploy ou publicação. Registro NÃO assinado, como no DP-115.

**Efeito no código:** docs/fechamento/PLANO-FECHAMENTO-100.md (plano em fases); nenhum código de produto alterado por esta decisão.

