# Estado em 11/12/2026 e transferência ao time do OpenBot

Complementa o pacote de 06/12/2026. Tudo aqui foi conferido no código (`origin/main`) e, onde diz "em produção", no log do `ln-prod-workers`.

## 1. O que está no ar

| Peça | Estado | Onde ver |
|---|---|---|
| Portal | `www.loyaltynews.com.br`, indexado, publicando sozinho | app Vertra `ln-prod-web` |
| Fábrica editorial | roda dentro do worker a cada rodada: coleta, triagem (Haiku 5.5), redação (Sonnet 5.5), checagem e revisão (Opus 5.5), publicação, post no LinkedIn via mLabs | app Vertra `ln-prod-workers`; `apps/workers/src/editorial-autopilot.ts` |
| Motor do Intelligence | 9 tarefas no mesmo processo do worker (radar, campanhas, produtos, regras, regulatório, clientes, saúde) | log `[workers] [motor] ...` |
| Teto de modelos | US$ 150 por mês, único para modelops e OpenBot | `packages/modelops/fixtures/model.policy.producao-fabrica-v1.json`; Studio > FinOps |
| Staging | `ln-staging-web` e `ln-staging-workers`, sem modelo de IA | apps Vertra de staging |

## 2. O que mudou de 06/12 a 11/12

| PR | O que faz |
|---|---|
| #189 | Travas do worker em pool próprio de conexões (a Fábrica tinha parado em 08/12) |
| #190 | Um timeout numa publicação não derruba mais a rodada inteira |
| #191 | Caminho rápido: notícia de fidelidade vai primeiro e é publicada assim que aprovada |
| #192 | Estabilidade do worker: processo supervisor que religa o worker quando ele sai, vigia de memória (sai antes de estourar), papel do processo (`LN_WORKER_ROLE`), alarme de Fábrica parada configurável, CI ligado por padrão. Motivo: em 10/12 o worker morreu por falta de memória e a Vertra não o religou (ficou 12,5 h parado) |
| #193 | Sem teto de 10 blogs barrados sem fonte oficial por rodada |
| #194 | Formato da matéria pelo material: nota (1 a 2 min), notícia (2 a 3), explicativa (4 a 6) e especial (8 a 11), em vez de todas com ~2 min |
| #196 | Teto mensal de modelos de US$ 50 para US$ 150 (pedido do proprietário) |
| #197 | Pacote do web sem mapas de código (cabe no limite de 100 MB da Vertra) |
| #198 | A Fábrica junta fontes diferentes sobre o mesmo assunto numa matéria (até 4, também puxando matérias barradas na checagem nas últimas 72 h); a meta de palavras não passa do tamanho do material; aspas de fonte secundária pedem reescrita em vez de barrar; o log mostra formato, palavras, fontes e o motivo de cada bloqueio |
| Limpeza do Studio | Telas sem uso saem do menu (código fica); Auditoria lê a trilha real do banco; ModelOps e FinOps mostram a política de produção; textos e horários corrigidos (ver §6) |

## 3. Como ler o log da Fábrica

Uma linha por matéria, no log do `ln-prod-workers`:

```
[workers] fábrica autônoma: art_… fonte=panrotas status=aprovado publicação=published formato=noticia palavras=390 palavras_fonte=512 fontes=2 url=https://www.loyaltynews.com.br/noticia/…
[workers] fábrica autônoma: art_… fonte=… status=bloqueado publicação=not_attempted código=bloqueio:unsupported_claim achados=[veredito_fail:2;unsupported_metric:1] título="…" origem=https://…
```

- `status`: `aprovado` (publicada ou na fila de publicação), `bloqueado` (com `código=bloqueio:` e `achados=`), `em_checagem` (ainda no pipeline quando a rodada fechou; termina depois).
- Bloqueios mais comuns: `not_relevant` (fora do tema ou das editorias), `unanchored` (blog fora da lista autorizada sem página oficial), `unsupported_claim` (a checagem achou algo sem apoio na fonte; `achados=` diz o quê), `copy_literal`, `tone_lint`.
- Fim de rodada: linha `coleta fontes=… lidas=… novas=…` e contagens de itens antigos e fora das editorias.
- Saúde: `GET /api/status/fabrica` (pública, só códigos) e `GET /api/status/workers`.

## 4. Deploy

O deploy é feito por pacote pronto (prebuilt), sem build na Vertra:

