# Publicação e regras

## 1. Flags em produção depois da DP-115

As flags vêm de `packages/contracts/src/flags.ts` (commit `cee8cfe0`). Em produção, uma flag liga **só por commit** (`PRODUCTION_FLAGS_ON`), e `LN_FLAGS_ON` é proibida (`resolveFlags`). O `/api/health` mostra os nomes das flags ligadas.

| Flag | Produção | Decisão | Efeito real no código |
|---|---|---|---|
| `portalFormularios` | ligada | DP-57 | formulário de proposta |
| `publicacaoPortal` | ligada | DP-76 | o Studio publica (MFA, `materias:publish`, recibo) |
| `editorialCollector` | ligada | DP-115 | coleta contínua no worker (`editorial-collector.ts`) |
| `editorialPipeline` | ligada | DP-115 | lida pela Fábrica avulsa, que só roda em staging |
| `modelosHabilitados` | ligada | DP-115 | precisa também de `rules.production_enabled=true` na política, que hoje está **false** (`packages/modelops/fixtures/model.policy.proposto-DP02-v5.json`; o gate fica em `packages/modelops/src/gateway.ts:68`) |
| `publicacaoAutonoma` | ligada | DP-115 | libera `publishApproved(trigger:'worker')` (`packages/editorial/src/factory/publish.ts`), mas nenhum processo chama essa função |
| `instagram` | ligada | DP-115 | gera o pacote Instagram e mostra os textos no Studio; não publica (ver `mlabs-e-redes.md`) |
| `rotulagemIa` | ligada | DP-115 | rótulo da imagem no pacote social (`packages/editorial/src/pipeline/stages.ts:396`); o portal ainda não a usa (L-07) |
| `openbotDispatch` | desligada | DP-41, só staging | OpenBot sem tarefas em produção |
| `linkedinPublicacao`, `theLoyal`, `adServerVendas`, `intelligencePessoas`, `rituais`, `analytics`, `planosPagos`, `retargeting`, `portalMarketData`, `portalPodcast`, `leitorViaProvedor` | desligadas | — | — |

## 2. Fluxo da Fábrica autônoma (como está construído)

```
fontes habilitadas (Studio) ∩ allowlist do coletor (commit)
  → coleta contínua no worker (2 h) → caixa de pautas
  → Fábrica: triage → context → draft → factcheck → review → social_pack   (packages/editorial/src/factory/run.ts, pipeline/stages.ts)
  → status 'aprovado' com rascunho, evidências e checagem
  → publishApproved: gate refeito → POST /api/materias/{id}/recibos → POST /api/studio/editorial/articles/{id}/publication
  → articles 'publicado' + audit_log + outbox 'article.published' (uma transação)
  → fila 'entidades' → Intelligence
```

**O que impede o fluxo de rodar sozinho em produção hoje.** Cada item vira tarefa em `lacunas.md`.

1. A Fábrica só existe como comando avulso, e esse comando recusa produção (`apps/workers/src/editorial-factory-guard.ts`). O worker de produção só coleta (L-02).
2. `publishApproved` usa `createHttpPublishingPort`, que chama duas rotas que exigem **sessão humana com MFA** (L-02, L-04).
3. A política de modelos está com `production_enabled=false` (L-03).
4. O despacho ao OpenBot está desligado em produção (L-05).

## 3. Regras que precisam passar antes de publicar

`publishApproved` (`packages/editorial/src/factory/publish.ts`) e `registerPublication` (`apps/web/app/api/_lib/editorial/publication.ts`) aplicam estas regras:

| Regra | Onde | Falha |
|---|---|---|
| Não é conteúdo simulado (marcador `SIMULADO`) | `isSimulatedContent`, `packages/editorial/src/rules/rules.ts:46` | `simulated_content` |
| Regras determinísticas: assinatura, sem reportagem inventada, confiança da evidência, claims com número igual à fonte, corpo ancorado, originalidade (sequência de até 8 palavras e razão de 0,3), ancoragem, rótulo autoral, atribuição "Fontes:", imagem com base de direito ou ilustração revisada, campos publicáveis (resumo de até 300 caracteres, slug, classe pública, sem patrocínio), avisos e tom | `runDeterministicChecks`, `rules.ts:439` | `gate_failed` com os códigos |
| Checagem de fatos: todos os claims com veredito `pass`, por outra execução (a DP-77 retirou a exigência de outro provedor; o publish ainda compara `fc.provider !== draft.modelProvider`) | `publish.ts` | `gate_failed` |
| Recibo com o sha256 do rascunho aprovado, emitido para a versão atual, com identidade `portal` | `publication.ts` | `RECEIPT_*` (409) |
| A publicação aparece confirmada no registro com o mesmo hash | `publish.ts` | `not_confirmed` (a rodada para) |
| Ilustração conceitual: URL, texto alternativo sem citar IA, registro do prompt e **revisão humana dos limites** (`humanReview.limitsConfirmed`) | `checkImage`, `rules.ts:315` | `illustration_needs_human_review` (L-08) |

## 4. Rotulagem de IA

