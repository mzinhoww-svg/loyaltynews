# Publicação e regras

## 1. Flags em produção (DP-115, DP-116 e decisões do Founder de 05/12/2026)

As flags vêm de `packages/contracts/src/flags.ts`. Em produção, uma flag liga **só por commit** (`PRODUCTION_FLAGS_ON`), e `LN_FLAGS_ON` é proibida (`resolveFlags`). O `/api/health` mostra os nomes das flags ligadas.

| Flag | Produção | Decisão | Efeito real no código |
|---|---|---|---|
| `portalFormularios` | ligada | DP-57 | formulário de proposta |
| `publicacaoPortal` | ligada | DP-76 | o Studio publica (MFA, `materias:publish`, recibo); também exigida pelas rotas de serviço da Fábrica |
| `editorialCollector` | ligada | DP-115 | coleta da Fábrica autônoma (com o autopiloto ligado, a coleta contínua avulsa fica desligada) |
| `editorialPipeline` | ligada | DP-115 | pipeline da Fábrica autônoma no worker (`apps/workers/src/editorial-autopilot.ts`) |
| `modelosHabilitados` | ligada | DP-115 | chamadas reais de modelo; a política de produção tem `rules.production_enabled=true` (`packages/modelops/fixtures/model.policy.producao-fabrica-v1.json`) |
| `publicacaoAutonoma` | ligada | DP-115 | publicação da Fábrica sem revisão humana quando todas as regras passam, pelas rotas `/api/servico/fabrica/...` (não libera a rota do Studio) |
| `instagram` | ligada | DP-115 | pacote Instagram; o post só sai se `MLABS_INSTAGRAM_PROFILE_ID` estiver definido (ver `mlabs-e-redes.md`) |
| `linkedin` | ligada | DP-115 (canal escolhido pelo Founder em 05/12/2026) | post automático na página Loyalty News via mLabs, só `channels: ['linkedin']` |
| `rotulagemIa` | **desligada** | decisão do Founder de 05/12/2026 | sem rótulo de IA em nenhuma superfície voltada ao leitor (ver §4) |
| `openbotDispatch` | desligada | DP-41, só staging | OpenBot sem tarefas em produção |
| `linkedinPublicacao`, `theLoyal`, `adServerVendas`, `intelligencePessoas`, `rituais`, `analytics`, `planosPagos`, `retargeting`, `portalMarketData`, `portalPodcast`, `leitorViaProvedor` | desligadas | — | — |

## 2. Fluxo da Fábrica autônoma (como roda em produção)

```
fontes habilitadas (Studio) ∩ allowlist do coletor (commit)
  → worker ln-prod-workers, rodada a cada LN_FACTORY_INTERVAL_MIN (padrão 120 min), trava consultiva entre instâncias
  → coleta → triagem e contexto (claude-haiku-5-5) → redação (claude-sonnet-5-5)
  → checagem de fatos e revisão (claude-opus-5-5: modelo diferente do redator, DP-116) → todos os claims 'pass'
  → status 'aprovado' com rascunho, evidências e checagem
  → publishApproved com a porta de serviço: gate refeito
      → POST /api/servico/fabrica/materias/{id}/recibos     (o servidor refaz o gate antes de emitir o recibo)
      → POST /api/servico/fabrica/materias/{id}/publicacao  (confere o hash do recibo)
  → articles 'publicado' + audit_log + outbox 'article.published' (uma transação)
  → LinkedIn via mLabs (packages/growth/src/pipeline/linkedin-autopost.ts) e fila 'entidades' → Intelligence
  → registro da rodada na trilha editorial (factory.autopilot.run) → GET /api/status/fabrica
```

Controles do worker: `LN_FACTORY_PAUSED`, `LN_FACTORY_MAX_DAILY`, `LN_FACTORY_MAX_DAILY_ATTEMPTS`, `LN_FACTORY_INTERVAL_MIN` (§5). Sem `ANTHROPIC_API_KEY` o worker registra `no_provider` e não redige. O despacho ao OpenBot continua desligado em produção (L-05).

## 3. Regras que precisam passar antes de publicar

`publishApproved` (`packages/editorial/src/factory/publish.ts`), as rotas de serviço (`apps/web/app/api/_lib/editorial/servico-fabrica.ts`) e `registerPublication` (`apps/web/app/api/_lib/editorial/publication.ts`) aplicam estas regras:

