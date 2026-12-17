# Base de programas, segunda leva: plano

> Execução: superpowers:executing-plans, com pesquisa em agentes paralelos (superpowers:dispatching-parallel-agents), por pedido do dono.

**Objetivo:** acrescentar ~30 fichas de programas ao arquivo da carga do worker e publicar.
**Arquitetura:** só dados; o carregador `bootProgramas` (PR 229) cria na subida os slugs que ainda não existem.
**Desenho:** docs/superpowers/specs/2026-12-17-programas-segunda-leva-design.md

## Restrições globais
- Texto 100% da LN, sem trecho copiado; blog citado só no bloco de fontes (DP-128).
- Limites: resumo ≤280, nomeClube ≤80, acumulo/resgate ≤4000, validade ≤1000, observacoes ≤2000, mudança 10–300 caracteres, data AAAA-MM-DD ≥ 2022-01-01.
- `tipo` ∈ aerea, banco, coalizao, varejo, cashback, hotelaria, cartao, outro; `categoria` ∈ regras, parceiros, clube, validade, nome_marca, outro.
- Todo bloco preenchido tem ao menos uma fonte https; vazio = null (ou [] em niveis/parceiros).
- `motor` só com id do catálogo do Intelligence e sem repetir; `marca` só slug existente em ln_brands/kit de marcas, senão null.

## Pontos de revisão
1. Parceiro citado que não existe no arquivo: a carga ignora em silêncio; conferir que os principais existem.
2. Slug repetido entre lotes: o validador recusa o arquivo inteiro (nada sobe).
3. Fonte de blog no bloco de resumo sem página oficial: aceitar só se a oficial não existir.
4. Data de mudança sem o dia exato: não registrar a mudança (vai às observações sem data).
5. Programa encerrado (ex.: Iupp): ficha explica o estado atual, não o antigo.

### Tarefa 1: pesquisa em 5 lotes paralelos
Arquivos: /tmp/programas-v2/lote-N.json (array de programas no formato do arquivo).
- [ ] Despachar 5 agentes (aéreas estrangeiras A, aéreas estrangeiras B, hotéis, bancos e cartões, varejo/combustível/cashback).
- [ ] Conferir cada lote.

### Tarefa 2: juntar, validar e testar
Arquivos: modificar `apps/workers/data/programas.v1.json` (versao programas-v2); teste `apps/workers/src/programas-boot.test.ts`.
- [ ] Juntar lotes; `validarArquivoProgramas` sem problemas.
- [ ] Teste: arquivo empacotado com ≥ 30 programas e nenhum nome de blog fora das fontes.
- [ ] `npx vitest run apps/workers/src/programas-boot.test.ts` passa.
- [ ] Commit, PR, CI verde, mesclar, pedir deploy do worker, conferir /programas.
