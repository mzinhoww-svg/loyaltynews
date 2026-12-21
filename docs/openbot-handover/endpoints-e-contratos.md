# Endpoints e contratos

As fontes são `packages/openbot/docs/PROTOCOL.md`, `packages/openbot/src/{handlers,routes,signing,types,costs,health}.ts`, `apps/web/app/api/_lib/openbot.ts` e `apps/web/app/api/_lib/http.ts`.

## 1. Rotas do agente OpenBot (máquina a máquina)

O modelo é pull, com conexão só de saída: o OpenBot chama o LN, e o LN nunca abre conexão para o OpenBot. A fila leva só IDs. O conteúdo entra e sai por `io/input` e `io/result`. As rotas são declaradas como `route('public', ...)`, ou seja, sem sessão: a autenticação é a assinatura HMAC (`apps/web/app/api/openbot/*/route.ts`).

| Rota | Corpo (JSON) | Resposta 200 | Arquivo |
|---|---|---|---|
| `POST /api/openbot/pull` | `{workerId, limit?(1–10), kinds?[], account?('claude'\|'codex'\|'opencode'\|'antigravity')}` | `{tasks:[LeasedTask], leaseMs, serverTime}` | `apps/web/app/api/openbot/pull/route.ts` |
| `POST /api/openbot/heartbeat` | `{taskId, leaseId}` | `{leaseExpiresAt}` | `.../heartbeat/route.ts` |
| `POST /api/openbot/io/input` | `{taskId, leaseId}` | `{data:{refId, input, taskClass, promptVersion, meta?:{reviewedDraftTaskId?, articleId?}}}` | `.../io/input/route.ts` |
| `POST /api/openbot/io/result` | `{taskId, leaseId, result}` (até 256 KB) | `{data:{resultRef}}`, onde `resultRef = res-<taskId>-a<tentativa>` | `.../io/result/route.ts` |
| `POST /api/openbot/callback` | `{callbackId, taskId, leaseId, outcome:'completed'\|'failed', resultRef?, error?, retryable?, retryAfterSeconds?, usage?, trace?}` | `{duplicate, task?, costRecorded, overrun, budget, pauseModelCalls, nextAccount?}` | `.../callback/route.ts` |

O `LeasedTask` traz `id, kind, profileId, refId, dataClass, maxCostMicro, attempt, leaseId, leaseExpiresAt, account` (`packages/openbot/src/types.ts`).

O `usage` (`UsageReport`) traz `lane('api'|'subscription'|'opencode'|'antigravity'), account, executionId, taskId, leaseId, model, generationIds?, promptTokens?, completionTokens?, cacheReadTokens?, cacheWriteTokens?, costMicro` (inteiro, em micro-USD). Nas faixas gratuitas o custo tem de ser exatamente 0. Custo ausente ou desconhecido é recusado com 422.

O `trace` traz `stage, account, startedAt, endedAt, packetChars?, limit?{message, at, resumeAt?}, reviewedDraftTaskId?, articleId?, promptVersion?, sourceId?, outputValid?, toolOutsideContract?, notes?` (`handlers.ts:271`).

Ciclo da tarefa: `pending → leased → completed`. A tarefa vai a `failed` se o erro não for retentável, volta a `pending` se for, e vira `dead` quando esgota as tentativas. Um lease expirado volta a ser puxável. Um `callbackId` repetido devolve 200 com `duplicate` e não tem efeito.

### Assinatura

| Item | Valor |
|---|---|
| Cabeçalhos | `x-ln-timestamp` (em ms) e `x-ln-signature: v1=<hex>` |
| Cálculo | `HMAC_SHA256(segredo, "<timestamp>.<corpo cru>")` (`packages/openbot/src/signing.ts`) |
| Janela | ±5 min (`DEFAULT_TOLERANCE_MS`) |
| Segredos aceitos | `OPENBOT_HMAC_SECRET` (o atual) e `OPENBOT_HMAC_SECRET_PREVIOUS` (o anterior, para rotação). Sem nenhum deles, tudo responde 401 (`apps/web/app/api/_lib/openbot.ts`) |
| Limite de corpo | 64 KB nas rotas de controle; em `io/result`, 256 KB mais o envelope |
| Lease por execução | `LN_OPENBOT_LEASE_MS` (padrão de 120 s, `DEFAULT_LEASE_MS`) |