| Superfície | Estado |
|---|---|
| Imagem no pacote social | Com `rotulagemIa`, o rótulo vira "Ilustração conceitual gerada por IA" (`ILLUSTRATION_LABEL_AI`, `packages/contracts/src/editorial.ts:23`) |
| Imagem no portal | `apps/web/app/api/_lib/articles.ts:127,135` chama `imageLabel` **sem** `rotulagemIa`: aparece só "Ilustração conceitual" |
| Texto da matéria gerada por IA | Não há rótulo. `apps/web/e2e/portal/api.spec.ts:31` ainda exige que o portal não mostre "gerado por IA" |

A DP-115 diz que "o conteúdo gerado por IA é rotulado ao leitor". Hoje isso **não acontece no portal** (L-07).

## 5. Tetos diários e kill switches

A DP-115 cita `LN_FACTORY_MAX_DAILY`, `LN_SOCIAL_MAX_DAILY`, `LN_FACTORY_PAUSED` e `LN_SOCIAL_PAUSED`. **Nenhuma dessas variáveis existe no código** do commit base (busca em `apps/` e `packages/`). O único limite por execução é `--max N` / `FactoryOptions.maxArticles` (`packages/editorial/src/factory/run.ts:39`). Isso é a lacuna L-01.

Formas de parar que **existem hoje**:

| Como parar | Efeito | Quem pode |
|---|---|---|
| Kill switch global: `POST /api/studio/orcamento/kill-switch` `{escopo:'global', acionar:true, motivo}` | grava em `budget_kill_switch`; o gateway de modelos recusa chamadas (`kill_switch`) e as rotas do OpenBot respondem 423 `KILL_SWITCH` | admin (`orcamento:update`) com MFA |
| Kill switch de uma rota: `escopo:'route:openbot'` (ou outra rota do gateway) | para só aquela rota | idem |
| `node dist/budget-cli.js kill on "<motivo>" --actor <id> [--route <nome>]` | mesmo efeito, sem a web | quem tem as credenciais do banco |
| Desabilitar fonte: `POST /api/studio/editorial/sources/:id/enabled` `{enabled:false}` | a coleta para de ler a fonte já na próxima | admin, editor-chefe ou revisor |
| Parar a app de workers na Vertra (`stop_app`) | para coleta, entidades, retenções e batimento | quem tem a chave Vertra |
| Desligar a flag por commit e fazer deploy | permanente | Claude Code, com decisão registrada |

## 6. Allowlist de fontes (processo)

1. **Trava do código:** `packages/editorial/src/collector/allowlist.ts` lista o que a coleta contínua pode ler. Hoje vale a decisão DP-103, com 5 fontes e no máximo 6 requisições por hora cada: `abemf`, `camara-noticias`, `procon-sp`, `passageiro-de-primeira` e `mestre-das-milhas`; `appliesTo: ['coleta_continua']`. Mudar a lista exige commit revisado que cite uma decisão existente em `governance/decisions.yaml`.
2. **Revisão no Studio:** `POST /api/studio/editorial/sources/:id/review` (papéis `admin`, `editor_chefe`, `revisor`). O revisor precisa ser diferente do pesquisador. Para aprovar, a URL tem de estar verificada, o `robots.txt` conferido e não pode haver paywall. Fonte "via provedor" precisa citar DP-31 ou DP-32 (`packages/editorial/src/api/source-handlers.ts:88`).
3. **Habilitação:** `POST .../sources/:id/enabled` (habilitar: `admin` ou `editor_chefe`; desabilitar: esses dois mais `revisor`).
4. A coleta só lê uma fonte que esteja ao mesmo tempo no cadastro, habilitada e na allowlist.

## 7. Correção, despublicação e retirada

| Situação | Como fazer | Permissão |
|---|---|---|
| Despublicar matéria | Studio: `/studio/publicacoes/{id}`; ou `POST /api/materias/{id}/transicao` `{para:'despublicado', nota, versaoEsperada}` (transições em `packages/contracts/src/workflow-editorial.ts`: `publicado → despublicado\|corrigido`) | `materias:publish` (admin, editor-chefe), MFA |
| Corrigir matéria da Fábrica | abrir o caso em `POST /api/studio/editorial/corrections` → `triage` → nova checagem e recibo → `POST .../articles/{id}/publication` com `correcao` → `publish-notice` → `reconcile-social` → `entities-rebuilt` → `close` | `materias:transition` e `materias:publish` |
| Corrigir matéria do CMS | `PATCH /api/materias/{id}` com `casoCorrecaoId`; descartar a revisão com `DELETE /api/materias/{id}/correcao` | `materias:update` e `materias:transition` |
| Direito de resposta (público) | `POST /api/editorial/right-of-reply` | público, com limite |
| Retirar item coletado (ainda sem matéria) | Studio: `/studio/fontes/retirada` (`POST /api/studio/editorial/collected/withdraw`, simulação e retirada com motivo, auditada); ou `editorial-withdraw` (seção 4 de `rotinas-e-workflows.md`) | Studio: admin ou editor-chefe com MFA; comando: operador com acesso ao banco |
| Pedido do titular (pessoas no Intelligence) | `POST /api/publico/correcoes` → fila em `/api/studio/correcoes/*` | `titular` (editor-chefe, admin) |
