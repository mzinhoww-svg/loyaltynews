# Rotas `/api/publico/*` — o que cada uma expõe

Levantamento em 26/11/2026 sobre `30debbc3`, reconferido em 28/11/2026 na junção sobre a main `41318dd3` (branch `ft/data-prov-main`); a regra "nenhuma rota leva `sourceId` nem hash de evidência" é verificada rota a rota em `apps/web/app/api/publico/sem-dados-internos.test.ts`. O `ETag` de `/midia/:id` é o hash do arquivo de imagem, não de evidência. Fonte: handlers em `apps/web/app/api/publico/**/route.ts` e libs em `apps/web/app/api/_lib/`. Classes conforme `packages/db/classificacao-dados.json` (publico / interno / restrito).

São **17 arquivos de rota**: 15 `GET` de leitura e 2 `POST` de formulário (agenda e correções). Nenhuma rota devolve `criado_por`, `estado`, `nota`, IP, token ou dado de contato.

| Rota | Expõe | Classe | Veredito |
|---|---|---|---|
| `GET /api/publico/site` | `home` (versão + blocos resolvidos), `menus.principal/rodape`, `seo` (título, descrição, OG, indexação, JSON-LD), `linksInternos` | publico | ok — só documento `publicado`; `estado`, `nota`, `criado_por` não saem |
| `GET /api/publico/site/redirects` | `origem`, `destino`, `codigo`, só `ativo` | publico | ok |
| `GET /api/publico/site/sitemap` | `indexacao`, `urls[].loc`, `urls[].lastmod` | publico | ok — sem SEO `indexar`, devolve lista vazia |
| `GET /api/publico/editorias` | `slug`, `nome` | publico | ok |
| `GET /api/publico/materias` | cartão: `slug`, `titulo`, `subtitulo`, `resumo`, `tipoConteudo`, `tempoLeituraMin`, `editoria`, `assinatura`, `patrocinado`, `rotuloPublieditorial`, `publicadoEm`, `corrigida`, `imagem`, `fontes[] {nome,url,capturadoEm}`, `dataPublicacao`, `dataValidacao` | publico | ok - só `publicado`/`corrigido`, `classe_de_dado = public` e com fonte nomeada (fail-closed) |
| `GET /api/publico/materias/:slug` | detalhe acima + `corpo` + `fontes[] {nome,url,capturadoEm}` + `erratas[] {nota,em}` | publico | ok - F1 fechado: `sourceId` e `sha256` não saem mais; sem fonte nomeada = 404 |
| `GET /api/publico/midia/:id` | bytes da imagem | publico | ok - só mídia citada por matéria publicada; direitos/licença não saem |
| `GET /api/publico/agenda` | evento aprovado: `id`, `titulo`, `inicio`, `fim`, `local`, `url`, `editorias`, `patrocinado`, `fonteUrl`, `fontes[] {nome,url,capturadoEm}`, `dataPublicacao`, `dataValidacao` | publico | ok - `moderacao`, `motivoRejeicao`, `moderadoPor`, `origem`, `chaveDedupe` ficam fora; sem fonte válida fica fora |
| `GET /api/publico/agenda/:id` | mesmo `publicView` | publico | ok - pendente/rejeitado/sem fonte dão 404 igual a inexistente |
| `POST /api/publico/agenda/sugestoes` | recebe evento; responde `{status:'recebido'}` | — | ok — não ecoa contato nem cria leitura |
| `POST /api/publico/correcoes` | recebe pedido do titular; responde `protocolo`, `prazoDias`, `prazoEm` | — | ok — sem `nome`, `contato`, `texto` na resposta |
| `GET /api/publico/intelligence/empresas` | `id`, `nome`, `nomeLegal`, `tipo`, `relacoes` (contagem), `validadoEm`, `mock` | publico | ok; `validadoEm` é, na prática, a data de coleta (`retrieved_at`) — nome enganoso, não é vazamento |
| `GET /api/publico/intelligence/empresas/:id` | `id`, `nome`, `nomeLegal`, `tipo`, `fonte`, `relacoes[]` (tipo, sentido, empresa, vigência, fonte, validação), `pessoas` | publico; `pessoas` = **restrito** | F2 — `pessoas` só com a flag `intelligencePessoas`; desligada vem `disponivel:false, itens:[]` |
| `GET /api/publico/intelligence/pessoas` | nome + cargos (título, empresa, vigência, `fonte`, validação) + `fontes[] {nome,url,capturadoEm}` | **restrito** (dado pessoal profissional) | F2 — flag desligada = 200 vazio e `disponivel:false`; detalhe 404 |
| `GET /api/publico/intelligence/pessoas/:id` | perfil: nome, perfil público, `fonte`, `fontes[]`, cargos atuais/histórico, Moves | **restrito** | F2 — mesma flag; pessoa suprimida (DP-38) = 404 |
| `GET /api/publico/intelligence/moves` | tipo, base, pessoa, datas, `fontes[]` do Move, leituras antes/depois | **restrito** | F2 — mesma flag; só Move confirmado com leituras declaradas |
| `GET /api/publico/intelligence/moves/:id` | mesmo item do feed | **restrito** | F2 — idem; id inválido 400 |

## Achados

**F1 - fechado (26/11).** `GET /api/publico/materias/:slug` não devolve mais `fontes[].sourceId` (id interno) nem `fontes[].sha256` (hash de captura); saem só `nome`, `url` e `capturadoEm`. A projeção `fontesPublicas` remove qualquer campo extra e o teste `fontes-publicas.test.ts` falha se a resposta tiver outra chave, com controle negativo.

**F2 — dado restrito exposto de forma autorizada, não vazamento.** Pessoas e Moves são **restrito** (dado pessoal profissional) e só saem com a flag `intelligencePessoas` ligada (padrão: desligada, `LN_FLAGS_ON` vazio), com fonte e data de validação por registro, supressão do titular respeitada e nenhum vínculo inferido. Enquanto a flag estiver desligada — como está hoje — as cinco rotas de pessoas/Moves devolvem lista vazia e detalhe 404. Se a flag for ligada sem base legal registrada, passa a ser exposição indevida: a condição está no contrato do Intelligence e nos testes.

**Views:** `intelligence.graph_edge` (interno) e `intelligence.org_chart_view` (restrito) agora também estão em `packages/db/classificacao-dados.json` e cobertas pelo teste de classificação, que conta tabelas, views e campos.

**Sem outros vazamentos de restrito:** as 15 rotas de leitura não devolvem `password`, `token`, `email`, `whatsapp`, IP, `actor_id` nem campos de moderação/auditoria.
