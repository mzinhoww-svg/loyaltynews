# Plano · Fase 0 · Fundação (LoyaltyNews 2027)

16/12/2026 · lido na main `e9bb62a` e no site em produção. Nada foi alterado no código nem em produção.

## Entendimento
A Fase 0 cria a base para as fases 1 a 5 sem mudar o que o leitor faz hoje: mapa do código, medição de ponto de partida, camada de cor da LN sobre o estilo Mongarde, catálogo de componentes e o visual novo em cabeçalho, rodapé e card de notícia, com as mesmas rotas e o mesmo conteúdo.

## O que descobri no código (resumo do LN-0.01)
| Item | Hoje |
| --- | --- |
| Stack | Monorepo npm (Node 22, TypeScript). `apps/web` é **Next.js 16.4 (App Router)** + React 19.3: portal em `app/(portal)`, Studio em `app/studio`, API em `app/api`. `apps/workers` (BullMQ + Redis) faz coleta, Fábrica e motor do Intelligence. Pacotes por frente em `packages/*`. |
| Banco | Postgres com **Drizzle 0.45** (`packages/db`, migrações numeradas; a última é 0055). Não há CMS externo: o CMS é o próprio Studio. |
| Renderização | Páginas do portal em grande parte `force-dynamic` (lidas a cada pedido); o Market Data lê a API pública por dentro do servidor. |
| Autenticação | **better-auth 1.7** (`packages/auth`), só para a equipe do Studio, com papéis e permissões por módulo. Não existe conta de leitor. |
| Estilos | CSS puro com tokens `--ln-*` (`packages/ui/src/tokens/tokens.css`, primária #153C3C). Sem Tailwind. Componentes do portal em `packages/ui` (Header, Footer, ArticleCard, Button, EmptyState, Pagination...). |
| Estilo Mongarde | Só no Studio (PR 205): `app/studio/mongarde.css` redefine os tokens dentro de `.studio`, com `data-estilo="mongarde"`, tema escuro por `data-studio-tema="dark"`, crédito e `LICENSE-ZapFlow.txt` já no lugar. Portal intocado. |
| Fontes | Inter variável no site todo; **Plus Jakarta Sans** variável já auto-hospedada, mas carregada só no Studio. |
| Ícones | Sem `lucide-react`: o Studio usa desenhos do Lucide copiados em `Icone.tsx` (50 ícones, licença ISC). |
| Testes | Vitest com ~5.100 casos (PGlite para banco), Playwright com `@axe-core/playwright` para e2e do Studio e do portal. 8 e2e do Studio já falham na main. |
| CI/CD | `ln-ci.yml` existe mas está **desligada** (variável `LN_ACTIONS_ENABLED`): PRs entram sem testes. Deploy na Vertra (web e worker separados). |
| Flags | `packages/contracts/src/flags.ts`, ligadas em produção só por commit e com DP registrada. Já serve para o LN-0.15, sem mecanismo novo. |
| Analytics | GA4 com consentimento + medição própria sem cookie (`analytics_page_views`). |
| Newsletter | The Loyal com inscrição aberta (`newsletter_subscribers`), **sem envio** (envio desligado até decisão sua). |

## Market Data hoje (LN-0.02)
- Rota real: **`/indicadores`** (menu "Market Data"), ligada em produção pela flag `portalMarketData` desde 08/12.
- Mostra: "No ar agora" (transferências bonificadas vigentes, por par, com bônus, média de 12 meses, selo "Bom momento / Na média / Pode valer esperar" e data), filtro "Por programa" (14 programas), e subpáginas: `/indicadores/transferencias` (histórico por par, mapa de parcerias, próximo bônus provável), `/indicadores/milheiro`, `/indicadores/cartoes`, `/indicadores/programas/<programa>` e `/indicadores/metodologia`.
- Origem dos dados: **motor do Intelligence** no worker. Coleta campanhas de fontes do mercado (tabela `loyalty_campaigns`), calcula fotos diárias (`intel_snapshots`: histórico de pares, mapa de parcerias, índice), paridades conferidas (`transfer_parities`) e o benchmark curado de cartões (`card_benchmarks`). Cada número já sai com fonte e data.
- Consequência para o plano: boa parte da **Fase 2 (calendário de campanhas, previsão)** já existe em forma de dados; `/campanhas` deve nascer em cima de `loyalty_campaigns` e não de uma tabela nova paralela. E `/indicadores/programas/<programa>` é a semente de `/programas/<slug>`.
- Recomendação (decisão sua, na Fase 1): **manter `/indicadores` como está** e fazer `/programas` e `/campanhas` lerem a mesma base, ligando as páginas entre si. Redirecionar só `/indicadores/programas/<x>` → `/programas/<slug>` (301) quando a página nova estiver pronta.

## Tarefas
| ID | Tarefa | Arquivos prováveis | Tam. | Risco |
| --- | --- | --- | --- | --- |
| LN-0.01 | Mapa do repositório (versão completa do resumo acima) | `docs/ln-2027/relatorios/fase-0-mapa.md` | P | — |
| LN-0.02 | Relatório do Market Data | `fase-0-mapa.md` | P | — |
| LN-0.03 | Inventário de tokens: Studio (mongarde.css) x portal (tokens.css) x `tema-ln.css` do pacote | `fase-0-tokens.md` | P | ver pergunta 1 |
| LN-0.04 | Base de Lighthouse + axe: home, editoria, notícia, /agenda, /indicadores, /busca, celular e desktop | `fase-0-base.md` + JSON | M | ver bloqueio 1 |
| LN-0.05 | Inventário de rotas, sitemap, canônicas, redirects e schema.org; checar conflito com /programas, /campanhas, /webinars, /pro, /conta | `fase-0-rotas.md` | P | Já existe módulo **Campanhas** no Studio (campanhas comerciais de anúncio). O módulo novo de campanhas de fidelidade precisa de outro nome no Studio (proposta: "Campanhas de programas") |
| LN-0.06 | Plus Jakarta Sans também no portal (mesmo arquivo, `display: optional`, sem preload) e ícones | `app/layout.tsx`, `packages/ui` | P | CLS: medir antes/depois |
| LN-0.07 | Camada `data-estilo="ln"` (arquivo `estilo-ln.css`) sobre o Mongarde, troca só ação, acento e foco | `app/studio/estilo-ln.css`, `packages/ui/src/styles` | M | ver pergunta 1 |
| LN-0.08 | Tema claro/escuro no portal, aplicado antes da pintura (script inline), com botão que salva a escolha | `(portal)/layout.tsx`, `SiteHeader.tsx` | M | piscar de tema; cache |
| LN-0.09 | Teste de contraste dos pares de tokens nos dois temas (vitest, falha abaixo de 4,5:1 / 3:1) | `packages/ui/src/__tests__/contraste.test.ts` | P | — |
| LN-0.10 | Catálogo em `/studio/catalogo` (protegido), dois temas, todos os estados | `app/studio/(protegido)/catalogo` | M | — |
| LN-0.11a–l | Componentes base em `packages/ui` (Botao, Chip, Segmentado, Selo, StatusCampanha, SeloLogo, Indicador, Painel, vazio/skeleton/erro, AvisoFlutuante, Janela/Gaveta, campos) | `packages/ui/src/components/ln/*` | G | volume; 3 PRs (a–d, e–h, i–l) |
| LN-0.12 | Cabeçalho público novo; itens Programas/Campanhas atrás de flag | `packages/ui/Header.tsx`, `SiteHeader.tsx` | M | SEO e teclado |
| LN-0.13 | Rodapé novo, mesmo conteúdo | `packages/ui/Footer.tsx` | P | — |
| LN-0.14 | Card de notícia em 3 variações na home e editorias, sem mudar ordem nem conteúdo | `ArticleCard.tsx`, `(portal)/page.tsx` | M | LCP da home |
| LN-0.15 | Flags `programas`, `campanhasPortal`, `contaLeitor`, `newsletterPro`, `patrocinio`, `lnPro` no mecanismo atual, todas desligadas | `packages/contracts/src/flags.ts` | P | — |
| LN-0.16 | Testes de base: componente (vitest), axe e capturas Playwright em 360/768/1440 x claro/escuro | `apps/web/e2e/ln-2027/*` | M | CI desligada (pergunta 3) |
| LN-0.17 | Relatório da Fase 0 | `docs/ln-2027/relatorios/fase-0.md` | P | — |

## Modelo de dados
Nenhuma tabela nova na Fase 0. Só flags novas, todas desligadas.

## Telas
Sem tela nova para o leitor. Muda o visual de cabeçalho, rodapé e card de notícia (mesmas rotas e conteúdo). Tela interna nova: catálogo no Studio. Cada uma terá o breve de UX de 5 linhas no PR.

## Dependências novas
- **`lucide-react`**: proposta é **não adicionar**. O Studio já copia os desenhos do Lucide em `Icone.tsx` (sem custo de pacote). Mudo isso para um componente `Icone` compartilhado em `packages/ui` com os mesmos desenhos. Se preferir o pacote oficial, custa ~1 dependência e ajuste de tree-shaking.
- Lighthouse como devDependency só para a medição local (não vai para o pacote do site).

## Testes
Contraste (unitário), componentes (vitest + testing do React já usado no repo), axe sem violação séria em cada tela tocada, capturas Playwright 360/768/1440 nos dois temas, antes/depois dos dashboards do Studio (devem ficar iguais) e da home.

## Branch e PRs
Branch `fase-0-fundacao` a partir da main, como você pediu, com PRs pequenos em rascunho por tarefa ou grupo. Nada vai direto para a main e nada é mesclado sem o seu OK.

## Perguntas para você antes de começar
1. **Cor do Studio.** Os dashboards hoje usam ação **preta** (#111318) e acento **coral** (#EF5A3C), cores originais do Mongarde, não as da LN. O prompt diz que "valem os dos dashboards" e também que as funções novas usam as cores da LN. Proposta: a camada `data-estilo="ln"` vale para o portal e para as telas novas; os dashboards atuais só passam para o verde LN se você aprovar depois de ver as capturas lado a lado.
2. **Pacote no repositório.** O repositório é **público**. Proponho versionar em `docs/ln-2027/` só o prompt, as fases, o design e os modelos de dados; o benchmark, o aprofundamento B2B e as prévias de 5 MB ficam fora (ficam na pasta do projeto). Ok?
3. **CI.** O critério "falhar o PR em violação séria de acessibilidade" exige CI ligada, e ela está desligada de propósito. Proposta: um job novo só de acessibilidade e capturas, que roda e comenta mas não bloqueia, até você decidir.

## Bloqueios
1. **Medição em produção:** este ambiente de nuvem não alcança loyaltynews.com.br e o PageSpeed sem chave responde 429. Vou medir pelo navegador do app no seu computador (PageSpeed Insights) e repetir a medição com o build local para comparar antes/depois. Se quiser números de campo, uma chave grátis da API do PageSpeed resolve.
