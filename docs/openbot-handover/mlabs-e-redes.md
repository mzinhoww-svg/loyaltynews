# mLabs, LinkedIn e Instagram

Código em `packages/growth`, `apps/workers/src/social-autopost.ts` e `apps/web/app/api/_lib/social`.

**Canal social ativo: LinkedIn**, página Loyalty News, via mLabs. O Founder escolheu o LinkedIn no lugar do Instagram em 05/12/2026 (nota da DP-115 em `packages/contracts/src/flags.ts`). Cada matéria publicada pela Fábrica gera um post agendado na página, sem aprovação humana, dentro das regras abaixo.

## 1. O que existe

| Peça | Estado | Arquivo |
|---|---|---|
| Pacote LinkedIn (texto, link e UTM) | construído | `packages/growth/src/package/linkedin.ts` |
| Pacote Instagram (legenda de até 2.200 caracteres, sem link obrigatório) | construído; com a flag `instagram` ligada, o pacote é gerado | `packages/growth/src/package/instagram.ts`, `dashboard/handlers.ts:91` |
| Cards e PNG (Creative studio) | construído; o Studio diz "Nada publica" | `apps/web/app/api/studio/creative/**`, `packages/growth/src/creative/*` |
| Publicador `publisher_social` | no **worker**, o post automático do LinkedIn usa o modo real (único caminho de escrita, identidade `publisher_social`, só o canal linkedin ligado nele). No **web** (Studio), continua só o modo `simulated`: recibos `SIM-…` | `apps/web/app/api/_lib/social/index.ts` (`createSocialPublisher({ mode: 'simulated' })`) |
| Adaptador real do mLabs | existe no pacote; exige a identidade `publisher_social`, a flag do canal, `LIVE_ACK = 'I_UNDERSTAND_THIS_PUBLISHES_FOR_REAL'` e a capability de escrita; usado em produção pelo post automático do LinkedIn (com o transporte restrito a `create_post` no canal linkedin) | `packages/growth/src/mlabs/live.ts`, `live-adapter.internal.ts`, `write-gate.internal.ts` |
| Pipeline de rascunho LinkedIn (matéria publicada → rascunho no mLabs, com upload de imagem) | existe no pacote; não é chamado por nenhum app (o post automático usa preview de link, sem mídia) | `packages/growth/src/pipeline/linkedin-draft.ts`, `raster-upload.ts` (tabela `growth_media_uploads`) |
| Métricas (só leitura) | ativas quando `MLABS_MCP_TOKEN` existe; o transporte só deixa passar `READ_ONLY_TOOLS`, e escrita lança erro antes da rede | `apps/web/app/api/_lib/social/metrics.ts`, `packages/growth/src/mlabs/port.ts` |
| Job BullMQ de pacote social | escrito no pacote; a fila `social` está **off** | `packages/growth/src/jobs/social-package.job.ts`, `apps/workers/src/queues.ts` |
| **Post automático no LinkedIn** (ativo em produção) | gancho `onPublished` da Fábrica: elegibilidade (flag `linkedin`, pausa, sem patrocínio, sem correção, sem conteúdo simulado, fonte real, link canônico) → texto em português (manchete, resumo da própria matéria, crédito da fonte, link com UTM, assinatura) → termos proibidos → teto diário → reserva idempotente por matéria (`<id>:linkedin:auto:v1`) → `create_post` **agendado para 10 min depois**, com preview do link e sem mídia → registro do resultado. Só `channels: ['linkedin']` e só o perfil da página Loyalty News saem (o mesmo perfil do mLabs guarda redes de outra empresa) | `packages/growth/src/pipeline/linkedin-autopost.ts`, `packages/growth/src/mlabs/create-post-linkedin.ts`, `apps/workers/src/social-autopost.ts` |
| Post automático no Instagram | código pronto, **desligado**: só roda se `MLABS_INSTAGRAM_PROFILE_ID` estiver definido (o atalho `MLABS_PROFILE_ID` não liga) | `packages/growth/src/pipeline/instagram-autopost.ts`, `apps/workers/src/social-autopost.ts` |

Ferramentas mLabs de escrita que o pacote conhece (`WRITE_TOOLS`): `create_post`, `update_post`, `delete_post`, `delete_published_post`, `bulk_delete_posts`, `restore_posts`, `toggle_post_status` e `upload_media`. As de leitura (`READ_ONLY_TOOLS`) incluem `list_channels`, `get_channel`, `list_profiles`, `get_profile`, `list_profile_groups`, `get_post_limits`, `list_templates` e `list_metrics`, entre outras.

