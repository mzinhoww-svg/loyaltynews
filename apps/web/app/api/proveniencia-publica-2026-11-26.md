# Proveniência pública unificada — matérias, home e eventos

Data: 2026-11-26
Base: `1a5b29a5` (F1 do Data Engineer: fontes públicas sem `sourceId`/`sha256`)
Branch: `ft/prov-publica-unificada` (worktree `code/wt-prov-unif`) — sem push, sem merge, sem deploy.

Este commit substitui `ee5b7c88` e `1bc60244` num só, e o parecer de `ee5b7c88` fica substituído pelo
parecer sobre este SHA.

## Contrato público

`fontes[]` em QUALQUER rota pública (matérias, home, agenda, Intelligence) tem exatamente:

```json
{ "nome": "…", "url": "…", "capturadoEm": "…" }
```

- Sem `sourceId`, `sha256`, `data` ou `coletadoEm` dentro de `fontes[]`.
- Em matéria: `nome` = `sources.nome` ou, quando os termos da fonte exigem, a assinatura pelo endereço (`_lib/atribuicao.ts`, 28/11), `url` = URL da evidência, `capturadoEm` = captura da evidência. A autoria não é campo da API: o portal a lê do bloco "Fontes:" da matéria.
- Em evento: `nome` = host da `fonteUrl` (a agenda não tem vínculo com o registro de fontes nem coluna de
  nome), `url` = `fonteUrl`, `capturadoEm` = `null` (a agenda não registra captura).
- Em Intelligence: `nome`/`url`/`capturadoEm` vêm de `intelligence.evidence` (`source_name`, `source_url`,
  `retrieved_at`); o campo legado `fonte` continua com `coletadoEm`.

Cada item de matéria traz também `dataPublicacao` (=`articles.publicadoEm`) e `dataValidacao` (captura
mais recente entre as fontes citadas). Cada item de evento traz `dataPublicacao` e `dataValidacao` iguais
ao carimbo de aprovação (`moderadoEm`, ou `criadoEm` no evento interno).

## Fail-closed

- Matéria: só sai com fonte NOMEADA (`article_sources` → `evidences` → `sources.nome` não vazio) e
  `publicadoEm`. Vale para lista, `total`, home resolvida (`/api/publico/site`) e detalhe (404).
- Evento: aprovado sem `fonteUrl` http(s) válida sai da lista e o detalhe dá 404; a home também filtra.
- Nenhum payload público carrega `excerpt`/`trecho`.

## Testes

- `apps/web/app/api/publico/materias/fontes-publicas.test.ts` — chaves exatas de `fontes[]` na resposta
  real + controle negativo (a projeção remove `sourceId`/`sha256` e o verificador acusaria o objeto cru).
- `apps/web/app/api/materias/proveniencia-publica.test.ts` — lista/detalhe com proveniência, sem fonte
  nomeada fora e 404, remoção da fonte derruba o item na hora, 0 excerpt.
- `apps/web/app/api/agenda/proveniencia-publica.test.ts` — evento com fonte, evento com `fonteUrl`
  inválida fora e 404, perda da fonte derruba o item, 0 excerpt.
- `apps/web/app/api/site/site.test.ts` — chaves exatas do cartão da home e do evento da home; a lista e a
  home usam o mesmo cartão.

## Limitações

- A agenda continua sem nome editorial de fonte; o host é a identificação disponível. Para nome de
  verdade é preciso vincular `agenda_events` ao registro de fontes (migração + cadastro).
- Eventos não têm data de captura; `capturadoEm` é `null` por honestidade.
- Não foi rodada a bateria completa do monorepo nem e2e; a lista de arquivos rodados está no relato.
