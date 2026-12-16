# Handover operacional para o OpenBot

Este é o pacote de operação para o OpenBot, o operador agêntico que trabalha com o time de conteúdo, assumir as rotinas da plataforma: geração editorial, acompanhamento, métricas, Intelligence e comercial. O Claude Code fica só com desenvolvimento e manutenção.

**Base lida:** `origin/main` em 06/12/2026, revisada em 11/12/2026 (o que mudou desde então está em [estado-e-transferencia.md](estado-e-transferencia.md)) (DP-115, DP-116 e as decisões do Founder de 05/12/2026). Em produção estão ligadas, por commit, `editorialCollector`, `editorialPipeline`, `modelosHabilitados`, `publicacaoAutonoma`, `instagram` e `linkedin`, além de `portalFormularios` e `publicacaoPortal` (`PRODUCTION_FLAGS_ON` em `packages/contracts/src/flags.ts`). `rotulagemIa` fica **desligada**: o Founder decidiu que não há rótulo de IA nem menção a IA em nenhum texto voltado ao leitor. Tudo o que está listado aqui existe no código, com o caminho do arquivo. Quando algo ainda não existe, o texto diz isso explicitamente e o item vai para `lacunas.md`.

## Situação em uma frase

A Fábrica editorial roda sozinha em produção (`apps/workers/src/editorial-autopilot.ts`: Haiku 5.5 tria, Sonnet 5.5 redige, Opus 5.5 checa e revisa, publicação pelas rotas de serviço `/api/servico/fabrica/...`, post no LinkedIn via mLabs), com pausas e tetos diários, teto único de US$ 150 por mês para modelops e OpenBot (era US$ 50 até 11/12/2026, PR #196) e a sonda `GET /api/status/fabrica`; o protocolo de pull do OpenBot continua **só no piloto de staging**, e o OpenBot ainda não tem papel de serviço no Studio (L-04b, L-05 em `lacunas.md`).

## Índice

| Arquivo | Conteúdo |
|---|---|
| [endpoints-e-contratos.md](endpoints-e-contratos.md) | Rotas que o OpenBot chama, assinatura HMAC, payloads, códigos de erro, rotas de leitura e rotas do Studio |
| [rotinas-e-workflows.md](rotinas-e-workflows.md) | Jobs do worker, intervalos, filas, comandos avulsos, tipos de tarefa do OpenBot e contagem de perfis, diretorias, rituais e workflows contra o alvo |
| [publicacao-e-regras.md](publicacao-e-regras.md) | Modelo de publicação, regras que precisam passar, a decisão de não rotular, tetos, kill switches, allowlist de fontes, correção e retirada |
| [mlabs-e-redes.md](mlabs-e-redes.md) | Instagram e LinkedIn via mLabs: o que existe, flags, tetos e como pausar |
| [operacao-e-recuperacao.md](operacao-e-recuperacao.md) | Monitoramento (sondas e limiares de alerta), logs, custos e teto único, backup e restauração, rollback na Vertra e runbook de incidente |
| [permissoes.md](permissoes.md) | Papéis, permissões do Studio e variáveis de ambiente (só os nomes) de que o OpenBot precisa |
| [lacunas.md](lacunas.md) | O que ainda não está pronto, em forma de tarefas de engenharia |
| [estado-e-transferencia.md](estado-e-transferencia.md) | Estado em 11/12/2026, o que mudou desde 06/12, acessos a transferir, deploy e como ler o log da Fábrica |
| [rede-e-dominios.md](rede-e-dominios.md) | Acesso de rede que a operação precisa (aberto) e a lista de domínios usados ([dominios-usados.txt](dominios-usados.txt)) |

## Quem faz o quê

| Atividade | OpenBot | Time de conteúdo (pessoas) | Worker da Fábrica (automático) | Claude Code |
|---|---|---|---|---|
| Pauta, redação, checagem e revisão das matérias da Fábrica | Não em produção (o protocolo `POST /api/openbot/*` só roda no piloto de staging, L-05) | Não | Sim: Haiku 5.5 tria, Sonnet 5.5 redige, Opus 5.5 checa e revisa (DP-116) | Não |
| Publicar matéria da Fábrica no portal | Não. A publicação nunca é despachada ao OpenBot (`NEVER_DISPATCH_KINDS` em `packages/openbot/src/types.ts`) | Pode publicar matérias próprias pelo Studio (MFA e `materias:publish`) | Sim, só quando todas as regras automáticas passam, pelas rotas de serviço `/api/servico/fabrica/...` (o servidor refaz o gate), até `LN_FACTORY_MAX_DAILY` por dia | Não |
| Publicar post em rede social | Não | Pode apagar ou pausar post no mLabs | Sim: LinkedIn (página Loyalty News) via mLabs depois de cada publicação, até `LN_SOCIAL_MAX_DAILY` por dia | Não |
| Pausar a Fábrica ou as redes | Não (não tem acesso às variáveis da Vertra) | Sim: o Founder ou o operador da Vertra define `LN_FACTORY_PAUSED=1` / `LN_SOCIAL_PAUSED=1` no `ln-prod-workers` | Lê as pausas a cada rodada | Não |
| Despublicar e corrigir matéria | Não, enquanto não houver papel de serviço (L-04b) | Sim: admin ou editor-chefe com MFA | Não | Não |
| Habilitar e revisar fontes | Não | Sim: o revisor precisa ser diferente de quem pesquisou a fonte | Usa só as fontes habilitadas | A allowlist do coletor muda só por commit |
| Acionar o kill switch de modelos | Não (a rota é só para pessoa com MFA) | Sim: admin pelo Studio, ou `budget-cli` com acesso ao banco | Respeita a parada (nenhuma chamada de modelo) | Não |
| Monitorar saúde, Fábrica, workers, custo e backup | Sim: sondas de `operacao-e-recuperacao.md` §1 (`healthcheck.mjs`, `/api/status/fabrica`, `/api/status/workers`, `backup-freshness.mjs`) | Recebe os alertas | Registra cada rodada e o vigia `[workers] ALERTA fábrica:` | Não |
| Ligar e desligar flags de produto | Não | Decisão do proprietário | Não | Sim: commit revisado em `packages/contracts/src/flags.ts` (ADR-022) |
| Backup e ensaio de restauração | Pode rodar `backup-freshness.mjs` | O Founder contrata o destino externo; o operador executa o ensaio em staging (`infra/docs/backup-restore.md`) | Não | Mantém os scripts |
| Deploy, rollback de código, migrações | Pode ler o estado na Vertra | Aprova | Não | Sim |
| Corrigir bugs e construir as lacunas | Não | Não | Não | Sim |
