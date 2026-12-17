# Previsão de campanhas: regra, cálculo e testes

## Objetivo
Mostrar ao leitor quando uma campanha deve se repetir, com honestidade sobre a incerteza. A previsão é **sempre** marcada como "Estimativa" e explica de onde veio.

## Chave de agrupamento
`(programa_origem_id, programa_destino_id ou vazio, tipo)`. Só campanhas `publicado` e não `exemplo` entram no cálculo.

## Regra de existência
- Pelo menos **3 ocorrências** passadas (campanhas com `inicio` anterior a hoje) na mesma chave.
- Ocorrências cujos inícios estejam a menos de 3 dias entre si contam como **uma** (são a mesma campanha registrada duas vezes ou prorrogada).
- Considerar só os últimos **24 meses**.
- Se houver campanha **ativa** ou **prevista** (cadastrada) na mesma chave, **não** mostrar previsão: mostrar a campanha real.

## Cálculo
1. Ordene os inícios das ocorrências (após deduplicar) do mais antigo ao mais recente: `d1 … dn`.
2. Intervalos: `iₖ = dₖ₊₁ − dₖ` em dias, para k = 1 … n−1.
3. `mediana` = mediana dos intervalos. `p25` e `p75` = percentis 25 e 75 (com n−1 < 4, use mínimo e máximo).
4. Janela: `janela_inicio = dn + p25` e `janela_fim = dn + p75`. Se `janela_fim` já passou, mostre "Atrasada em relação ao padrão (última em [dn])" em vez da janela.
5. Arredonde datas para o dia; exiba "entre 10 e 20 de jan." (mesmo mês: "10 a 20 de jan.").
6. Texto de apoio: "Baseado em N campanhas desde [mês/ano de d1]".
7. Recalcule quando uma campanha da chave for publicada, despublicada ou editada, e diariamente (para a mensagem de atraso).

## Medidor (UI)
- Valor: `dias desde dn` / `mediana`, limitado a 100%.
- Rótulo central: "[x] dias desde a última".
- Selo "Estimativa" sempre visível. Sem medidor quando não há previsão.

## Casos de teste (unitários)
| # | Entradas (inícios) | Hoje | Esperado |
| --- | --- | --- | --- |
| T1 | 2 ocorrências | qualquer | Sem previsão |
| T2 | 01/01, 01/03, 01/05 (ano não bissexto) | 10/05 | Intervalos 59 e 61 d; mediana 60; menos de 4 intervalos, então janela = mín/máx: 29/06 a 01/07; N=3, desde jan |
| T3 | 01/01, 02/01, 01/03, 01/05 | 10/05 | 01/01 e 02/01 viram uma ocorrência; N=3 |
| T4 | Ocorrência há 30 meses + 3 recentes | — | A antiga é ignorada; N=3 |
| T5 | 3 ocorrências + uma campanha ativa na chave | — | Sem previsão; mostrar a ativa |
| T6 | Janela já passou | depois de janela_fim | Mensagem de atraso, sem janela |
| T7 | Ocorrência marcada `exemplo` | — | Ignorada |
| T8 | Campanha `despublicado` | — | Ignorada; previsão recalculada |
| T9 | Fuso: início 23h30 de 31/12 em São Paulo | — | Conta como 31/12, não 01/01 |
| T10 | Intervalos 30, 30, 90 | — | Mediana 30; janela usa mín/máx (30 a 90) porque há menos de 4 intervalos |