## 2. Flags e variáveis

| Item | Valor | Fonte |
|---|---|---|
| `linkedin` | ligada em produção (DP-115, canal do Founder) | `packages/contracts/src/flags.ts` |
| `instagram` | ligada em produção (DP-115); o post só sai com `MLABS_INSTAGRAM_PROFILE_ID` | idem |
| `linkedinPublicacao` | desligada, sem `FLAG_RELEASES` | idem |
| `theLoyal` | desligada | idem |
| Mapeamento para o Growth | `growth_instagram_enabled`, `growth_linkedin_live` e `growth_the_loyal_enabled` (`growthFlagsFrom`). Também existe `GROWTH_FLAG_<NOME>=1` em `flagsFromEnv`, que o web não usa (o web usa `growthFlagsFrom(c.deps.flags)`) | `packages/growth/src/flags.ts` |
| `MLABS_MCP_TOKEN` (segredo), `MLABS_MCP_URL` (padrão `https://mcp.mlabs.io/mcp`), `MLABS_PROFILE_ID`, `MLABS_CHANNEL_ID` | métricas no web | `apps/web/app/api/_lib/social/metrics.ts`, `infra/vertra/env-contract.json` |
| `MLABS_MCP_TOKEN` (segredo), `MLABS_MCP_URL`, `MLABS_LINKEDIN_PROFILE_ID` (padrão: a página Loyalty News; outro valor é recusado), `MLABS_LINKEDIN_CHANNEL` (padrão `linkedin`; outro valor é recusado), `LN_SOCIAL_PAUSED`, `LN_SOCIAL_MAX_DAILY` | post automático no worker. Sem token, nada é enviado | `apps/workers/src/social-autopost.ts`, `packages/growth/src/pipeline/linkedin-autopost.ts` |

A conexão do OpenBot ao mLabs usa login interativo; o worker usa o token de servidor `MLABS_MCP_TOKEN`.

## 3. Tetos

| Teto | Valor | Onde |
|---|---|---|
| Posts por canal por dia (dia de São Paulo) | `LN_SOCIAL_MAX_DAILY`, padrão 3; valor inválido cai no padrão. Contado no registro durável (`growth_media_uploads`, chaves `lipost-dia:*`), não em memória; o LinkedIn conta à parte do Instagram | `packages/growth/src/pipeline/linkedin-autopost.ts` |
| Um post por matéria | reserva idempotente `<id>:linkedin:auto:v1` | idem |
| Matérias publicadas por dia (limita os posts na origem) | `LN_FACTORY_MAX_DAILY`, padrão 4 | `apps/workers/src/editorial-autopilot.ts` |

## 4. Como pausar

| Situação | Ação |
|---|---|
| Parar os posts automáticos | `LN_SOCIAL_PAUSED=1` no `ln-prod-workers` (lido a cada post; o resultado é registrado como `pausado`). Remover `MLABS_MCP_TOKEN` também para o envio |
| Post agendado que não deve sair | O post fica agendado por 10 min antes de publicar: usar o mLabs (`toggle_post_status` ou `delete_post`) dentro desse prazo |
| Post já publicado | `delete_published_post` no mLabs. Fazer isso fora do LN não deixa trilha no LN; registrar no caso de correção (`reconcile-social`) |
| Parar tudo (matérias e posts) | `LN_FACTORY_PAUSED=1` e `LN_SOCIAL_PAUSED=1`, ou o kill switch global de modelos |
| Corrigir matéria com post social | `POST /api/studio/editorial/corrections/:id/reconcile-social` faz parte do fechamento do caso |

Texto dos posts: nenhuma menção a IA, modelo ou ferramenta (decisão do Founder; `publicacao-e-regras.md` §4).

## 5. Rotas do Studio (sessão com MFA)

`GET /api/studio/social/{summary,queue,packages/:id,receipts,audit}`, `POST /api/studio/social/packages` (`social:create`) e `POST /api/studio/social/packages/:id/publish-simulated` (`social:publish`). O papel `editor_chefe` tem `social: read, create, publish`; o `editor` tem `read, create` (`packages/auth/src/rbac.ts`).