| Regra | Onde | Falha |
|---|---|---|
| Não é conteúdo simulado (marcador `SIMULADO`) | `isSimulatedContent`, `packages/editorial/src/rules/rules.ts` | `simulated_content` |
| Regras determinísticas: assinatura, sem reportagem inventada, confiança da evidência, claims com número igual à fonte, corpo ancorado, originalidade (sequência de até 8 palavras e razão de 0,3), ancoragem, rótulo autoral, atribuição "Fontes:", imagem com base de direito ou ilustração revisada, campos publicáveis (resumo de até 300 caracteres, slug, classe pública, sem patrocínio), avisos e tom | `runDeterministicChecks`, `rules.ts` | `gate_failed` com os códigos |
| Checagem de fatos independente: todos os claims com veredito `pass`, feita por **modelo diferente** do que redigiu (DP-116; mesmo provedor é aceito, mesmo modelo não) | `packages/editorial/src/rules/independence.ts`, `publish.ts`, `servico-fabrica.ts` | `gate_failed` |
| Recibo com o sha256 do rascunho aprovado, emitido para a versão atual, com identidade `portal` | `publication.ts` | `RECEIPT_*` (409) |
| A publicação aparece confirmada no registro com o mesmo hash | `publish.ts` | `not_confirmed` (a rodada para) |
| Ilustração conceitual: URL, texto alternativo sem citar IA, registro do prompt e **revisão humana dos limites** (`humanReview.limitsConfirmed`) | `checkImage`, `rules.ts` | `illustration_needs_human_review` (L-08) |

## 4. Sem rótulo de IA (decisão do Founder, 05/12/2026)

O Founder decidiu que **não há rótulo de IA e não há menção a IA em nenhum texto voltado ao leitor**: página da matéria, API pública, sitemap, feeds e posts nas redes. `rotulagemIa` fica desligada em produção e fora de `PRODUCTION_FLAGS_ON` (comentário da DP-115 em `packages/contracts/src/flags.ts`).

| Superfície | Estado |
|---|---|
| Imagem no portal e no pacote social | rótulo `ILLUSTRATION_LABEL` ("Ilustração conceitual"), porque `rotulagemIa` está desligada (`imageLabel`, `packages/contracts/src/editorial.ts`) |
| Texto da matéria | sem rótulo de origem; assinatura editorial normal |
| Texto alternativo da ilustração | não pode citar IA, modelo nem ferramenta (`checkImage`) |
| Testes que protegem a regra | `apps/web/e2e/portal/api.spec.ts` (D09: nada sobre IA, modelo ou ferramenta na página nem no alt) |

Regra para o OpenBot: nada que ele escreva para o leitor (textos de post, respostas públicas, notas de correção) pode mencionar IA, modelo, prompt ou ferramenta. Os registros internos (recibo, trilha editorial, Studio) continuam guardando o modelo redator e o checador.

## 5. Tetos diários e kill switches

Os tetos e pausas existem e são lidos a cada rodada, no ambiente do `ln-prod-workers`:

| Variável | Padrão | Efeito | Onde |
|---|---|---|---|
| `LN_FACTORY_PAUSED=1` | desligada | a rodada da Fábrica não roda (registra `factory.autopilot.skip` com motivo `pausada`; `/api/status/fabrica` mostra `pausada`) | `apps/workers/src/editorial-autopilot.ts` |
| `LN_FACTORY_MAX_DAILY` | 4 | teto de publicações por dia de São Paulo, contado no banco | idem |
| `LN_FACTORY_MAX_DAILY_ATTEMPTS` | 3 × o teto | teto de matérias que entram no pipeline (gastam modelo) por dia | idem |
| `LN_FACTORY_INTERVAL_MIN` | 120 | intervalo entre rodadas (`LN_FACTORY_FIRST_DELAY_MIN`, padrão 10, é a espera depois da subida) | idem |
| `LN_SOCIAL_PAUSED=1` | desligada | nenhum post sai nas redes | `packages/growth/src/pipeline/linkedin-autopost.ts` |
| `LN_SOCIAL_MAX_DAILY` | 3 | teto de posts por canal por dia de São Paulo | idem |

