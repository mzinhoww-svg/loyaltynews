# Operação e recuperação

## 1. Monitoramento

| Sinal | Como ler | Saudável | Alerta |
|---|---|---|---|
| Processo web | `GET /api/health` | 200 com `status:"ok"`, `version`/`buildCommit` igual ao commit implantado, `flags` igual a `PRODUCTION_FLAGS_ON` | 503 (`flags_invalidas` ou problema de identidade do build) |
| Dependências | `GET /api/ready` | 200 com `db:ok`, `redis:ok`, `migracoes:ok` | 503 `indisponivel` (`migracoes_pendentes` ou `divergentes`) |
| Workers | `GET /api/status/workers` | 200 `ok` | 424 `alerta` (falha definitiva em fila), 503 `parado` ou `indisponivel` |
| **Fábrica autônoma** | `GET /api/status/fabrica` (pública, sem segredo nem texto de matéria; guardada 60 s) | 200 `ok`; 200 `pausada` (pausa do operador, `LN_FACTORY_PAUSED=1`) | 424 `alerta`, `atrasada`, `nunca` ou `indisponivel` (o estado vem no corpo; até 21/12/2026 os três últimos davam 503) (tabela abaixo) |
| Coleta contínua | `GET /api/status/coleta` | só vale com a Fábrica desligada | com a Fábrica ligada (produção), a coleta é dela e esta rota mostra `nunca` ou `atrasada`: **não alertar por ela**, use `/api/status/fabrica` |
| Sonda contínua | `node infra/scripts/healthcheck.mjs --url <base> --ready [--expect-commit <sha>] [--denied /studio] [--no-mock /]` | sai com 0 | sai com 1 |
| Smoke de produção (só leitura) | `node infra/scripts/smoke-producao.mjs --url <base> --expect-commit <sha40>` | sai com 0 | 1 = falha, 2 = uso errado |
| Relatório de implantação | `node infra/scripts/deployment-report.mjs [--url <base>]... [--json]` (padrão: `https://www.loyaltynews.com.br` e `https://loyaltynews-stg.vertraweb.app`; também aceita `DEPLOY_REPORT_URLS`) | tabela de health, ready, `buildCommit` e quantidade de `/noticia/` no sitemap, commits recentes e inventário de módulos e testes | itens "indisponível (motivo)" |
| Frescor do backup | `node infra/scripts/backup-freshness.mjs --env production [--verify-object]` | sai com 0 | sai com 1 (backup com mais de 375 min, ausente ou adulterado) |
| Recursos | Vertra `get_app_status`, `get_metrics` (histórico de até 24 h) | RAM abaixo de 85% | OOM; uptime zerado sem deploy |

### Resposta de `GET /api/status/fabrica`

```
{ "estado": "ok|pausada|alerta|atrasada|nunca|indisponivel",
  "motivos": ["<código>", ...],
  "ultimaRodadaEm": "<ISO>|null", "ultimaRodadaOkEm": "<ISO>|null",
  "rodadasSeguidasTodasBloqueadas": <n>,
  "orcamento": { "usadoPct": <0-100+>, "situacao": "ok|alerta|esgotado" } | null }
```

| Estado | HTTP | Quando | Limiar |
|---|---|---|---|
| `ok` | 200 | última rodada boa recente e nenhum motivo grave | — |
| `pausada` | 200 | o registro mais novo é uma pausa (`LN_FACTORY_PAUSED=1`) | — |
| `alerta` | 424 | `tudo_bloqueado`: rodadas seguidas com matérias e nenhuma aprovada; `orcamento_alerta`: teto único em 80% ou mais; `orcamento_esgotado`: 100%; `rodada_interrompida`, `sem_modelo`, `falha`, `portal_desligado`, `nao_configurada`: a última rodada parou ou não rodou por isso | 3 rodadas seguidas; 80% e 100% do teto de US$ 150 |
| `atrasada` | 503 | sem rodada boa há mais de 5 h (`FACTORY_STALE_AFTER_MS`; o intervalo normal é 2 h) | 5 h |
| `nunca` | 503 | não há nenhuma rodada registrada | — |
| `indisponivel` | 503 | banco fora ou leitura falhou (o corpo não diz por quê) | — |

