# Rotinas, filas e workflows

## 1. Organização agêntica: contagem real contra o alvo

Contagem feita direto nos arquivos de registro (`packages/agents/data/*.json`, cópias byte a byte dos contratos v2.1; `SOURCES.json` guarda os sha256). As contagens também são conferidas em `packages/agents/src/validator.ts` (`COUNT`).

| Item | Alvo | Real | Fonte | Estado |
|---|---:|---:|---|---|
| Perfis | 64 | **64** | `agents.registry.json` (`agents`) | todos com `enabled:false`; `activation: "R4 gate; channel flags apply"` |
| Diretorias | 7 | **7** | perfis `director_*` (editorial, creative, growth, intelligence, commercial, technology, trust) | mais o departamento `executivo` (`publisher`, 1 perfil), que não é diretoria |
| Rituais | 28 | **28** (18 diários, 6 semanais, 3 mensais, 1 por evento) | `meetings.registry.json` (`meetings`) | todos com `enabled:false`; `activate_after: "R4 accepted"`; o registro é a proposta P5 v2, ainda não ratificada |
| Workflows | 19 | **19** (WF01 a WF19) | `workflows.registry.json` (`workflows`) | todos com `enabled:false` |

As contagens batem com o alvo. **O que falta é ligar**, não cadastrar. Perfis por departamento: editorial 24, growth 9, intelligence 9, creative 6, commercial 5, technology 5, trust 5 e executivo 1.

Como o OpenBot hospeda os perfis: o rascunho `packages/agents/artifacts/openbot-profiles.draft.json` (status `RASCUNHO`, aprovação do Program Manager) propõe **8 agentes OpenBot**: Publisher, com 1 perfil, e um por diretoria (Editorial 24, Creative 6, Growth 9, Intelligence 9, Commercial 5, Technology 5, Trust & Quality 5). Os 64 perfis entram como contratos carregados sob demanda (ADR-004).

### Rituais (28)

| Família | Rituais | Horário (America/Sao_Paulo) | Preside |
|---|---|---|---|
| Diário das redações (10) | `D-mercado`, `D-programas`, `D-pontos`, `D-bancos`, `D-varejo`, `D-travel`, `D-tech`, `D-crm`, `D-global`, `D-regulacao` | dias úteis, 06:00 | `editor_<editoria>` |
| Diário das diretorias (7) | `D-intelligence` 06:10, `D-editorial` 06:20, `D-creative` 06:40, `D-growth` 06:45, `D-trust` 07:15, `D-technology` 08:15, `D-commercial` 08:30 | dias úteis | `director_*` |
| Sincronia | `D-sync` | dias úteis, 07:25 | `publisher` |
| Semanais (6) | `W-pautas` (seg 08:00), `W-cross` (seg 09:00), `W-intel` (qua 14:00), `W-trust` (qui 14:00), `W-finops` (sex 14:00), `W-performance` (sex 15:00) | semanal | diretorias e publisher |
| Mensais (3) | `M-board` 10:00, `M-model` 14:00, `M-commercial` 15:00 | primeiro dia útil | publisher, technology, commercial |
| Evento (1) | `X-incident` | incidente, breaking ou dependência | `publisher` |

O agendador determinístico existe (`packages/agents/src/scheduler.ts`: janela de recuperação de +120 min, quórum, regra do silêncio, ata em `meeting_runs`, `meeting_minutes`, `meeting_decisions`, `action_items` e `meeting_inputs`), mas **nenhum processo o executa**: `apps/workers/src/main.ts` não o chama. A flag `rituais` está desligada e não tem entrada em `FLAG_RELEASES`.

### Workflows (19)

| Id | Nome | Dono | Gatilho |
|---|---|---|---|
| WF01 | Radar e pauta | `newsdesk` | `source.item` |
| WF02 | Redação especializada | `director_editorial` | `topic.assigned` |
| WF03 | Publicar matéria | `director_editorial` | `article.approved` |
| WF04 | Pacote social | `director_growth` | `article.published` |
| WF05 | The Loyal | `director_growth` | `schedule.weekdays` |
| WF06 | Entity Intelligence | `director_intelligence` | `article.approved` / `source.evidence` |
| WF07 | Organograma e Moves | `director_intelligence` | `entity.revision` |
| WF08 | Correção editorial | `director_trust` | `correction.requested` |
| WF09 | Mídia kit e métricas | `director_growth` | `schedule.metrics` |
| WF10 | Comercial e mídia | `director_commercial` | `lead.created` / `campaign.approved` |
| WF11 | FinOps e modelos | `director_technology` | `usage.recorded` / `schedule.daily` |
| WF12 | Conselho de pauta | `publisher` | `schedule.weekly` |
| WF13 | Incidente e restauração | `director_technology` | `incident.raised` |
| WF14 | Watchlist | `director_intelligence` | `entity.revision` / `article.published` |
| WF15 | Reuniões e rituais | `publisher` | `schedule.meeting` / `meeting.requested` |
| WF16 | Acompanhamento de decisões | `publisher` | `schedule.actions` / `decision.approved` |
| WF17 | Governança de modelos | `director_technology` | `model.change_requested` |
| WF18 | Resposta e retificação | `director_trust` | `legal.response_requested` |
| WF19 | Pedido do titular | `director_trust` | `privacy.requested` |

