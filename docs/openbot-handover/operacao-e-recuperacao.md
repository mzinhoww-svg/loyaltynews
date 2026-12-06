# Operação e recuperação

## 1. Monitoramento

| Sinal | Como ler | Saudável | Alerta |
|---|---|---|---|
| Processo web | `GET /api/health` | 200 com `status:"ok"`, `version`/`buildCommit` igual ao commit implantado, `flags` igual a `PRODUCTION_FLAGS_ON` | 503 (`flags_invalidas` ou problema de identidade do build) |
| Dependências | `GET /api/ready` | 200 com `db:ok`, `redis:ok`, `migracoes:ok` | 503 `indisponivel` (`migracoes_pendentes` ou `divergentes`) |
| Workers | `GET /api/status/workers` | 200 `ok` | 424 `alerta` (falha definitiva em fila), 503 `parado` ou `indisponivel` |
| Coleta | `GET /api/status/coleta` | 200 `ok` | 503 `atrasada` (mais de 5 h sem rodada boa), `nunca` ou `indisponivel` |
| Sonda contínua | `node infra/scripts/healthcheck.mjs --url <base> --ready [--expect-commit <sha>] [--denied /studio] [--no-mock /]` | sai com 0 | sai com 1 |
| Smoke de produção (só leitura) | `node infra/scripts/smoke-producao.mjs --url <base> --expect-commit <sha40>` | sai com 0 | 1 = falha, 2 = uso errado |
| Relatório de implantação | `node infra/scripts/deployment-report.mjs [--url <base>]... [--json]` (padrão: `https://www.loyaltynews.com.br` e `https://loyaltynews-stg.vertraweb.app`; também aceita `DEPLOY_REPORT_URLS`) | tabela de health, ready, `buildCommit` e quantidade de `/noticia/` no sitemap, commits recentes e inventário de módulos e testes | itens "indisponível (motivo)" |
| Frescor do backup | `node infra/scripts/backup-freshness.mjs --env production [--verify-object]` | sai com 0 | sai com 1 (backup com mais de 375 min, ausente ou adulterado) |
| Recursos | Vertra `get_app_status`, `get_metrics` (histórico de até 24 h) | RAM abaixo de 85% | OOM; uptime zerado sem deploy |

Cadência proposta em `infra/docs/observabilidade.md`: saúde a cada 5 min, com 2 novas tentativas antes de alertar; frescor do backup a cada 15 min; recursos de hora em hora. **Nenhuma dessas rotinas está agendada**, e o OpenBot é o executor previsto (`healthcheck.mjs` diz "rotina externa (OpenBot)").

## 2. Logs

- A Vertra guarda só a execução atual (zerada em cada deploy ou reinício) e os 20 últimos logs de build ou falha, **sem exportação** (`infra/docs/observabilidade.md`, `respostas-suporte-vertra.md`). Ferramentas: `get_logs`, `get_release_log`, `get_image_build_log`.
- Linhas úteis do worker: `[workers] coleta:`, `[workers] ALERTA coleta:`, `[workers] reconciliador`, `[workers] filas:`, `[workers] subida recusada`.
- Não existe envio de logs para destino externo (L-11). A trilha que persiste fica no banco: `audit_log`, `editorial_audit` (ações `collector.round` e `collector.alert`) e `article_transitions`.

## 3. Custos e ledger de orçamento

| Item | Valor ou fonte |
|---|---|
| Teto mensal | US$ 50 agregado (`rules.hard_monthly_budget_usd`, `packages/modelops/fixtures/model.policy.proposto-DP02-v5.json`); 80% como teto suave |
| Verbas | openai 20, anthropic 22 (com até 5 de escalonamento Opus), images 0, deepseek 0, reserva de auditoria e errata 8 (exclusiva de WF08, WF18 e despublicação) |
| Degraus | 35: para premium e experimentos; 40: alerta e para enriquecimento e reuniões; 42: só auditoria e errata; 50: parada até virar o mês |
| Ledger canônico | tabelas `budget_reservations`, `budget_ledger`, `budget_refill_fees` e `budget_kill_switch`, escritas só por `PostgresLedgerStore` (`packages/modelops/src/budget-pg.ts`) |
| Ledger do OpenBot | `openbot_cost_entries` (`PgCostLedger`), com teto `MONTHLY_CAP_MICRO`; quando passa do teto, o callback devolve `pauseModelCalls` |
| Leitura | `GET /api/studio/orcamento` (gasto do mês, por provedor, degraus, parada), `GET /api/studio/modelops`, `node dist/budget-cli.js status` |
| Conciliação | `node dist/budget-cli.js reconcile <AAAA-MM> [--tolerance <pct>]` contra o `/generation` do OpenRouter (precisa de `OPENROUTER_API_KEY`) |

## 4. Backup e restauração (`infra/docs/backup-restore.md`)

| Camada | Estado |
|---|---|
| Vertra, diário (só banco) | ativo no plano Pro: o mais recente fica 30 dias, os anteriores 7 dias. Não há evidência de PITR |
| Externo a cada 6 h (`infra/scripts/backup-pg.mjs`, cifrado com GPG) | script pronto; `infra/github-workflows/backup.yml` **inativo**; nenhum bucket contratado |
| Restauração (`infra/scripts/restore-check.mjs --env <env> --scratch`) | só em instância nova e vazia; **ensaio não executado**; RPO de 6 h e RTO de 4 h ainda por comprovar |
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
| 5. Redes | Apagar ou pausar o post no mLabs; `reconcile-social` no caso | Growth | `mlabs-e-redes.md` |
| 6. Intelligence | `entities-rebuilt` no caso (a fila `entidades` reprocessa com o hash novo) | idem | `apps/workers/src/handlers.ts` |
| 7. Registrar | O caso fechado (`close`) e o motivo do kill switch ficam no `audit_log`. Desligar o kill switch só depois da causa identificada (`acionar:false`) | admin | — |
| 8. Se a causa for código | Claude Code corrige; ou rollback na Vertra (§5) | Claude Code | — |

`LN_FACTORY_PAUSED` e `LN_SOCIAL_PAUSED` estão previstas na DP-115, mas ainda não existem (L-01). Enquanto não existirem, os passos 1 e 2 são a forma de parar.
