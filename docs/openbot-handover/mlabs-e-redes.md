# mLabs, Instagram e LinkedIn

Código em `packages/growth` e `apps/web/app/api/_lib/social`.

## 1. O que existe

| Peça | Estado | Arquivo |
|---|---|---|
| Pacote LinkedIn (texto, link e UTM) | construído | `packages/growth/src/package/linkedin.ts` |
| Pacote Instagram (legenda de até 2.200 caracteres, sem link obrigatório) | construído; com a flag `instagram` ligada, o pacote é gerado | `packages/growth/src/package/instagram.ts`, `dashboard/handlers.ts:91` |
| Cards e PNG (Creative studio) | construído; o Studio diz "Nada publica" | `apps/web/app/api/studio/creative/**`, `packages/growth/src/creative/*` |
| Publicador `publisher_social` | **no web, só o modo `simulated`**: os recibos saem como `SIM-…` e nada vai ao mLabs. Não há caminho de configuração para o modo real | `apps/web/app/api/_lib/social/index.ts` (`createSocialPublisher({ mode: 'simulated' })`) |
| Adaptador real do mLabs | existe no pacote; exige a identidade `publisher_social`, a flag do canal, `LIVE_ACK = 'I_UNDERSTAND_THIS_PUBLISHES_FOR_REAL'` e a capability de escrita; ninguém o instancia em produção | `packages/growth/src/mlabs/live.ts`, `live-adapter.internal.ts`, `write-gate.internal.ts` |
| Pipeline de rascunho LinkedIn (matéria publicada → rascunho no mLabs, com upload de imagem) | existe no pacote; não é chamado por nenhum app | `packages/growth/src/pipeline/linkedin-draft.ts`, `raster-upload.ts` (tabela `growth_media_uploads`) |
| Métricas (só leitura) | ativas quando `MLABS_MCP_TOKEN` existe; o transporte só deixa passar `READ_ONLY_TOOLS`, e escrita lança erro antes da rede | `apps/web/app/api/_lib/social/metrics.ts`, `packages/growth/src/mlabs/port.ts` |
| Job BullMQ de pacote social | escrito no pacote; a fila `social` está **off** | `packages/growth/src/jobs/social-package.job.ts`, `apps/workers/src/queues.ts` |
| Publicação automática no Instagram | **não existe no commit base** | — (L-06) |

Ferramentas mLabs de escrita que o pacote conhece (`WRITE_TOOLS`): `create_post`, `update_post`, `delete_post`, `delete_published_post`, `bulk_delete_posts`, `restore_posts`, `toggle_post_status` e `upload_media`. As de leitura (`READ_ONLY_TOOLS`) incluem `list_channels`, `get_channel`, `list_profiles`, `get_profile`, `list_profile_groups`, `get_post_limits`, `list_templates` e `list_metrics`, entre outras.

## 2. Flags e variáveis

| Item | Valor | Fonte |
|---|---|---|
| `instagram` | ligada em produção (DP-115) | `packages/contracts/src/flags.ts` |
| `linkedinPublicacao` | desligada, sem `FLAG_RELEASES` | idem |
| `theLoyal` | desligada | idem |
| Mapeamento para o Growth | `growth_instagram_enabled`, `growth_linkedin_live` e `growth_the_loyal_enabled` (`growthFlagsFrom`). Também existe `GROWTH_FLAG_<NOME>=1` em `flagsFromEnv`, que o web não usa (o web usa `growthFlagsFrom(c.deps.flags)`) | `packages/growth/src/flags.ts` |
| `MLABS_MCP_TOKEN` (segredo), `MLABS_MCP_URL` (padrão `https://mcp.mlabs.io/mcp`), `MLABS_PROFILE_ID`, `MLABS_CHANNEL_ID` | métricas | `apps/web/app/api/_lib/social/metrics.ts`, `infra/vertra/env-contract.json` |

O próprio código registra como **não verificado** se o mLabs aceita token estático de servidor. A conexão do OpenBot ao mLabs usa login interativo (`metrics.ts`).

## 3. Tetos

A DP-115 cita `LN_SOCIAL_MAX_DAILY`, que **não existe no código**. O pacote não tem teto diário de posts. A ferramenta `get_post_limits` do mLabs está na lista de leitura, mas nenhum código a usa para limitar (L-01, L-06).

## 4. Como pausar

| Situação | Ação |
|---|---|
| Hoje (só simulado) | Nada publica de verdade. Para cortar as métricas, remover `MLABS_MCP_TOKEN` do ambiente: sem token o resumo fica "não configurada" |
| Post publicado por fora (OpenBot ou pessoa direto no mLabs) | Usar o próprio mLabs: `toggle_post_status`, `delete_post` ou `delete_published_post`. Fazer isso fora do LN não deixa trilha no LN; registrar no caso de correção (`reconcile-social`) |
| Depois de existir a publicação automática | `LN_SOCIAL_PAUSED` (a construir, L-01) e o kill switch global de modelos para a geração de texto |
| Corrigir matéria com post social | `POST /api/studio/editorial/corrections/:id/reconcile-social` faz parte do fechamento do caso |

## 5. Rotas do Studio (sessão com MFA)

`GET /api/studio/social/{summary,queue,packages/:id,receipts,audit}`, `POST /api/studio/social/packages` (`social:create`) e `POST /api/studio/social/packages/:id/publish-simulated` (`social:publish`). O papel `editor_chefe` tem `social: read, create, publish`; o `editor` tem `read, create` (`packages/auth/src/rbac.ts`).