No `pull` com o despacho desligado, a assinatura é conferida antes: sem o segredo a resposta é 401; com assinatura válida, 423 `DISPATCH_OFF`.

### Cliente pronto do agente

`packages/openbot/bin/ln-openbot-agent.mjs` tem os comandos `pull`, `heartbeat`, `input`, `result`, `done`, `limit`, `fail` e `smoke`. Ele usa as variáveis `LN_API_BASE`, `LN_HMAC_SECRET_FILE` (preferido) ou `LN_HMAC_SECRET`, `LN_AGENT_ACCOUNT`, `LN_WORKER_ID` e `LN_AGENT_STATE_DIR`. O cliente aceita só as contas `claude`, `codex` e `opencode`, e o `smoke` recusa produção.

### Códigos de erro (envelope `ApiError` de `@ln/contracts`)

| HTTP | Código | Quando | O que o agente faz |
|---|---|---|---|
| 401 | `UNAUTHORIZED` | Assinatura ausente ou inválida, timestamp fora da janela, sem segredo | Corrigir o relógio ou o segredo; não repetir em laço |
| 400 | `VALIDATION_ERROR` | Corpo não é JSON ou não segue o esquema | Corrigir o payload |
| 404/409 | `LEASE_ERROR` | `tarefa_inexistente`, `lease_invalida`, `lease_expirada` | Abandonar a tarefa |
| 409 | `RESULT_CONFLICT` | Mesma tentativa com outro resultado (a primeira gravação vence) | Não sobrescrever |
| 413 | `PAYLOAD_TOO_LARGE` | Corpo acima do teto | Reduzir |
| 422 | `USAGE_INVALID`, `USAGE_MISMATCH` | Custo, conta ou ids inconsistentes | Corrigir o `usage`; o `callbackId` não é consumido |
| 422 | `RESULT_REF_MISMATCH` | `resultRef` diferente do derivado | Usar o valor devolvido por `io/result` |
| 422 | `TRACE_REQUIRED`, `TRACE_MISMATCH`, `ACCOUNT_OUT_OF_ROUTE` | Trilha do piloto ausente ou divergente; conta fora da rota | Corrigir a conta e a trilha |
| 423 | `DISPATCH_OFF`, `KILL_SWITCH`, `PILOT_STOPPED` | Despacho desligado, parada global ou da rota `openbot`, piloto parado | Parar o ciclo, sem repetir em laço. O `callback` continua aceito durante a parada |
| 503 | (indisponibilidade) | Banco ou Redis fora | Tentar de novo com espera |

Os códigos de despacho interno (Fábrica, não o agente) são `KIND_FORBIDDEN`, `KIND_UNKNOWN`, `DATA_CLASS_BLOCKED`, `COST_CAP_EXCEEDS_BUDGET` e `ROUTE_INVALID` (422), `BUDGET_EXHAUSTED` e `DISPATCH_OFF` (409), e `FORBIDDEN` (403, quando falta `openbot:dispatch`).

### Regras que o adaptador impõe