Constantes em `apps/workers/src/factory-health.ts` (`FACTORY_STALE_AFTER_MS`, `BLOCKED_STREAK_ALERT`, `BUDGET_ALERT_FRACTION`); a rota está em `apps/web/app/api/_lib/status-fabrica.ts`. O worker aplica a mesma regra depois de cada rodada e grava `[workers] ALERTA fábrica: estado=… motivos=…` no log.

### Sondas que o OpenBot deve agendar (L-11)

Base de produção: `https://www.loyaltynews.com.br`. Nenhuma sonda exige segredo; nenhuma escreve.

| Sonda | Cadência | Alertar quando | Severidade |
|---|---|---|---|
| `node infra/scripts/healthcheck.mjs --url <base> --ready --retries 2 --denied /studio --no-mock /` | 5 min | sai com 1 depois das 2 novas tentativas | alta |
| `GET /api/status/workers` | 5 min | 424 ou 503 em duas leituras seguidas | alta |
| `GET /api/status/fabrica` | 15 min | 424 com estado `atrasada`, `nunca` ou `indisponivel` em duas leituras seguidas; 424 `alerta` com `tudo_bloqueado`, `orcamento_esgotado`, `sem_modelo` ou `rodada_interrompida` na primeira leitura; 424 só com `orcamento_alerta` vira aviso diário | alta (503 e 424), aviso (`orcamento_alerta`) |
| `GET /api/status/fabrica` com `pausada` por mais de 24 h | 1 vez por dia | lembrar o operador de que a Fábrica está parada | aviso |
| `node infra/scripts/backup-freshness.mjs --env production --verify-object` | 15 min, depois que o backup externo existir (L-12) | sai com 1 (idade acima de 375 min = RPO de 6 h + 15 min) | alta |
| `node infra/scripts/healthcheck.mjs --url <base> --expect-commit <sha>` | depois de cada deploy | sai com 1 | alta |
| Vertra `get_app_status` e `get_metrics` de `ln-prod-web` e `ln-prod-workers` | 1 h | RAM acima de 85%, OOM, uptime zerado sem deploy | média |

Cada alerta leva só o nome da sonda, o estado e os códigos de motivo; nunca o corpo de uma matéria nem uma variável de ambiente.

**Canal de alerta (definido em 06/12/2026):** issue do GitHub. O workflow `.github/workflows/monitor-producao.yml` roda a cada 15 min, consulta `/api/health` e `/api/status/fabrica` e, em falha, abre UMA issue "Alerta de produção" (o GitHub avisa o dono por e-mail e pelo app); comenta só quando o estado muda e fecha a issue quando tudo volta a ok. Sem segredo, sem fornecedor e sem custo (repositório público). O OpenBot pode ler essa issue como fila de incidentes e usar as mesmas sondas nas rotinas acima. O GitHub desliga workflows agendados de repositório público depois de 60 dias sem atividade: um commit ou um disparo manual (`workflow_dispatch`) reativa.

## 2. Logs

- A Vertra guarda só a execução atual (zerada em cada deploy ou reinício) e os 20 últimos logs de build ou falha, **sem exportação** (`infra/docs/observabilidade.md`, `respostas-suporte-vertra.md`). Ferramentas: `get_logs`, `get_release_log`, `get_image_build_log`.
- Linhas úteis do worker: `[workers] fábrica autônoma`, `[workers] ALERTA fábrica:`, `[workers] social linkedin:`, `[workers] reconciliador`, `[workers] filas:`, `[workers] subida recusada`.
- Não há envio para destino externo (decisão de 06/12/2026: nenhum serviço novo). Em vez disso, o worker grava no banco as linhas **operacionais** (alerta, falha, erro, configuração inválida, saída fatal), saneadas e cortadas em 500 caracteres, com teto de 200 por dia: `editorial_audit`, ação `ops.log` (`apps/workers/src/ops-log.ts`). Elas sobrevivem a deploys e reinícios.
- Demais trilhas no banco: `audit_log`, `editorial_audit` (ações `factory.autopilot.run`, `factory.autopilot.skip`, `factory.autopilot.article`, `factory.autopilot.premodel` (barrado sem modelo, fora da contagem de tentativas), `factory.autopilot.publish_slot`) e `article_transitions`.