Não existe motor de workflow ligado a esses gatilhos. O código real que corresponde a parte deles está nas seções 2 e 3. A tabela de lacunas do catálogo está em `packages/agents/artifacts/catalog-gaps.md`.

## 2. Jobs automáticos do processo de workers (`apps/workers/src/main.ts`)

O processo é um só (`node apps/workers/dist/index.js`). Exige `DATABASE_URL` e `REDIS_URL` e resolve as flags uma vez, na subida (`worker-flags.ts`). O código não atribui perfil a nenhum job. A coluna "Workflow correspondente" é a correspondência pelo registro, não uma ligação feita no código.

| Job | Intervalo | Condição para rodar | O que faz | Workflow correspondente | Arquivo |
|---|---|---|---|---|---|
| Consumidores BullMQ | contínuo | fila com `mode:'on'` | só a fila `entidades`: matéria publicada ou corrigida vira organização no Intelligence (sem modelo) | WF06 | `handlers.ts`, `runtime.ts` |
| Reconciliador do outbox | 5 s | sempre | move linhas `outbox` pendentes para o BullMQ (jobId determinístico) | infraestrutura | `runtime.ts`, `reconciler.ts` |
| **Fábrica autônoma** | primeira rodada `LN_FACTORY_FIRST_DELAY_MIN` (padrão 10 min) após a subida, depois a cada `LN_FACTORY_INTERVAL_MIN` (padrão 120 min); trava consultiva entre instâncias | flags `editorialCollector`, `editorialPipeline`, `modelosHabilitados`, `publicacaoAutonoma` (e `publicacaoPortal`); `LN_FACTORY_PAUSED` diferente de `1`; `ANTHROPIC_API_KEY`, `LN_FABRICA_API_URL`, `LN_FABRICA_SERVICE_TOKEN` | coleta das fontes habilitadas → triagem (Haiku 5.5) → redação (Sonnet 5.5) → checagem e revisão (Opus 5.5) → publicação pelas rotas de serviço, até `LN_FACTORY_MAX_DAILY` por dia → post no LinkedIn. Registra cada rodada (`factory.autopilot.run`, só contagens) ou o motivo de não rodar (`factory.autopilot.skip`) | WF01, WF02, WF03, WF04 | `editorial-autopilot.ts`, `social-autopost.ts` |
| Vigia da Fábrica | depois de cada rodada | junto com a Fábrica | mesma regra de `GET /api/status/fabrica`: grava `[workers] ALERTA fábrica: estado=… motivos=…` no log quando a Fábrica está atrasada (5 h sem rodada boa), tem 3 rodadas seguidas com tudo bloqueado, ou a última rodada parou (falha, orçamento esgotado, sem modelo). A porcentagem do orçamento só entra na rota pública | WF13 | `editorial-autopilot.ts`, `factory-health.ts` |
| Coleta contínua (só sem a Fábrica) | primeira rodada 5 min após a subida, depois a cada 2 h; até 5 itens por fonte | flag `editorialCollector` **e** Fábrica autônoma desligada (com a Fábrica ligada, a coleta é dela) | lê as fontes habilitadas e grava na caixa de pautas, sem modelo; apaga o texto bruto vencido | WF01 | `editorial-collector.ts` |
| Vigia da coleta | 15 min | junto com a coleta contínua (portanto desligado em produção, onde a Fábrica roda) | sem rodada boa há mais de 5 h, grava alerta em log e na trilha (`collector.alert`) | WF01, WF13 | `editorial-collector.ts` |
| Entrega de anúncios | 60 s | sempre | passa do Redis para `ad_delivery_daily` | WF10 | `ad-redis.ts` |
| Batida do ad server | 60 s | sempre | audita perda do Redis e abre lacuna em `ad_delivery_gaps` | WF10, WF13 | `ad-redis-watch.ts` |
| Batimento dos workers | 15 s (validade de 60 s) | sempre | publica a saúde lida por `GET /api/status/workers` | WF13 | `batimento.ts` |
| Retenção de tentativas de login | 1 h | sempre | apaga `auth_attempt` com mais de 24 h | WF19 (LGPD) | `attempt-retention.ts` |
| Retenção de leads | 6 h | sempre | lead não convertido: 12 meses; descartado: 30 dias (DP-55) | WF10, WF19 | `lead-retention.ts` |
| Retenção do IP da auditoria | 24 h | sempre | anula `audit_log.ip` depois de 12 meses | WF19 | `audit-ip-retention.ts` |
| Releitura de diretorias | a cada 6 h (por página: `LN_REREAD_INTERVAL_HOURS`, padrão 168 h, mínimo 24 h) | `LN_INTELLIGENCE_REREAD=on`, `LN_REREAD_SEED` e flag `intelligencePessoas` (desligada em produção) | relê páginas oficiais de cargos | WF07 | `intelligence-reread.ts` |
| Alertas de watchlist | `LN_ALERTS_INTERVAL_MIN` (padrão 15, mínimo 5) | `LN_INTELLIGENCE_ALERTS=on` e `intelligencePessoas` | alerta quando um Move é confirmado (janela de `LN_ALERTS_WINDOW_DAYS`, padrão 30) | WF14 | `intelligence-alerts.ts` |