- **Tipos despacháveis:** `editorial_draft, editorial_review, fact_check, classification, daily, entity_resolution, monthly_board, complex_analysis, concept_image, ritual, social_copy`.
- **Tipos nunca despachados:** `social_publish, publish, create_post, creative_composition, source_ingestion`.
- **Classes de dado aceitas:** só `public` e `internal`.
- **Rotas de conta padrão** (`DEFAULT_ROUTES`): classificação `opencode → claude → antigravity`; checagem e revisão `codex → antigravity`; redação, entidades e texto social só `claude`. A redação nunca troca de via. No piloto, a DP-41 deixa valer só `claude`, `codex` e `opencode`, com `opencode` como via designada.
- **Saúde:** sem pull por mais de 3 min, o estado vira `atrasado`. Os workers de reserva assumem a fila e a publicação pausa (`packages/openbot/src/health.ts`).
- **Teto:** `MONTHLY_CAP_MICRO = 150_000_000` (US$ 150 desde 11/12/2026, PR #196). Acima dele, o callback devolve `pauseModelCalls: true` (`packages/openbot/src/costs.ts`).

## 2. Rotas públicas de leitura (sem sessão) úteis ao OpenBot

| Rota | Uso | Arquivo |
|---|---|---|
| `GET /api/health` | Processo vivo: `status`, `version`, `env`, `buildCommit`, `flags` (só os nomes ligados). Responde 503 se as flags forem inválidas | `apps/web/app/api/health/route.ts`, `apps/web/lib/health.ts` |
| `GET /api/ready` | Banco, Redis, TLS e migrações. 200 `ok`, 503 `indisponivel` | `apps/web/app/api/ready/route.ts`, `_lib/ready.ts` |
| `GET /api/status/workers` | `{estado, motivo, ultimoBatimentoEm, falhasDefinitivas}`: 200 `ok`, 424 `alerta`, 503 `parado` ou `indisponivel` | `apps/web/app/api/status/workers/route.ts` |
| `GET /api/status/fabrica` | `{estado, motivos, ultimaRodadaEm, ultimaRodadaOkEm, rodadasSeguidasTodasBloqueadas, orcamento:{usadoPct, situacao}}`: 200 `ok` ou `pausada`; 424 `alerta`, `atrasada`, `nunca` ou `indisponivel` (estado no corpo) (limiares em `operacao-e-recuperacao.md` §1) | `apps/web/app/api/status/fabrica/route.ts` |
| `GET /api/status/coleta` | `{estado, ultimaRodadaBoaEm}`: 200 `ok`, 503 `atrasada`, `nunca` ou `indisponivel`. Só vale para a coleta contínua avulsa; em produção a coleta é da Fábrica, então use `/api/status/fabrica` | `apps/web/app/api/status/coleta/route.ts` |
| `GET /api/publico/materias`, `/api/publico/materias/{slug}` | Matérias publicadas | `apps/web/app/api/publico/materias/*` |
| `GET /api/publico/intelligence/{empresas,moves,pessoas}` | Intelligence público (pessoas e moves desligados em produção) | `apps/web/app/api/publico/intelligence/*` |
| `GET /api/publico/site/sitemap` | Sitemap | `apps/web/app/api/publico/site/sitemap/route.ts` |

## 3. Rotas do Studio (sessão humana)

Todas passam por `execute()` em `apps/web/app/api/_lib/http.ts`. Cada uma exige escrita do próprio site (`exigirEscritaDoProprioSite`), sessão Better Auth **com MFA** (`authorize` em `packages/auth/src/guard.ts`, que responde `NO_SESSION`, `NO_MFA` ou `FORBIDDEN`) e permissão do RBAC (`packages/auth/src/rbac.ts`). **Não existe identidade de serviço nem token de máquina para elas.** Hoje o OpenBot não consegue chamá-las (ver `lacunas.md`, L-04b).

A única identidade de máquina é a do **worker da Fábrica**: `POST /api/servico/fabrica/materias/:id/recibos` e `.../publicacao`, com `Authorization: Bearer <token>` conferido contra `LN_FABRICA_SERVICE_TOKEN_SHA256` (sem a variável, 404), papel `servico_fabrica`, só para matéria da Fábrica, nunca correção (`apps/web/app/api/_lib/editorial/servico-fabrica.ts`). O OpenBot não usa nem deve receber esse token.

| Grupo | Rotas principais | Permissão de borda | Arquivo |
|---|---|---|---|
| Editorial (CMS da Fábrica) | `GET /api/studio/editorial/queue`; `GET/POST .../articles/:id/review`; `GET .../articles/:id/{draft,factcheck}`; `POST .../articles/:id/recheck`; `POST .../articles/:id/publication` `{receiptId, url, correcao?}`; `GET/POST .../corrections[/:id/{verify-requester,preserve-evidence,triage,ack-legal,publish-notice,reconcile-social,entities-rebuilt,close}]`; `GET .../sources`, `POST .../sources/:id/{review,enabled}`; `GET/POST .../pautas`; `.../piloto/*` | `materias:read`, `materias:transition` ou `materias:publish` | `apps/web/app/api/_lib/editorial/index.ts` |
| Matérias (CMS) | `GET/POST /api/materias`; `GET/PATCH/DELETE /api/materias/{id}`; `POST .../transicao` `{para, nota?, versaoEsperada}`; `POST .../recibos`; `GET/DELETE .../correcao`; `.../fontes` | `materias:*` | `apps/web/app/api/materias/**` |
| Fontes | `GET/POST /api/fontes`, `POST /api/studio/editorial/fontes/rapida` | `fontes:read`, `fontes:create` | `apps/web/app/api/fontes/*` |
| Social | `GET /api/studio/social/{summary,queue,packages/:id,receipts,audit}`; `POST .../packages`; `POST .../packages/:id/publish-simulated` | `social:read`, `social:create`, `social:publish` | `apps/web/app/api/_lib/social/index.ts` |
| Creative | `GET/POST /api/studio/creative/cards`, `.../cards/:id[/png\|/transicao]`, `.../preview`, `.../templates` | `social:read`, `social:create` | `apps/web/app/api/studio/creative/**` |
| Intelligence | `GET /api/studio/intelligence/{companies,executives,moves,roles,watchlists,alerts,graph/*}`; `POST .../roles/:id/{confirm,discard}`, `.../moves/:id/review`, `.../watchlists*`, `.../subject-requests*` | `entidades:*` e titular | `apps/web/app/api/_lib/intelligence/index.ts` |
| Comercial | `/api/commercial/studio/{dashboard,inventory,leads,accounts,opportunities,reservations,takeovers,campaigns,creatives,metrics}` e subrotas | `campanhas:read` na borda; o handler exige `campanhas:update` e `inventario:update` | `packages/commercial/src/api/index.ts`, `apps/web/app/api/_lib/commercial/index.ts` |
| Orçamento e modelos | `GET /api/studio/orcamento` (gasto agregado do teto único: `tetoUnico`, `composicaoUsd { modelops, openbotRelatado, openbotEmCurso }`); `POST /api/studio/orcamento/kill-switch` `{escopo:'global'\|'route:<nome>', acionar, motivo}`; `GET /api/studio/modelops` | `orcamento:read`, `orcamento:update` | `apps/web/app/api/studio/orcamento/*`, `.../modelops/route.ts` |
| Agentes e piloto | `GET /api/studio/agentes`; `GET /api/studio/openbot/piloto/linhas`; `POST /api/studio/openbot/pilot/resume`; `POST .../pilot/rows/:taskId/:attempt/{resolve,config-invalid}` | `orcamento:read`; retomar exige admin | `apps/web/app/api/studio/agentes`, `.../openbot/**` |
| Pedidos do titular | `GET/POST /api/studio/correcoes/*` | `titular` | `apps/web/app/api/studio/correcoes/[[...path]]/route.ts` |

Formato de erro comum: `{error:{code, message, details?}}`. Exemplos da rota de publicação (`apps/web/app/api/_lib/editorial/publication.ts`): `FEATURE_DISABLED` 403, `UNAUTHENTICATED` 401, `RECEIPT_NOT_FOUND`, `RECEIPT_STALE`, `RECEIPT_CONTENT_MISMATCH`, `NOT_FACTORY_ARTICLE` e `GATE_FAILED`/`SIMULATED_CONTENT` (409).