## 3. Custos e teto único (L-13)

| Item | Valor ou fonte |
|---|---|
| Teto mensal | **US$ 150, único** (desde 11/12/2026, PR #196; `hard_monthly_budget_usd` só aceita 50 ou 150) para os dois ledgers: modelops (`budget_ledger`) + OpenBot (`openbot_cost_entries` relatado + `max_cost_micro` das tarefas `pending`/`leased`). 80% é o teto suave. Política: `packages/modelops/fixtures/model.policy.producao-fabrica-v1.json` (`rules.hard_monthly_budget_usd`) |
| Verbas | anthropic 126 (Haiku, Sonnet e o Opus da checagem e revisão; até 15 de escalonamento), openai 0, images 0, deepseek 0, reserva de auditoria e errata 24 (exclusiva de WF08, WF18 e despublicação) |
| Degraus (sobre o agregado) | 35: para premium e experimentos; 40: alerta e para enriquecimento e reuniões; 42: só auditoria e errata; 50: parada até virar o mês |
| Ledger canônico | tabelas `budget_reservations`, `budget_ledger`, `budget_refill_fees` e `budget_kill_switch`, escritas só por `PostgresLedgerStore` (`packages/modelops/src/budget-pg.ts`), que soma o gasto do OpenBot do mês em cada reserva |
| Ledger do OpenBot | `openbot_cost_entries` (`PgCostLedger`). Cada conferência de teto do OpenBot soma o gasto do modelops (`externalSpendForOpenbot`, `apps/workers/src/openbot-pg.ts`); acima do teto, o callback devolve `pauseModelCalls`; se a leitura falhar, o despacho responde 503 `BUDGET_UNAVAILABLE` |
| Leitura | `GET /api/studio/orcamento` (`gastoUsd` agregado, `tetoUnico: true`, `composicaoUsd { modelops, openbotRelatado, openbotEmCurso }`, por provedor, degraus, parada), `GET /api/studio/modelops`, `GET /api/status/fabrica` (só a porcentagem), `node dist/budget-cli.js status` |
| Conciliação | `node dist/budget-cli.js reconcile <AAAA-MM> [--tolerance <pct>]` contra o `/generation` do OpenRouter (só relevante se o OpenRouter voltar a ser usado; pela DP-116 o texto vai direto à Anthropic) |

Limite conhecido: se o OpenBot gastar acima do `maxCost` da própria tarefa, o excesso é registrado e entra no agregado, mas não pode ser impedido antes.

## 4. Backup e restauração (`infra/docs/backup-restore.md`)

| Camada | Estado |
|---|---|
| Vertra, diário (só banco) | ativo no plano Pro: o mais recente fica 30 dias, os anteriores 7 dias. Não há evidência de PITR. Snapshot manual: no máximo 1 a cada 3 min por recurso |
| Externo a cada 6 h (`infra/scripts/backup-pg.mjs`, cifrado com GPG) | script pronto e testado para a Postgres da Vertra (TLS `verify-full` com `DB_SSL_*`, pg_dump ≥ versão do servidor); `infra/github-workflows/backup.yml` **inativo**; nenhum destino contratado (decisão e custo do Founder) |
| Restauração | dois caminhos documentados passo a passo em `infra/docs/backup-restore.md`: `restore_snapshot` da Vertra com `target_id` num banco descartável + `restore-check.mjs --already-restored`, e pg_dump → `restore-check.mjs --scratch`. **Ensaio ainda não executado**; RPO de 6 h e RTO de 4 h por comprovar |
| Redis | fora do backup (o reconciliador o reconstrói) |
| Blob | **sem backup** na Vertra |

As variáveis do backup estão em `infra/vertra/env-contract.json` (`so_para_backup_nao_vao_para_apps_da_vertra`). `migrate.mjs` exige backup fresco em produção.

## 5. Rollback na Vertra

| Ação | Ferramenta | Observação |
|---|---|---|
| Ver as versões | `list_releases`, `get_release_log` | — |
| Prever | `preview_rollback` | só leitura |
| Voltar | `rollback_app` | volta **só o código**, não as variáveis (`infra/docs/deploy-vertra.md`); conferir depois com `healthcheck.mjs --expect-commit` |
| Automático | `auto_rollback` (Pro): se a versão nova cai em até 60 s, volta uma vez | ligado no checklist de deploy |
| Parar sem destruir | `stop_app` | nunca apagar app sem autorização (`infra/docs/deploy-por-zip.md`, "E") |
| Memória depois do rollback | `update_app_config { memory: 512 }`; o rollback não devolve a memória | `infra/docs/deploy-memoria-build.md` |

As flags de produção vêm do commit (`PRODUCTION_FLAGS_ON`). Voltar a um release anterior à DP-115 desliga as flags da DP-115.

## 6. Runbook: a Fábrica publicou algo errado

| Passo | Ação | Quem | Referência |
|---|---|---|---|
| 1. Conter | Acionar o kill switch global: `POST /api/studio/orcamento/kill-switch` `{escopo:'global', acionar:true, motivo}`, ou `budget-cli kill on "<motivo>" --actor <id>`. Isso para as chamadas de modelo e o OpenBot (423) | admin com MFA, ou operador com acesso ao banco | `apps/web/app/api/_lib/orcamento.ts`, `apps/workers/src/budget-cli.ts` |
| 2. Cortar a entrada | Desabilitar as fontes envolvidas: `POST /api/studio/editorial/sources/:id/enabled {enabled:false}`. Se for preciso, `stop_app` na app de workers | editor-chefe ou admin; Vertra | `source-handlers.ts` |
| 3. Despublicar | Studio: `/studio/publicacoes` → matéria → "Despublicar matéria" (motivo obrigatório); é a mesma rota `POST /api/materias/{id}/transicao {para:'despublicado', nota, versaoEsperada}` | admin ou editor-chefe com MFA | `apps/web/app/api/_lib/articles.ts` |
| 4. Corrigir (se a matéria deve voltar) | Fluxo de correção: `POST /api/studio/editorial/corrections` → `triage` → nova checagem → recibo → `publication` com `correcao` → `publish-notice` | idem | `publicacao-e-regras.md` §7 |
| 5. Redes | `LN_SOCIAL_PAUSED=1`; apagar o post no mLabs (agendado: até 10 min depois da publicação); `reconcile-social` no caso | Growth | `mlabs-e-redes.md` |
| 6. Intelligence | `entities-rebuilt` no caso (a fila `entidades` reprocessa com o hash novo) | idem | `apps/workers/src/handlers.ts` |
| 7. Registrar | O caso fechado (`close`) e o motivo do kill switch ficam no `audit_log`. Desligar o kill switch só depois da causa identificada (`acionar:false`) | admin | — |
| 8. Se a causa for código | Claude Code corrige; ou rollback na Vertra (§5) | Claude Code | — |

A forma mais rápida de parar a Fábrica e as redes é `LN_FACTORY_PAUSED=1` e `LN_SOCIAL_PAUSED=1` no `ln-prod-workers` (Vertra `set_env`; lidas a cada rodada e a cada post, sem deploy de código). O kill switch do passo 1 para também o OpenBot e todas as chamadas de modelo.
