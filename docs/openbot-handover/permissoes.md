# Permissões operacionais

Aqui só aparecem nomes. Nenhum valor de segredo. Os valores ficam no cofre do OpenBot e no painel da Vertra (`infra/docs/credenciais-sem-expor.md`).

## 1. Papéis do Studio (RBAC, `packages/auth/src/rbac.ts`)

Papéis existentes: `admin`, `editor_chefe`, `editor`, `revisor`, `comercial` e `leitor`. Ações possíveis: `read`, `create`, `update`, `delete`, `transition` e `publish`. Toda rota do Studio exige sessão com **MFA** (`packages/auth/src/guard.ts`).

| Rotina | Papel mínimo | Permissões usadas |
|---|---|---|
| Revisar fila e matéria da Fábrica, pedir nova checagem | `revisor` (revisão) ou `editor` | `materias:read`, `materias:transition` |
| Emitir recibo e publicar | `editor_chefe` | `materias:transition`, `materias:publish` |
| Despublicar e corrigir publicada | `editor_chefe` | `materias:publish` |
| Revisar fonte | `revisor` (diferente de quem pesquisou) | ação `source.review` |
| Habilitar fonte / desabilitar fonte | `editor_chefe` / `revisor` | `source.enable` / `source.disable` |
| Social no Studio: gerar pacote / publicar (simulado; o post real é automático, no worker) | `editor` / `editor_chefe` | `social:create` / `social:publish` |
| Intelligence: confirmar cargo e revisar move | `editor` ou acima | `entidades:*` |
| Pedidos do titular | `editor_chefe` | `titular:read`, `titular:update`, `titular:transition` |
| Comercial (CRM, campanhas, inventário) | `comercial` | `campanhas:update` e `inventario:update` (`canManageCommercial`); aprovar criativo e campanha só `admin` (DP-43) |
| Ler orçamento, agentes e linhas do piloto | `editor_chefe` | `orcamento:read` |
| Kill switch, retomar piloto | `admin` | `orcamento:update`, `usuarios:update` |

**Restrição de fundo:** essas permissões são de pessoa. O OpenBot não tem como manter uma sessão com MFA, e não existe papel de serviço para ele (L-04b; o único papel de serviço, `servico_fabrica`, é do worker da Fábrica e só emite recibo e publica matéria da Fábrica). Até isso existir, todas as ações desta tabela continuam com o time de conteúdo.

## 2. Permissões do adaptador OpenBot (`packages/openbot/src/handlers.ts`)

| Permissão | Uso | Quem tem hoje |
|---|---|---|
| `openbot:dispatch` | enfileirar tarefa (`dispatchTask`) | a Fábrica, no mesmo processo (`OpenBotModelGateway`) |
| `openbot:read` | `getOpenBotStatus` | uso interno |
| `openbot:pilot_admin` (`PILOT_PERMISSIONS.admin`) | `resumePilot` | concedida só pela rota `POST /api/studio/openbot/pilot/resume` (admin) |

O agente OpenBot não recebe papel nenhum. Ele se autentica pelo HMAC nas rotas `/api/openbot/*`.

## 3. Variáveis de ambiente (só nomes)

