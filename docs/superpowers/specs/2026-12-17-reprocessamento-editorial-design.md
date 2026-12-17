# Reprocessamento editorial e recuperação de barradas (17/12/2026)

Pedido do proprietário ("PROMPT MASTER — reprocessamento editorial, recuperação de notícias rejeitadas e expansão da captura").
Decidido de forma autônoma, pela regra do proprietário de 17/12: não perguntar, decidir com brainstorming, planejar e executar.

## Diagnóstico (fase zero)
- **Fluxo:** coleta (feed, sitemap ou provedor de leitura) → normalização em `Evidence` → dedupe → filtros sem modelo → triagem (Haiku) → contexto → redação (Sonnet) → checagem de fatos por outro provedor → revisão final (Opus) → recibo → publicação. Tudo em `packages/editorial/src/factory/run.ts` e `apps/workers/src/editorial-autopilot.ts`.
- **Filtros sem modelo e motivos gravados:** `stale_source` (mais de 7 dias), `off_topic` (DP-117), `needs_primary_anchor` (blog sem fonte oficial, DP-29/59), `not_relevant` (triagem), `duplicate`, e as falhas técnicas `budget_blocked`, `max_attempts` e `invalid_model_output`.
- **Onde ficam as barradas:** `editorial_article`, com status `bloqueado`, a evidência original (título, link, fonte, datas, texto saneado), os bloqueios e os achados. Também há uma linha em `editorial_audit` (somente-acréscimo). Nada foi apagado.
- **Lacunas:** não havia nota, editoria secundária, tags nem fila de revisão das barradas. O único reprocessamento existente era por matéria e recusava bloqueio editorial.
- **Limite real:** orçamento de modelo de US$ 50 por mês, com 80% usado em 17/12. Uma reavaliação por modelo de milhares de barradas não cabe.

## Abordagens consideradas
1. **Reavaliar todas as barradas com o modelo (Haiku).** É mais fina, mas o custo é proporcional ao estoque, estoura o orçamento e não é auditável critério a critério. Descartada.
2. **Nota determinística mais fila humana, com a Fábrica de sempre para as aprovadas (escolhida).** Custo zero, justificativa por critério e nada publicado sem passar pela triagem, pela checagem de fatos e pela revisão.
3. **Afrouxar os filtros (idade, âncora) na rodada.** Mudaria a regra de produção sem passar por decisão humana caso a caso, contra a regra de ouro. Descartada.

## Desenho
- **Nota** (`packages/editorial/src/rules/nota-editorial.ts`, versão `reavaliacao-1.0`):
  - Pesos: fidelidade 30, editorias 20, impacto 20, novidade 15, Brasil 10, fonte 5.
  - Faixas: 80+ alta, 60–79 relevante, 40–59 monitoramento, 0–39 descarte.
  - Cada item recebe uma editoria principal, até 2 secundárias, tags, empresas, país, segmento e tipo de oportunidade.
  - Falta de palavra de fidelidade, origem no exterior ou fonte não especializada só tiram pontos do critério respectivo.
  - Texto curto ou lido pelo provedor gera nota **provisória**. Item com mais de 7 dias é marcado **antigo**. Nenhum dos dois vai direto para a reentrada.
- **Armazenamento** (migração 0062), em duas tabelas somente-acréscimo:
  - `editorial_reavaliacao`: uma linha por matéria e versão do classificador, com a decisão original guardada em `record.original`.
  - `editorial_reavaliacao_decisao`: as decisões; vale a mais recente.
  - `editorial_article` não muda.
- **Worker** (`apps/workers/src/reavaliacao-editorial.ts`):
  - Roda na subida e a cada 6 h.
  - Lê em páginas de 50 e é idempotente.
  - Usa trava consultiva.
  - `LN_REAVALIACAO_EDITORIAL=off` desliga.
- **Studio** (`/studio/cms/reavaliacao`):
  - Indicadores por faixa, motivo original, editoria, fonte e decisão.
  - Filtros.
  - Ações em lote: aprovar, monitorar e recusar. Cada uma é auditada em `editorial_audit` com a ação `editorial.reavaliacao.decisao`.
- **Reentrada:**
  - Antes de cada rodada, a Fábrica pega até `LN_REENTRADA_POR_RODADA` aprovadas (padrão 3; 0 desliga) e as coloca na frente da fila, ocupando vaga do teto diário.
  - Elas pulam só os filtros sem modelo que a decisão humana substitui.
  - Triagem, checagem e revisão rodam normalmente.
  - Um blog sem página oficial ganha o aviso `blog_unconfirmed`.
  - Ao fim da rodada grava-se `reentrou` (ou `reentrada_falhou`).

## Fora deste passo
- **Captura:** já ampliada no PR 255, só por meios autorizados (feed, sitemap e provedor que respeita robots). Itaú e Santander RI (403), Finsiders e TI Inside (o robots veda bots de IA) e Exame (paywall) ficam fora por decisão.
- **Recalibrar a nota:** depende das marcações do proprietário na planilha `fontes-e-itens-2026-12-17.xlsx`. Uma nova versão do classificador grava novas linhas sem apagar as antigas.
- **Fila BullMQ:** não foi criada fila nova (ADR-002, "não crie um segundo pipeline"). A reentrada usa a rodada existente, com o teto e o orçamento dela.

## Rollback
- `LN_REAVALIACAO_EDITORIAL=off` desliga a reavaliação.
- `LN_REENTRADA_POR_RODADA=0` desliga a reentrada.
- As tabelas podem ser removidas pela migração de reversão `down/0062`, sem efeito em matérias ou no portal.
