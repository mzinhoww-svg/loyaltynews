# Handover operacional para o OpenBot

Este é o pacote de operação para o OpenBot, o operador agêntico que trabalha com o time de conteúdo, assumir as rotinas da plataforma: geração editorial, acompanhamento, métricas, Intelligence e comercial. O Claude Code fica só com desenvolvimento e manutenção.

**Base lida:** commit `2b9311ae` da branch `claude/loyalty-news-entrega-direta-nyyxq9`, mais o commit `cee8cfe0` (DP-115), que liga em produção, por commit, as flags `editorialCollector`, `editorialPipeline`, `modelosHabilitados`, `publicacaoAutonoma`, `instagram` e `rotulagemIa` (`packages/contracts/src/flags.ts`, `governance/decisions.yaml`). Tudo o que está listado aqui existe no código, com o caminho do arquivo. Quando a decisão cita algo que o código ainda não tem, o texto diz isso explicitamente e o item vai para `lacunas.md`.

## Situação em uma frase

O protocolo do OpenBot (pull assinado com lease) está pronto e testado, mas **só no piloto de staging**. Em produção o OpenBot ainda não consegue puxar tarefa nem operar o Studio. Há quatro motivos: `openbotDispatch` não tem liberação para produção; não existe identidade de serviço para as rotas do Studio; não existe executor autônomo da Fábrica em produção; e os kill switches e tetos diários citados na DP-115 não existem no código. Os detalhes estão em `lacunas.md`.

## Índice

| Arquivo | Conteúdo |
|---|---|
| [endpoints-e-contratos.md](endpoints-e-contratos.md) | Rotas que o OpenBot chama, assinatura HMAC, payloads, códigos de erro, rotas de leitura e rotas do Studio |
| [rotinas-e-workflows.md](rotinas-e-workflows.md) | Jobs do worker, intervalos, filas, comandos avulsos, tipos de tarefa do OpenBot e contagem de perfis, diretorias, rituais e workflows contra o alvo |
| [publicacao-e-regras.md](publicacao-e-regras.md) | Modelo de publicação, regras que precisam passar, rotulagem de IA, tetos, kill switches, allowlist de fontes, correção e retirada |
| [mlabs-e-redes.md](mlabs-e-redes.md) | Instagram e LinkedIn via mLabs: o que existe, flags, tetos e como pausar |
| [operacao-e-recuperacao.md](operacao-e-recuperacao.md) | Monitoramento, logs, custos e ledger, backup e restauração, rollback na Vertra e runbook de incidente |
| [permissoes.md](permissoes.md) | Papéis, permissões do Studio e variáveis de ambiente (só os nomes) de que o OpenBot precisa |
| [lacunas.md](lacunas.md) | O que ainda não está pronto, em forma de tarefas de engenharia |

## Quem faz o quê

| Atividade | OpenBot | Time de conteúdo (pessoas) | Claude Code |
|---|---|---|---|
| Puxar e executar tarefas de modelo (pauta, redação, checagem, revisão, texto social, entidades) | Sim, pelo protocolo `POST /api/openbot/*` (hoje só no staging) | Não | Não |
| Publicar matéria no portal | Não. A publicação nunca é despachada ao OpenBot (`NEVER_DISPATCH_KINDS` em `packages/openbot/src/types.ts`) | Sim, pelo Studio (sessão com MFA e `materias:publish`) | Não |
| Publicar post em rede social | Não. Só o `publisher_social` determinístico publica | Hoje a publicação é só simulada | Não |
| Despublicar e corrigir matéria | Não, enquanto não houver identidade de serviço | Sim: admin ou editor-chefe com MFA | Não |
| Habilitar e revisar fontes | Não | Sim: o revisor precisa ser diferente de quem pesquisou a fonte | A allowlist do coletor muda só por commit (Claude Code) |
| Acionar o kill switch de modelos | Não (a rota é só para pessoa com MFA) | Sim: admin pelo Studio, ou `budget-cli` com acesso ao banco | Não |
| Monitorar saúde, coleta, workers e custo | Sim: sondas públicas e scripts de `infra/scripts` | Recebe os alertas | Não |
| Ligar e desligar flags de produto | Não | Decisão do proprietário | Sim: commit revisado em `packages/contracts/src/flags.ts` (ADR-022) |
| Deploy, rollback de código, migrações | Pode ler o estado na Vertra | Aprova | Sim |
| Corrigir bugs e construir as lacunas | Não | Não | Sim |