1. Mesclar o PR na `main` com o CI verde (`checks` e `migrations`).
2. Rodar o workflow `worker-prebuilt.yml` (entradas: `commit`, `perfil=production`, `intelligence=alertas-releitura`) e, se o web mudou, `web-prebuilt.yml` (`commit`, `perfil=production`, `subdominio=loyaltynews`).
3. Definir `APP_COMMIT` no app, subir o ZIP pela API da Vertra e reiniciar o app, de preferência logo depois que uma rodada da Fábrica fechar.
4. Conferir no log: `guard-env OK`, `[supervisor] worker rodando como processo filho`, `fábrica autônoma ligada`, `vigia de memória ligado`.

Rollback: `operacao-e-recuperacao.md` §5. Migrações rodam na subida do worker (`migrações na subida`).

## 5. Acessos a transferir

Só os nomes; nenhum valor de segredo vai em documento ou chat.

| Acesso | Para quê | Hoje com |
|---|---|---|
| Repositório GitHub `mzinhoww-svg/loyaltynews` | código, PRs, workflows de pacote | proprietário |
| Vertra Cloud: `ln-prod-web`, `ln-prod-workers`, `ln-staging-web`, `ln-staging-workers` e o banco PostgreSQL | deploy, variáveis, logs, pausa da Fábrica | proprietário |
| Chave de API da Vertra (`VERTRA_API_KEY`) | upload de pacote e restart; opcional no web para o vigia que religa o worker | proprietário (gerada no painel da Vertra) |
| `ANTHROPIC_API_KEY` (worker) | modelos da Fábrica | proprietário |
| `MLABS_MCP_TOKEN` (worker) | post no LinkedIn | proprietário |
| `LN_FABRICA_SERVICE_TOKEN` (worker) e seu SHA-256 (web) | publicação pela rota de serviço | já configurado |
| `OPENBOT_HMAC_SECRET`, `LN_OPENBOT_STUDIO_HMAC_SECRET` | protocolo do OpenBot (hoje só no piloto de staging) | já configurado no staging |
| Usuários do Studio (papéis admin e editor-chefe, com MFA) | operação no Studio | criar um por pessoa do time |
| Domínio `loyaltynews.com.br` (DNS) | portal | proprietário |

Variáveis de operação do worker que o time vai usar: `LN_FACTORY_PAUSED=1` (pausa a Fábrica), `LN_SOCIAL_PAUSED=1` (pausa as redes), `LN_FACTORY_MAX_DAILY`, `LN_SOCIAL_MAX_DAILY`, `LN_WORKER_MEM_LIMIT_MB` (1024 hoje), `LN_WORKER_ROLE` (`completo`; `fabrica` e `motor` separam os dois num segundo app). No web: `LN_FACTORY_STALE_AFTER_MIN` (quanto tempo sem rodada vira alerta; padrão 5 h, sugerido 150 min) e, opcionais juntos, `VERTRA_API_KEY` e `LN_WORKER_APP_ID` (o web religa o worker parado, no máximo 6 vezes por dia).

## 6. Studio depois da limpeza

- **No menu:** CMS (lista e editor, para correções manuais), Banco de fontes, Publicações (o que a Fábrica pôs no ar), Agenda, Home e menus, SEO, Mídia, Redes sociais, Cards sociais, Radar e pedidos do titular, CRM, Inventário, Campanhas, ModelOps, FinOps, Auditoria.
- **Fora do menu, código mantido:** Editorias, Configurações e Permissões (sem tela pronta); Analytics, Organização, Reuniões e Decisões (voltam com as flags `analytics` e `rituais`); Piloto (só aparece onde `openbotDispatch` está ligada, hoje o staging); Entidades, Organogramas e Acompanhamento (flag `intelligenceDiretorio`, desligada desde 07/12). Para voltar uma tela retirada, apagar `retirado: true` em `apps/web/lib/studio/modules.ts`.
- **Não existe no Studio um painel próprio do OpenBot.** As telas do OpenBot são as do Piloto. Rotas sem tela: `GET /api/studio/agentes` (saúde, fila e custo do adaptador) e `POST /api/studio/openbot/pilot/resume`.

## 7. Em aberto

| Item | Quem decide |
|---|---|
| Subir para produção a limpeza do Studio (precisa de deploy do web) | proprietário |
| `LN_FACTORY_STALE_AFTER_MIN=150` e, se quiser, o vigia do worker no web | proprietário (variáveis na Vertra) |
| Separar o motor do Intelligence num segundo app (`LN_WORKER_ROLE=motor`) para isolar memória | proprietário (criar o app na Vertra) |
| OpenBot em produção (protocolo de pull, papel de serviço no Studio): `lacunas.md` L-04b e L-05 | proprietário e time do OpenBot |
| Tela para as Pautas autorais (hoje só rodam por linha de comando em modo simulado) | time do OpenBot |