Para pausar, use exatamente `1` (a Fábrica também aceita `true`). Na Fábrica, um teto ou intervalo que não seja inteiro ≥ 0 é erro de configuração (a leitura recusa, não cai num valor maior); `LN_FACTORY_MAX_DAILY=0` não publica nada. Nas redes, `LN_SOCIAL_MAX_DAILY` inválido cai no padrão 3. O teto mensal de US$ 150 é **único** para modelops e OpenBot (`operacao-e-recuperacao.md` §3).

Outras formas de parar:

| Como parar | Efeito | Quem pode |
|---|---|---|
| Kill switch global: `POST /api/studio/orcamento/kill-switch` `{escopo:'global', acionar:true, motivo}` | grava em `budget_kill_switch`; o gateway de modelos recusa chamadas (`kill_switch`) e as rotas do OpenBot respondem 423 `KILL_SWITCH` | admin (`orcamento:update`) com MFA |
| Kill switch de uma rota: `escopo:'route:openbot'` (ou outra rota do gateway) | para só aquela rota | idem |
| `node dist/budget-cli.js kill on "<motivo>" --actor <id> [--route <nome>]` | mesmo efeito, sem a web | quem tem as credenciais do banco |
| Desabilitar fonte: `POST /api/studio/editorial/sources/:id/enabled` `{enabled:false}` | a coleta para de ler a fonte já na próxima | admin, editor-chefe ou revisor |
| Parar a app de workers na Vertra (`stop_app`) | para coleta, entidades, retenções e batimento | quem tem a chave Vertra |
| Desligar a flag por commit e fazer deploy | permanente | Claude Code, com decisão registrada |

## 6. Allowlist de fontes (processo)

1. **Trava do código:** `packages/editorial/src/collector/allowlist.ts` lista o que a coleta contínua pode ler. Hoje vale a decisão DP-103, com 5 fontes e no máximo 6 requisições por hora cada: `abemf`, `camara-noticias`, `procon-sp`, `passageiro-de-primeira` e `mestre-das-milhas`; `appliesTo: ['coleta_continua']`. Mudar a lista exige commit revisado que cite uma decisão existente em `governance/decisions.yaml`.
2. **Revisão no Studio:** `POST /api/studio/editorial/sources/:id/review` (papéis `admin`, `editor_chefe`, `revisor`). O revisor precisa ser diferente do pesquisador. Para aprovar, a URL tem de estar verificada, o `robots.txt` conferido e não pode haver paywall. Fonte "via provedor" precisa citar DP-31 ou DP-32 (`packages/editorial/src/api/source-handlers.ts:88`).
3. **Habilitação:** `POST .../sources/:id/enabled` (habilitar: `admin` ou `editor_chefe`; desabilitar: esses dois mais `revisor`).
4. A coleta só lê uma fonte que esteja ao mesmo tempo no cadastro, habilitada e na allowlist.

## 7. Correção, despublicação e retirada

| Situação | Como fazer | Permissão |
|---|---|---|
| Despublicar matéria | Studio: `/studio/publicacoes/{id}`; ou `POST /api/materias/{id}/transicao` `{para:'despublicado', nota, versaoEsperada}` (transições em `packages/contracts/src/workflow-editorial.ts`: `publicado → despublicado\|corrigido`) | `materias:publish` (admin, editor-chefe), MFA |
| Corrigir matéria da Fábrica | abrir o caso em `POST /api/studio/editorial/corrections` → `triage` → nova checagem e recibo → `POST .../articles/{id}/publication` com `correcao` → `publish-notice` → `reconcile-social` → `entities-rebuilt` → `close` | `materias:transition` e `materias:publish` |
| Corrigir matéria do CMS | `PATCH /api/materias/{id}` com `casoCorrecaoId`; descartar a revisão com `DELETE /api/materias/{id}/correcao` | `materias:update` e `materias:transition` |
| Direito de resposta (público) | `POST /api/editorial/right-of-reply` | público, com limite |
| Retirar item coletado (ainda sem matéria) | Studio: `/studio/fontes/retirada` (`POST /api/studio/editorial/collected/withdraw`, simulação e retirada com motivo, auditada); ou `editorial-withdraw` (seção 4 de `rotinas-e-workflows.md`) | Studio: admin ou editor-chefe com MFA; comando: operador com acesso ao banco |
| Pedido do titular (pessoas no Intelligence) | `POST /api/publico/correcoes` → fila em `/api/studio/correcoes/*` | `titular` (editor-chefe, admin) |