| Finalidade | Variável | Onde | Segredo |
|---|---|---|---|
| Assinatura do OpenBot | `OPENBOT_HMAC_SECRET`, `OPENBOT_HMAC_SECRET_PREVIOUS` | web, workers | sim |
| Lease e piloto | `LN_OPENBOT_LEASE_MS`, `LN_OPENBOT_PILOT`, `LN_OPENBOT_PILOT_WIRING`, `LN_OPENBOT_GATEWAY_TIMEOUT_MS` | web, workers | não |
| Cliente do agente (máquina do OpenBot) | `LN_API_BASE`, `LN_HMAC_SECRET_FILE` (ou `LN_HMAC_SECRET`), `LN_AGENT_ACCOUNT`, `LN_WORKER_ID`, `LN_AGENT_STATE_DIR` | OpenBot | o arquivo do segredo |
| Ambiente e flags | `APP_ENV`, `APP_COMMIT`, `APP_URL`, `NEXT_PUBLIC_SITE_URL`, `LN_FLAGS_ON` (proibida em produção) | web, workers | não |
| Banco e Redis (para as CLIs `budget-cli`, `editorial-withdraw`, backup) | `DATABASE_URL`, `DB_SSL_CA_PEM`, `DB_SSL_CERT_PEM`, `DB_SSL_KEY_PEM`, `REDIS_URL`, `REDIS_SSL_*_PEM` | operador | sim (exceto CA) |
| Modelos (DP-116) | `ANTHROPIC_API_KEY`, `LN_MODEL_DRAFT`, `LN_MODEL_CHECK`, `LN_MODEL_TRIAGE`, `LN_MODEL_POLICY`, `LN_FACTORY_FLAGS`; `OPENROUTER_API_KEY` só para `budget-cli reconcile` | workers e CLI | só as chaves |
| Fábrica autônoma | `LN_FACTORY_PAUSED`, `LN_FACTORY_MAX_DAILY`, `LN_FACTORY_MAX_DAILY_ATTEMPTS`, `LN_FACTORY_INTERVAL_MIN`, `LN_FACTORY_FIRST_DELAY_MIN`, `LN_FABRICA_API_URL`, `LN_FABRICA_SERVICE_TOKEN` (worker) e `LN_FABRICA_SERVICE_TOKEN_SHA256` (web) | workers, web | o token (o web guarda só o SHA-256) |
| Redes (post automático) | `LN_SOCIAL_PAUSED`, `LN_SOCIAL_MAX_DAILY`, `MLABS_LINKEDIN_PROFILE_ID`, `MLABS_LINKEDIN_CHANNEL`, `MLABS_INSTAGRAM_PROFILE_ID` (ausente = Instagram desligado) | workers | não |
| Leitura externa (DP-31) | `LN_TAVILY_API_KEYS` ou `LN_TAVILY_API_KEY`; `BRIGHTDATA_API_KEY` | Fábrica, workers | sim |
| mLabs | `MLABS_MCP_TOKEN`, `MLABS_MCP_URL`, `MLABS_PROFILE_ID`, `MLABS_CHANNEL_ID` | web, workers | só o token |
| Intelligence | `LN_INTELLIGENCE_ALERTS`, `LN_ALERTS_INTERVAL_MIN`, `LN_ALERTS_WINDOW_DAYS`, `LN_INTELLIGENCE_REREAD`, `LN_REREAD_SEED`, `LN_REREAD_INTERVAL_HOURS` | workers | não |
| Comercial (LGPD) | `LN_LEAD_AUDIT_SALT`, `LN_LEAD_RETENTION_DAYS` | web, workers | o salt |
| Backup | `BACKUP_ENV`, `BACKUP_DEST`, `BACKUP_GPG_PUBKEY_PEM`, `BACKUP_S3_ENDPOINT`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `RESTORE_DATABASE_URL`, `RESTORE_DB_SSL_*_PEM` | executor do backup | sim |
| Relatório | `DEPLOY_REPORT_URLS` | máquina do operador | não |

Fontes: `infra/vertra/env-contract.json`, `apps/web/app/api/_lib/openbot.ts`, `packages/openbot/bin/ln-openbot-agent.mjs`, `apps/workers/src/*`.

As pausas e tetos da DP-115 (`LN_FACTORY_PAUSED`, `LN_FACTORY_MAX_DAILY`, `LN_SOCIAL_PAUSED`, `LN_SOCIAL_MAX_DAILY`) são lidos pelo código desde L-01 (`apps/workers/src/editorial-autopilot.ts`, `packages/growth/src/pipeline/linkedin-autopost.ts`). O OpenBot não tem acesso a variáveis da Vertra: quem pausa é o Founder ou o operador de plantão.

Proibidas em staging e produção: `LN_STUDIO_TEST_SESSION`, `PORTAL_SOURCE`/`PORTAL_MODE` com `mock`, e `CI`/`DB_SSL_MODE=disable` em deploy.

## 4. Vertra

Chaves propostas em `infra/docs/deploy-vertra.md` §5:

- `ln-deploy-staging` e `ln-deploy-prod`, com `apps:read apps:write apps:envs apps:files databases:read snapshots:read`, sem `*:delete`.
- `ln-provision`, de uso único.
- Uma chave de leitura.

Para monitorar e fazer rollback, o OpenBot precisa no mínimo de leitura (`get_app_status`, `get_metrics`, `get_logs`, `list_releases`). `rollback_app` e `stop_app` exigem `apps:write`. Recomendação: o OpenBot fica com leitura, e a escrita fica com a pessoa de plantão até haver decisão registrada.