## 3. Filas (ADR-002, `apps/workers/src/queues.ts`)

O Redis guarda só `{refId, idempotencyKey}`. A verdade fica no PostgreSQL (tabela `outbox`).

| Fila | Estado | Motivo registrado no código |
|---|---|---|
| `entidades` | **on** | publicação e correção viram organizações no Intelligence (aliases `intelligence-ingest` e `article-corrected`) |
| `coleta` | off | a coleta roda por temporizador, não por fila |
| `redacao` | off | a redação roda pela Fábrica autônoma, no próprio worker |
| `checagem` | off | exige modelo; pedido de nova checagem recebe 501 `QUEUE_DISABLED` |
| `social` | off | o post automático do LinkedIn roda no gancho de publicação da Fábrica, não por fila |
| `metricas` | off | não tem produtor |
| `reunioes` | off | as reuniões são do AgentOps (`meeting_runs`) |

Falhas ficam como DLQ lógica (`removeOnFail:false`, 5 tentativas com backoff exponencial).

## 4. Comandos avulsos (rodados por um operador, fora do `main.ts`)

| Comando | Build | Onde roda | O que faz |
|---|---|---|---|
| `node dist/editorial-factory.js [--run --simulate] [--max N] [--autoral] [--reprocess <id> --stage <etapa> --motivo --operator]` | `npm run build:factory -w @ln/workers` | **só staging** (`assertFactoryEnvironment`, DP-94: sai com código 2 fora de staging ou de outro banco). Em produção a Fábrica roda dentro do worker (§2) | Fábrica avulsa para ensaio e reprocessamento: coleta, triagem, contexto, redação, checagem, revisão e pacote social. `LN_FACTORY_FLAGS` restringe a `editorialCollector, editorialPipeline, publicacaoPortal, publicacaoAutonoma, modelosHabilitados` |
| `node dist/editorial-withdraw.js --ambiente staging\|production (--fonte <id>\|--url <https>) [--confirmar]` | `build:withdraw` | banco registrado em `infra/vertra/bindings.json` | retira item da caixa de pautas (sem `--confirmar`, só conta) |
| `node dist/budget-cli.js status \| kill on\|off "<motivo>" [--route <nome>] --actor <id> \| reconcile <AAAA-MM>` | `build:budget-cli` | quem tem acesso ao banco | lê o mês, aciona a parada, concilia com o OpenRouter (`OPENROUTER_API_KEY`) |

## 5. Tarefas do OpenBot (protocolo)

O piloto tem perfis de execução fixos (`apps/workers/src/openbot-wiring.ts`, `PILOT_PROFILES`):

| Classe da Fábrica | Tipo de tarefa | Perfil do piloto | Rota de contas padrão |
|---|---|---|---|
| `triage`, `context` | `classification` | `ln_pilot_pauta` | opencode → claude → antigravity |
| `draft` | `editorial_draft` | `ln_pilot_redator` | claude (via única) |
| `factcheck` | `fact_check` | `ln_pilot_checador` | codex → antigravity |
| `review` | `editorial_review` | `ln_pilot_revisor` | codex → antigravity |
| `social_pack`, `roles` | `social_copy`, `entity_resolution` | `ln_pilot_social` | claude |

Com o piloto ativo (DP-41), `effectiveRoute` põe a conta `opencode` como via e filtra as contas pelo conjunto `claude`, `codex`, `opencode`. Toda essa fiação só existe com `APP_ENV=staging`, `LN_OPENBOT_PILOT=1` e `openbotDispatch` ligada. Em produção o OpenBot não recebe tarefa nenhuma.

## 6. Lacunas desta área

| # | Lacuna | Tarefa |
|---|---|---|
| 1 | Rituais cadastrados e não executados | Ligar `scheduler.ts` num job do worker; liberar a flag `rituais` com decisão; ratificar a P5 v2 (L-09) |
| 2 | Perfis e workflows com `enabled:false`; rascunho dos 8 agentes OpenBot não aprovado | Aprovar `openbot-profiles.draft.json` e passar `enabled` por decisão registrada (L-09) |
| 3 | Resolvida: a Fábrica roda em produção no worker (L-02) | — |
| 4 | Filas `redacao`, `checagem`, `social` e `metricas` desligadas | Produtores e handlers, ou manter a Fábrica como executor único e documentar (L-10) |
| 5 | O vigia da Fábrica vive no próprio processo | Sonda externa de `GET /api/status/fabrica` pelo OpenBot, com canal de alerta (L-11; sondas em `operacao-e-recuperacao.md` §1) |
